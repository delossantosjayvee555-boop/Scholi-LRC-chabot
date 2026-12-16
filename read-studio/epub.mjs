// EPUB reader (browser only: uses DOMParser). Content is rebuilt from an allow-list; scripts, styles,
// event handlers, links and external resources never reach the page. Images come from the archive as blob URLs.
import { openZip, sniffImage, imageSize, LIMITS } from '../../lib/read/zip.mjs';

const ALLOW = new Set(['p','h1','h2','h3','h4','h5','h6','em','strong','i','b','u','blockquote','ul','ol','li','br','hr','span','div','section','article','figure','figcaption','sup','sub','table','thead','tbody','tr','td','th','pre','code','img','dl','dt','dd','small','cite','q','ruby','rt','rp']);
const BLOCK = new Set(['p','h1','h2','h3','h4','h5','h6','li','blockquote','figcaption','dt','dd','pre']);
const dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
function resolve(base, href) { const parts = (base + decodeURIComponent(href.split('#')[0])).split('/'), out = []; for (const s of parts) { if (s === '..') out.pop(); else if (s !== '.' && s !== '') out.push(s); } return out.join('/'); }
const qa = (doc, name) => [...doc.getElementsByTagName('*')].filter(e => e.localName === name);

export async function openEpub(file) {
  const zip = await openZip(file);
  const container = new DOMParser().parseFromString(await zip.readText('META-INF/container.xml'), 'application/xml');
  const opfPath = qa(container, 'rootfile')[0]?.getAttribute('full-path'); if (!opfPath || !zip.has(opfPath)) throw new Error('Invalid EPUB');
  const opf = new DOMParser().parseFromString(await zip.readText(opfPath), 'application/xml'), base = dirOf(opfPath);
  const meta = n => qa(opf, n)[0]?.textContent.trim() || '';
  const manifest = new Map(qa(opf, 'item').map(i => [i.getAttribute('id'), { href: i.getAttribute('href'), type: i.getAttribute('media-type'), props: i.getAttribute('properties') || '' }]));
  const spine = qa(opf, 'itemref').map(i => manifest.get(i.getAttribute('idref'))).filter(m => m && /xhtml|html/.test(m.type));
  if (!spine.length) throw new Error('Empty EPUB');
  // titles from nav.xhtml or toc.ncx when present
  const titles = new Map();
  try {
    const nav = [...manifest.values()].find(m => m.props.includes('nav')), ncx = [...manifest.values()].find(m => m.type === 'application/x-dtbncx+xml');
    if (nav) { const d = new DOMParser().parseFromString(await zip.readText(resolve(base, nav.href)), 'text/html'), nb = dirOf(resolve(base, nav.href)); d.querySelectorAll('nav a[href]').forEach(a => titles.set(resolve(nb, a.getAttribute('href')), a.textContent.trim())); }
    else if (ncx) { const d = new DOMParser().parseFromString(await zip.readText(resolve(base, ncx.href)), 'application/xml'), nb = dirOf(resolve(base, ncx.href)); qa(d, 'navPoint').forEach(np => { const t = qa(np, 'text')[0]?.textContent.trim(), c = qa(np, 'content')[0]?.getAttribute('src'); if (t && c) titles.set(resolve(nb, c), t); }); }
  } catch { /* titles are optional */ }
  const chapters = spine.map((m, i) => { const path = resolve(base, m.href); return { path, title: titles.get(path) || 'Section ' + (i + 1) }; });
  const urls = [];
  async function imgUrl(path) {
    if (!zip.has(path)) return ''; const e = zip.entries.find(x => x.name === path); if (!e || e.size > LIMITS.entry) return '';
    const b = await zip.read(path), t = sniffImage(b); if (!t) return ''; const s = imageSize(b); if (s && s.w * s.h > LIMITS.pixels) return '';
    const u = URL.createObjectURL(new Blob([b], { type: t })); urls.push(u); return u;
  }
  async function clean(node, out, dir, doc) {
    for (const ch of [...node.childNodes]) {
      if (ch.nodeType === 3) { out.appendChild(document.createTextNode(ch.nodeValue)); continue; }
      if (ch.nodeType !== 1) continue;
      const name = ch.localName.toLowerCase();
      if (name === 'img' || name === 'image') {
        const src = ch.getAttribute('src') || ch.getAttribute('href') || ch.getAttribute('xlink:href'); if (!src || /^[a-z]+:/i.test(src)) continue;
        const u = await imgUrl(resolve(dir, src)); if (u) { const im = document.createElement('img'); im.src = u; im.alt = ch.getAttribute('alt') || ''; im.loading = 'lazy'; out.appendChild(im); } continue;
      }
      if (['script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math', 'link', 'meta', 'head', 'title'].includes(name)) continue;
      if (!ALLOW.has(name)) { await clean(ch, out, dir, doc); continue; } // unwrap unknown tags (e.g. <a>) but keep their text
      const el = document.createElement(name); if (ch.hasAttribute('lang')) el.lang = ch.getAttribute('lang').slice(0, 12);
      await clean(ch, el, dir, doc); out.appendChild(el);
    }
  }
  return {
    title: meta('title'), creator: meta('creator'), language: meta('language'), publisher: meta('publisher'), chapters,
    async chapter(i) {
      const c = chapters[i], raw = await zip.readText(c.path);
      let doc = new DOMParser().parseFromString(raw, 'application/xhtml+xml'); if (doc.querySelector('parsererror')) doc = new DOMParser().parseFromString(raw, 'text/html');
      const frag = document.createElement('div'); await clean(doc.body || doc.documentElement, frag, dirOf(c.path), doc); return frag;
    },
    dispose() { urls.forEach(u => URL.revokeObjectURL(u)); urls.length = 0; }
  };
}
export const isBlock = n => BLOCK.has(n.localName);
