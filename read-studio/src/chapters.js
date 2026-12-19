// Direct official chapter links inside SCHOLI READ (hall panel and the reading tracker).
import { getChapters, pickNext, fmtN } from '../../public/scholi-chapters.mjs';
export { pickNext, fmtN };
const COMICS = new Set(['manga', 'manhwa', 'manhua', 'webcomic']);

/** Only comics that are read on a publisher's site get chapter links; books and in-app reads do not. */
export const hasChapters = w => !!w && COMICS.has(w.kind) && w.access !== 'read-here' && (w.links || []).some(l => l.kind === 'official');

/** -> chapter list ([{n,title,url,site}]) or [] */
export async function loadChaptersFor(w) {
  if (!hasChapters(w)) return [];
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
