// Browser helper: official direct-chapter links for a story, from /api/read/chapters (publisher links only).
// Cached on this device for 12 hours (including "no official chapters", so a story is looked up once).
export const CH_TTL = 12 * 3600e3;
const KEY = 'scholi-chapters:v1:';
const mem = new Map();

export function chapterKey(q) { return String(q.anilist ? 'al' + q.anilist : q.mangadex ? 'md' + q.mangadex : 't' + String(q.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 80); }

/** Which chapter to open for a reader who has finished `read` chapters. */
export function pickNext(chapters, read = 0) {
  const list = chapters || []; if (!list.length) return null;
  if (!read) return list[0];
  return list.find(c => c.n > read) || null;
}
export const fmtN = n => (Number.isInteger(n) ? String(n) : String(n));

/** q: { anilist?, mangadex?, title?, author? } -> { chapters[], first, latest } or null when it cannot be loaded. */
export async function getChapters(q, { fetchImpl = globalThis.fetch, storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(), now = Date.now() } = {}) {
  const k = chapterKey(q); if (!k || k === 't') return null;
  if (mem.has(k)) return mem.get(k);
  try { const v = JSON.parse(storage?.getItem(KEY + k)); if (v && now - v.at < CH_TTL) { mem.set(k, v.data); return v.data; } } catch { /* no cache */ }
  const p = new URLSearchParams(); for (const f of ['anilist', 'mangadex', 'title', 'author']) if (q[f]) p.set(f, q[f]);
  const task = (async () => {
    try {
      const r = await fetchImpl('/api/read/chapters?' + p, { credentials: 'same-origin' }); if (!r.ok) return null;
      const j = await r.json(); const data = { chapters: Array.isArray(j.chapters) ? j.chapters.filter(c => c && Number.isFinite(c.n) && /^https:\/\//.test(c.url)) : [] };
      data.first = data.chapters[0] || null; data.latest = data.chapters[data.chapters.length - 1] || null;
      try { storage?.setItem(KEY + k, JSON.stringify({ at: now, data })); } catch { /* quota */ }
      return data;
    } catch { return null; }
  })();
  const out = await task; if (out) mem.set(k, out); return out;
}

// ---- Books: chapter records from /api/read/book-chapters (chapter DOIs that open the publisher's own chapter page) ----
const BKEY = 'scholi-bookch:v1:';
export const bookKey = q => String(q.isbn ? 'i' + String(q.isbn).replace(/[^0-9xX]/g, '') : q.doi ? 'd' + String(q.doi).toLowerCase().replace(/[^a-z0-9]+/g, '-') : '').slice(0, 80);

/** q: { isbn?, doi? } -> { chapters[], first, latest } or null when it cannot be loaded. Cached on this device like story chapters. */
export async function getBookChapters(q, { fetchImpl = globalThis.fetch, storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(), now = Date.now() } = {}) {
  const k = bookKey(q); if (!k) return null;
  if (mem.has(BKEY + k)) return mem.get(BKEY + k);
  try { const v = JSON.parse(storage?.getItem(BKEY + k)); if (v && now - v.at < CH_TTL) { mem.set(BKEY + k, v.data); return v.data; } } catch { /* no cache */ }
  const p = new URLSearchParams(); for (const f of ['isbn', 'doi']) if (q[f]) p.set(f, q[f]);
  try {
    const r = await fetchImpl('/api/read/book-chapters?' + p, { credentials: 'same-origin' }); if (!r.ok) return null;
    const j = await r.json(); const data = { chapters: Array.isArray(j.chapters) ? j.chapters.filter(c => c && Number.isFinite(c.n) && /^https:\/\//.test(c.url)) : [] };
    data.first = data.chapters[0] || null; data.latest = data.chapters[data.chapters.length - 1] || null;
    try { storage?.setItem(BKEY + k, JSON.stringify({ at: now, data })); } catch { /* quota */ }
    mem.set(BKEY + k, data); return data;
  } catch { return null; }
}
