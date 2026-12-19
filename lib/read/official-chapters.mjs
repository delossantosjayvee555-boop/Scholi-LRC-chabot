// Direct chapter links for SCHOLI READ and the homepage "Stories to read next" shelf.
// For a story, find its MangaDex record and return only chapters that MangaDex lists with an *external URL*,
// which is how licensed publishers (MANGA Plus, WEBTOON, Comikey, ...) are linked. Chapters uploaded to MangaDex by
// fans have no external URL and are never returned. Nothing is hosted or copied: each result is a link to the
// publisher's own chapter page, on a short allow-list of publisher hosts. Pure module: fetch is injected.
const API = 'https://api.mangadex.org';
const SAFE = ['safe', 'suggestive'];
const PUBLISHERS = [
  'mangaplus.shueisha.co.jp', 'webtoons.com', 'viz.com', 'comikey.com', 'kodansha.us', 'azuki.co', 'tappytoon.com', 'lezhin.com',
  'mangaplanet.com', 'manga-up.com', 'global.manga-up.com', 'comic-walker.com', 'comic-days.com', 'shonenmagazine.com', 'pocket.shonenmagazine.com',
  'bilibilicomics.com', 'ridibooks.com', 'mangamo.com', 'sevenseasentertainment.com', 'yenpress.com', 'comixology.com', 'pocketcomics.com', 'kakaopage.com', 'tapas.io', 'inkr.com'
];
const SITE = { 'mangaplus.shueisha.co.jp': 'MANGA Plus', 'webtoons.com': 'WEBTOON', 'viz.com': 'VIZ', 'comikey.com': 'Comikey', 'kodansha.us': 'Kodansha', 'azuki.co': 'Azuki', 'tappytoon.com': 'Tappytoon', 'lezhin.com': 'Lezhin', 'mangaplanet.com': 'Manga Planet', 'manga-up.com': 'Manga UP!', 'global.manga-up.com': 'Manga UP!', 'bilibilicomics.com': 'BILIBILI COMICS', 'mangamo.com': 'Mangamo', 'tapas.io': 'Tapas', 'inkr.com': 'INKR', 'pocketcomics.com': 'Pocket Comics' };

const bare = h => h.replace(/^www\./, '').toLowerCase();
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const hostOk = h => PUBLISHERS.some(p => h === p || h.endsWith('.' + p));

/** https only, no credentials, publisher host on the allow-list. Returns { url, site } or null. */
export function officialChapterUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    const h = bare(u.hostname); if (!hostOk(h)) return null;
    const key = Object.keys(SITE).find(k => h === k || h.endsWith('.' + k));
    return { url: u.href, site: key ? SITE[key] : h };
  } catch { return null; }
}

const titles = a => [...Object.values(a?.title || {}), ...(a?.altTitles || []).flatMap(o => Object.values(o))].map(norm).filter(Boolean);
const authorsOf = m => (m.relationships || []).filter(r => r.type === 'author' || r.type === 'artist').map(r => norm(r.attributes?.name)).filter(Boolean);

/**
 * Pick the MangaDex record for a story, or null when it cannot be matched with confidence.
 * An AniList id match is enough. Otherwise the title must match exactly AND an author must match.
 */
export function matchManga(list, { anilistId, title, author } = {}) {
  const want = norm(title), people = String(author || '').split(/[,&]|\band\b/i).map(norm).filter(Boolean);
  let best = null;
  for (const m of list || []) {
    const a = m.attributes || {};
    if (anilistId && String(a.links?.al || '') === String(anilistId)) return m;
    if (!want || !titles(a).includes(want)) continue;
    const have = authorsOf(m);
    if (people.length && have.some(h => people.some(p => sameName(h, p)))) best = best || m;
  }
  return best;
}

// "Eiichiro Oda" and "Oda Eiichiro" are the same person: compare the words, not their order
const sameName = (a, b) => { const x = a.split(' ').filter(Boolean), y = b.split(' ').filter(Boolean); if (!x.length || !y.length) return false; const [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.every(w => l.includes(w)); };
const num = s => { const t = String(s ?? '').trim(); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : null; };

/** Turn a MangaDex chapter feed into one official link per chapter number, ordered by number. */
export function chaptersFromFeed(data) {
  const byNum = new Map(); let skipped = 0;
  for (const c of data || []) {
    const a = c.attributes || {}; if (!a.externalUrl) continue;
    const n = num(a.chapter); const link = officialChapterUrl(a.externalUrl);
    if (n == null || !link) { skipped++; continue; }
    if (!byNum.has(n)) byNum.set(n, { n, title: String(a.title || '').slice(0, 120), url: link.url, site: link.site });
  }
  return { chapters: [...byNum.values()].sort((x, y) => x.n - y.n), skipped };
}

const qs = (o, extra = []) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries(o)) u.set(k, v); for (const [k, v] of extra) u.append(k, v); return u.toString(); };
const getJson = async (fetchFn, url) => { const r = await fetchFn(url, { headers: { accept: 'application/json' } }); if (!r.ok) throw Object.assign(new Error('MangaDex ' + r.status), { status: 502 }); return r.json(); };

/**
 * { anilistId?, mangadexId?, title?, author?, lang='en' } -> { mangadexId, site, chapters:[{n,title,url,site}], first, latest, total }
 * Returns { mangadexId: null, chapters: [] } when the story has no confident match or no official chapters.
 */
export async function findOfficialChapters(q, { fetchFn = globalThis.fetch, maxPages = 3 } = {}) {
  const lang = /^[a-z]{2}(-[a-z]{2})?$/i.test(q.lang || '') ? q.lang : 'en';
  let id = /^[0-9a-f-]{36}$/i.test(q.mangadexId || '') ? q.mangadexId : null;
  if (!id) {
    if (!q.title) return { mangadexId: null, chapters: [], total: 0 };
    const url = `${API}/manga?` + qs({ title: String(q.title).slice(0, 120), limit: 10 }, [...SAFE.map(c => ['contentRating[]', c]), ['includes[]', 'author'], ['includes[]', 'artist']]);
    const m = matchManga((await getJson(fetchFn, url)).data, q);
    if (!m) return { mangadexId: null, chapters: [], total: 0 };
    id = m.id;
  }
  const all = []; let skipped = 0;
  for (let page = 0; page < maxPages; page++) {
    const url = `${API}/manga/${id}/feed?` + qs({ limit: 500, offset: page * 500, 'order[chapter]': 'asc', includeExternalUrl: 1, includeEmptyPages: 1, includeFuturePublishAt: 0 }, [['translatedLanguage[]', lang], ...SAFE.map(c => ['contentRating[]', c])]);
    const j = await getJson(fetchFn, url); const r = chaptersFromFeed(j.data); all.push(...r.chapters); skipped += r.skipped;
    if ((j.data || []).length < 500) break;
  }
  const seen = new Map(); for (const c of all) if (!seen.has(c.n)) seen.set(c.n, c);
  const chapters = [...seen.values()].sort((x, y) => x.n - y.n);
  return { mangadexId: id, chapters, first: chapters[0] || null, latest: chapters[chapters.length - 1] || null, total: chapters.length, skipped };
}

/** Which chapter to open next for a reader who has finished `read` chapters: the first available chapter after it. */
export function pickNext(chapters, read = 0) {
  const list = chapters || []; if (!list.length) return null;
  if (!read) return list[0];
  return list.find(c => c.n > read) || null;
}
