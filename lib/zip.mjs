// Lazy, hardened ZIP reader for CBZ/EPUB. Only the central directory is parsed up front; each page is
// inflated on demand from a Blob slice, so a 100 MB archive never sits fully in memory.
// Hardening carried over from public/scholi-cbz.mjs plus: image dimension cap, lazy reads, ZIP64/encryption rejection.
export const LIMITS = { file: 150 * 1024 * 1024, entries: 5000, entry: 30 * 1024 * 1024, total: 600 * 1024 * 1024, pixels: 64e6, images: 600 };
const IMG = /\.(png|jpe?g|webp|gif|avif)$/i;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };

export async function openZip(file, limits = LIMITS) {
  if (file.size > limits.file) throw new Error('Archive too large');
  if (file.size < 22) throw new Error('Not a ZIP');
  const tailLen = Math.min(file.size, 65557);
  const tail = new Uint8Array(await file.slice(file.size - tailLen).arrayBuffer()), tv = new DataView(tail.buffer);
  let e = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50 && i + 22 + tv.getUint16(i + 20, true) === tail.length) { e = i; break; }
  if (e < 0) throw new Error('Unsupported ZIP');
  if (tv.getUint16(e + 4, true) || tv.getUint16(e + 6, true)) throw new Error('Multi-disk ZIP unsupported');
  const count = tv.getUint16(e + 10, true), cdSize = tv.getUint32(e + 12, true), cdOff = tv.getUint32(e + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) throw new Error('ZIP64 unsupported');
  if (count > limits.entries || cdOff + cdSize > file.size) throw new Error('Invalid archive directory');
  const cd = new Uint8Array(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()), v = new DataView(cd.buffer);
  const entries = []; let p = 0, total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) throw new Error('Invalid entry');
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true);
    const n = v.getUint16(p + 28, true), x = v.getUint16(p + 30, true), c = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    if (p + 46 + n + x + c > cd.length) throw new Error('Invalid entry length');
    const name = new TextDecoder().decode(cd.subarray(p + 46, p + 46 + n)); p += 46 + n + x + c;
    if (name.endsWith('/')) continue;
    if (flags & 1) throw new Error('Encrypted ZIP unsupported');
    if (![0, 8].includes(method)) throw new Error('Unsupported compression');
    if (size > limits.entry || (total += size) > limits.total) throw new Error('Archive expands too large');
    entries.push({ name, size, csize, method, off });
  }
  const byName = new Map(entries.map(en => [en.name, en]));
  async function read(entry) {
    const en = typeof entry === 'string' ? byName.get(entry) : entry; if (!en) throw new Error('No such entry');
    const lh = new Uint8Array(await file.slice(en.off, en.off + 30).arrayBuffer()), lv = new DataView(lh.buffer);
    if (lv.getUint32(0, true) !== 0x04034b50) throw new Error('Invalid local header');
    const start = en.off + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
    if (start + en.csize > cdOff) throw new Error('Invalid data range');
    const raw = file.slice(start, start + en.csize);
    if (en.method === 0) { if (en.csize !== en.size) throw new Error('Invalid stored size'); return new Uint8Array(await raw.arrayBuffer()); }
    const reader = raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), chunks = []; let len = 0;
    try { for (;;) { const { done, value } = await reader.read(); if (done) break; len += value.length; if (len > en.size) throw new Error('Expanded size exceeded'); chunks.push(value); } }
    finally { await reader.cancel().catch(() => {}); }
    if (len !== en.size) throw new Error('Invalid entry size');
    const out = new Uint8Array(len); let pos = 0; for (const ch of chunks) { out.set(ch, pos); pos += ch.length; } return out;
  }
  return { entries, has: n => byName.has(n), read, readText: async n => new TextDecoder().decode(await read(n)) };
}

/** Image dimensions from the header bytes (PNG/JPEG/WebP/GIF); null if unknown. */
export function imageSize(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 24 && dv.getUint32(0) === 0x89504e47) return { w: dv.getUint32(16), h: dv.getUint32(20) };
  if (b.length > 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { w: dv.getUint16(6, true), h: dv.getUint16(8, true) };
  if (b.length > 30 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') {
    const t = String.fromCharCode(...b.subarray(12, 16));
    if (t === 'VP8 ') return { w: dv.getUint16(26, true) & 0x3fff, h: dv.getUint16(28, true) & 0x3fff };
    if (t === 'VP8L') { const bits = dv.getUint32(21, true); return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }; }
    if (t === 'VP8X') return { w: (b[24] | b[25] << 8 | b[26] << 16) + 1, h: (b[27] | b[28] << 8 | b[29] << 16) + 1 };
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1]; if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
      const len = dv.getUint16(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: dv.getUint16(i + 5), w: dv.getUint16(i + 7) };
      i += 2 + len;
    }
  }
  return null;
}
export function sniffImage(b) {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') return 'image/webp';
  if (b.length > 6 && String.fromCharCode(...b.subarray(0, 3)) === 'GIF') return 'image/gif';
  if (b.length > 12 && String.fromCharCode(...b.subarray(4, 8)) === 'ftyp' && /avif|avis/.test(String.fromCharCode(...b.subarray(8, 12)))) return 'image/avif';
  return null;
}

/** Validate a page's bytes (signature + pixel cap) and return a Blob. Throws on anything suspicious. */
export function pageBlob(bytes, limits = LIMITS) {
  const type = sniffImage(bytes); if (!type) throw new Error('Invalid image signature');
  const s = imageSize(bytes); if (s && s.w * s.h > limits.pixels) throw new Error('Image dimensions too large');
  return new Blob([bytes], { type });
}

/** Open a CBZ: returns natural-sorted page list; call page(i) to get a validated Blob on demand. */
export async function openCbz(file, limits = LIMITS) {
  const zip = await openZip(file, limits);
  const pages = zip.entries.filter(e => IMG.test(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!pages.length) throw new Error('No supported images');
  if (pages.length > limits.images) throw new Error('Too many pages');
  const info = zip.has('ComicInfo.xml') ? await zip.readText('ComicInfo.xml').catch(() => '') : '';
  return { count: pages.length, names: pages.map(p => p.name), comicInfo: info, page: async i => pageBlob(await zip.read(pages[i]), limits) };
}
export const imageMime = ext => MIME[ext.toLowerCase()] || null;
