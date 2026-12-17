// Finds a cover thumbnail for each title and writes public/read-covers.json.
// Only the image address is saved; no image is downloaded or re-hosted.
// Usage: node scripts/harvest-covers.mjs   (safe to re-run: found covers are kept)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const at = p => new URL('../public/' + p, import.meta.url);
const read = p => JSON.parse(readFileSync(at(p), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const COMICS = ['manga', 'manhwa', 'manhua', 'webcomic', 'light-novel'];

// Exact title only: a wrong cover is worse than no cover.
export function pickAniList(title, media = []) {
  const want = norm(title);
  const m = media.find(x => !x.isAdult && !(x.genres || []).some(g => g === 'Hentai' || g === 'Ecchi') &&
    [x.title?.romaji, x.title?.english, x.title?.native, ...(x.synonyms || [])].some(t => norm(t) === want));
  const url = m?.coverImage?.extraLarge || m?.coverImage?.large;
  return url ? { url, source: 'AniList', page: m.siteUrl } : null;
}
// Books need the title (with or without subtitle) and the author's surname to agree.
export function bookMatches(want, found) {
  const main = s => norm(String(s || '').split(/[:;/]/)[0]);
  const surname = norm(String(want.author || '').split(',')[0]).split(' ').pop();
  if (!main(want.title) || main(want.title) !== main(found.title)) return false;
  return !surname || (found.authors || []).some(a => norm(a).split(' ').includes(surname));
}
async function json(url, options) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { ...options, signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'ScholiCoverHarvest/1.0 (school library)', ...options?.headers } });
    if (r.status !== 429) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
    await sleep(1000 * (Number(r.headers.get('retry-after')) || 60));
  }
  throw new Error('rate limited');
}
async function aniList(w) {
  const query = 'query($q:String){Page(perPage:8){media(search:$q,type:MANGA,isAdult:false){title{romaji english native}synonyms isAdult genres siteUrl coverImage{extraLarge large}}}}';
  const j = await json('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { q: w.title } }) });
  await sleep(2200);
  return pickAniList(w.title, j.data?.Page?.media);
}
async function openLibrary(w) {
  const u = new URL('https://openlibrary.org/search.json');
  u.search = new URLSearchParams({ title: w.title.split(/[:;/]/)[0].trim(), limit: '8', fields: 'key,title,author_name,cover_i' });
  const j = await json(u);
  await sleep(1100);
  const d = (j.docs || []).find(x => x.cover_i && bookMatches(w, { title: x.title, authors: x.author_name }));
  return d ? { url: `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`, source: 'Open Library', page: 'https://openlibrary.org' + d.key } : null;
}
async function googleBooks(w) {
  const u = new URL('https://www.googleapis.com/books/v1/volumes');
  u.search = new URLSearchParams({ q: 'intitle:' + w.title.split(/[:;/]/)[0].trim(), maxResults: '8', maxAllowedMaturityRating: 'not-mature' });
  if (process.env.GOOGLE_BOOKS_KEY) u.searchParams.set('key', process.env.GOOGLE_BOOKS_KEY);
  const j = await json(u);
  await sleep(1100);
  const v = (j.items || []).map(x => x.volumeInfo).find(x => x?.imageLinks?.thumbnail && bookMatches(w, x));
  return v ? { url: v.imageLinks.thumbnail.replace(/^http:/, 'https:'), source: 'Google Books', page: String(v.infoLink || '').replace(/^http:/, 'https:') } : null;
}
export function titles() {
  const works = ['read-modern-starter.json', 'read-modern-catalog.json', 'read-catalog.json'].flatMap(f => read(f).works)
    // Gutenberg covers already have a fixed address that Read Studio builds itself.
    .filter(w => w.source !== 'gutenberg' && !w.coverUrl && w.rating !== 'adult')
    .map(w => ({ key: w.id || `${w.source}:${w.sourceId}`, title: w.title, author: w.creators?.[0]?.name, comic: COMICS.includes(w.kind) }));
  const school = read('reading-list.json').map(b => ({ key: 'gs:' + b.id, title: b.t, author: b.a }));
  const picks = read('shelf-picks.json').picks.filter(p => !p.cover).map(p => ({ key: p.key, title: p.title, author: p.author, comic: ['manga', 'manhwa', 'manhua', 'webtoon', 'webcomic'].includes(p.kind) }));
  return [...new Map([...picks, ...school, ...works].map(w => [w.key, w])).values()];
}
async function main() {
  const out = existsSync(at('read-covers.json')) ? read('read-covers.json') : { version: 1, enabled: true, covers: {} };
  const todo = titles().filter(w => !out.covers[w.key]);
  const save = () => writeFileSync(at('read-covers.json'), JSON.stringify(out, null, 1) + '\n');
  let found = 0, errors = 0;
  for (const [i, w] of todo.entries()) {
    for (const provider of w.comic ? [aniList] : [openLibrary, googleBooks]) {
      try { const hit = await provider(w); if (hit) { out.covers[w.key] = hit; found++; break; } }
      catch (e) { errors++; console.warn(provider.name, w.title, e.message); await sleep(2000); }
    }
    if (i % 25 === 24) { save(); console.log(`${i + 1}/${todo.length} checked, ${found} covers`); }
  }
  save();
  console.log(`Done: ${found} new covers, ${todo.length - found} without one, ${errors} request errors.`);
  if (todo.length && !found && errors) process.exit(1);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
