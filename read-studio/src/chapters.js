// Direct official chapter links inside SCHOLI READ (hall panel and the reading tracker).
import { getChapters, getBookChapters, pickNext, fmtN } from '../../public/scholi-chapters.mjs';
export { pickNext, fmtN };
const COMICS = new Set(['manga', 'manhwa', 'manhua', 'webcomic']);

const BOOKS = new Set(['novel', 'light-novel', 'nonfiction', 'academic', 'filipiniana', 'other']);
const bookIds = w => ({ isbn: (w?.identifiers?.isbn || [])[0] || '', doi: (w?.identifiers?.doi || [])[0] || '' });
const onPublisherSite = w => w.access !== 'read-here' && (w.links || []).some(l => l.kind === 'official' || l.kind === 'read');

/** Comics read on a publisher's site get chapter links from the MangaDex feed. */
export const hasComicChapters = w => !!w && COMICS.has(w.kind) && w.access !== 'read-here' && (w.links || []).some(l => l.kind === 'official');

/** Books read on a publisher's site get chapter links when the record has an ISBN or DOI (chapter DOIs open the publisher's page). */
export const hasBookChapters = w => { if (!w || !BOOKS.has(w.kind) || !onPublisherSite(w)) return false; const b = bookIds(w); return !!(b.isbn || b.doi); };

/** Chapter links exist for publisher-hosted comics and books; in-app reads (read-here) do not need them. */
export const hasChapters = w => hasComicChapters(w) || hasBookChapters(w);

/** -> chapter list ([{n,title,url,site}]) or [] */
export async function loadChaptersFor(w) {
  if (hasBookChapters(w)) { const r = await getBookChapters(bookIds(w)); return (r && r.chapters) || []; }
  if (!hasComicChapters(w)) return [];
  const r = await getChapters({ anilist: w.identifiers?.anilist || '', mangadex: w.identifiers?.mangadex || '', title: w.title, author: w.creators?.[0]?.name || '' });
  return (r && r.chapters) || [];
}

/** The button label for the chapter a reader should open next. */
export function nextLabel(list, read) {
  const hit = pickNext(list, read), last = list[list.length - 1], c = hit || last;
  return { c, text: (hit ? (read ? 'Continue: chapter ' : 'Read chapter ') : 'Latest: chapter ') + fmtN(c.n) + ' on ' + c.site + ' ↗' };
}

/** A compact "jump to chapter" picker; opens the chapter on the publisher's site in a new tab. */
export function chapterPicker(el, list) {
  const sel = el('select', 'hall-chsel'); sel.setAttribute('aria-label', 'Open a chapter on the publisher site');
  const first = el('option', null, `All chapters (${list.length})`); first.value = ''; sel.append(first);
  for (const c of list.slice(-300).reverse()) { const o = el('option', null, `Chapter ${fmtN(c.n)}${c.title ? ' · ' + c.title : ''}`); o.value = c.url; sel.append(o); }
  sel.onchange = () => { if (sel.value) { window.open(sel.value, '_blank', 'noopener,noreferrer'); sel.value = ''; } };
  return sel;
}
