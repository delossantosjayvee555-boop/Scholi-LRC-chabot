// Open-metadata connectors. Pure normalisers + a fetch-injected search, shared by the browser app,
// the server proxy (/api/read/catalog) and the harvest script. Metadata only: no chapter images are fetched here.
import { normalizeWork } from './schema.mjs';

const BLOCKED_GENRES = /\b(ecchi|hentai|erotica|smut|adult|gore|sexual violence|nudity)\b/i;
const TEEN_GENRES = /\b(horror|psychological|thriller|seinen|josei)\b/i;
const ORIGIN_KIND = { ja: 'manga', ko: 'manhwa', zh: 'manhua', 'zh-hk': 'manhua', 'zh-ro': 'manhua', cn: 'manhua', tw: 'manhua', kr: 'manhwa', jp: 'manga' };
const STATUS = { ongoing:'ongoing', completed:'completed', hiatus:'hiatus', cancelled:'cancelled', finished:'completed', releasing:'ongoing', not_yet_released:'unknown', publishing:'ongoing', 'on hiatus':'hiatus', discontinued:'cancelled' };
const now = () => new Date().toISOString();
const first = o => o && typeof o === 'object' ? (o.en || o['en-us'] || Object.values(o)[0] || '') : (o || '');

// ---- MangaDex ---------------------------------------------------------------------------------
export function normalizeMangaDex(item) {
  const a = item?.attributes; if (!a || !item.id) return null;
  const rel = t => (item.relationships || []).filter(r => r.type === t);
  const cover = rel('cover_art')[0]?.attributes?.fileName;
  const tags = (a.tags || []).map(t => first(t.attributes?.name));
  const l = a.links || {};
  const links = [
    l.engtl && { label: 'Official English release', url: l.engtl, kind: 'official' },
    l.raw && { label: 'Official source', url: l.raw, kind: 'official' },
    l.bw && { label: 'BookWalker', url: l.bw, kind: 'official' },
    l.amz && { label: 'Amazon', url: l.amz, kind: 'official' },
    { label: 'MangaDex record', url: 'https://mangadex.org/title/' + item.id, kind: 'info' }
  ].filter(Boolean);
  const rating = { safe: 'general', suggestive: 'teen', erotica: 'mature', pornographic: 'mature' }[a.contentRating] || 'unrated';
  const kind = tags.includes('Web Comic') || tags.includes('Long Strip') ? 'webcomic' : ORIGIN_KIND[a.originalLanguage] || 'manga';
  return normalizeWork({
    source: 'mangadex', sourceId: item.id, sourceUrl: 'https://mangadex.org/title/' + item.id, title: first(a.title),
    altTitles: (a.altTitles || []).map(first), kind, language: 'en', originalLanguage: a.originalLanguage, year: a.year || undefined,
    description: first(a.description), status: STATUS[a.status] || 'unknown', rating,
    creators: [...rel('author').map(r => ({ name: r.attributes?.name, role: 'author' })), ...rel('artist').map(r => ({ name: r.attributes?.name, role: 'artist' }))].filter((c, i, arr) => c.name && arr.findIndex(x => x.name === c.name && x.role === c.role) === i),
    coverUrl: cover ? `https://uploads.mangadex.org/covers/${item.id}/${cover}.512.jpg` : '',
    tags, access: l.engtl || l.raw ? 'official-link' : 'metadata-only', rights: { status: 'copyrighted', statement: 'Metadata only. Read through the official publisher or platform.' },
    identifiers: { mangadex: item.id, ...(l.mal ? { mal: l.mal } : {}), ...(l.al ? { anilist: l.al } : {}) }, links, harvestedAt: now()
  });
}

// ---- AniList ----------------------------------------------------------------------------------
export const ANILIST_QUERY = `query($q:String,$p:Int,$pp:Int,$type:MediaType,$c:CountryCode,$s:[MediaSort]){Page(page:$p,perPage:$pp){media(search:$q,type:$type,countryOfOrigin:$c,sort:$s,isAdult:false){id title{romaji english native} format countryOfOrigin description(asHtml:false) startDate{year} chapters volumes status genres tags{name isAdult} coverImage{large} siteUrl isAdult staff(perPage:4){edges{role node{name{full}}}} externalLinks{site url type}}}}`;
export function normalizeAniList(m) {
  if (!m?.id || m.isAdult) return null;
  const c = String(m.countryOfOrigin || 'JP').toLowerCase();
  const novel = m.format === 'NOVEL';
  const kind = novel ? (c === 'jp' ? 'light-novel' : 'novel') : ORIGIN_KIND[c] || 'manga';
  const genres = m.genres || [];
  const tagNames = (m.tags || []).map(t => t.name);
  const flagged = genres.concat(tagNames).join(' ');
  const rating = BLOCKED_GENRES.test(flagged) || (m.tags || []).some(t => t.isAdult) ? 'mature' : TEEN_GENRES.test(flagged) ? 'teen' : 'unrated';
  const official = (m.externalLinks || []).filter(l => l.type === 'STREAMING' && /^https:/.test(l.url)).map(l => ({ label: l.site, url: l.url, kind: 'official' }));
  return normalizeWork({
    source: 'anilist', sourceId: String(m.id), sourceUrl: m.siteUrl, title: m.title.english || m.title.romaji || m.title.native,
    altTitles: [m.title.romaji, m.title.native, m.title.english], kind, language: 'en', originalLanguage: { jp: 'ja', kr: 'ko', cn: 'zh', tw: 'zh' }[c] || 'ja',
    year: m.startDate?.year || undefined, description: m.description, status: STATUS[String(m.status || '').toLowerCase()] || 'unknown',
    chapters: m.chapters ?? undefined, volumes: m.volumes ?? undefined, coverUrl: m.coverImage?.large, rating,
    creators: (m.staff?.edges || []).map(e => ({ name: e.node?.name?.full, role: /art/i.test(e.role) && !/story/i.test(e.role) ? 'artist' : 'author' })).filter(x => x.name),
    tags: genres.concat(tagNames.slice(0, 10)), access: official.length ? 'official-link' : 'metadata-only',
    rights: { status: 'copyrighted', statement: 'Metadata only. Read through an official platform.' },
    identifiers: { anilist: m.id }, links: [...official, { label: 'AniList record', url: m.siteUrl, kind: 'info' }], harvestedAt: now()
  });
}

// ---- MyAnimeList via Jikan -------------------------------------------------------------------
export function normalizeJikan(m) {
  if (!m?.mal_id) return null;
  const type = String(m.type || '').toLowerCase();
  const kind = type === 'manhwa' ? 'manhwa' : type === 'manhua' ? 'manhua' : type === 'light novel' ? 'light-novel' : type === 'novel' ? 'novel' : 'manga';
  const names = a => (a || []).map(x => x.name);
  const genres = [...names(m.genres), ...names(m.themes), ...names(m.demographics)];
  const explicit = names(m.explicit_genres);
  const rating = explicit.length || BLOCKED_GENRES.test(genres.join(' ')) ? 'mature' : TEEN_GENRES.test(genres.join(' ')) ? 'teen' : 'unrated';
  return normalizeWork({
    source: 'mal', sourceId: String(m.mal_id), sourceUrl: m.url, title: m.title_english || m.title,
    altTitles: [m.title, m.title_japanese, m.title_english], kind, language: 'en', originalLanguage: kind === 'manhwa' ? 'ko' : kind === 'manhua' ? 'zh' : 'ja',
    year: m.published?.prop?.from?.year || undefined, description: m.synopsis, status: STATUS[String(m.status || '').toLowerCase()] || 'unknown',
    chapters: m.chapters ?? undefined, volumes: m.volumes ?? undefined, coverUrl: m.images?.jpg?.image_url, rating,
    creators: (m.authors || []).map(a => ({ name: a.name, role: 'author' })), tags: genres, publisher: names(m.serializations)[0] || '',
    access: 'metadata-only', rights: { status: 'copyrighted', statement: 'Metadata only.' }, identifiers: { mal: m.mal_id },
    links: [{ label: 'MyAnimeList record', url: m.url, kind: 'info' }], harvestedAt: now()
  });
}

// ---- Open Library -----------------------------------------------------------------------------
export function normalizeOpenLibrary(d) {
  if (!d?.key || !d.title) return null;
  const pub = d.public_scan_b === true && Array.isArray(d.ia) && d.ia.length;
  const subjects = d.subject || [];
  const kind = /graphic novels?|comic/i.test(subjects.join(' ')) ? 'graphic-novel' : /philippin|filipin/i.test(subjects.join(' ')) ? 'filipiniana' : /fiction|novel/i.test(subjects.join(' ')) ? 'novel' : 'nonfiction';
  const code = { eng: 'en', spa: 'es', fre: 'fr', ger: 'de', jpn: 'ja', kor: 'ko', chi: 'zh', tgl: 'tl', fil: 'tl' }[(d.language || [])[0]] || null;
  return normalizeWork({
    source: 'openlibrary', sourceId: d.key.replace('/works/', ''), sourceUrl: 'https://openlibrary.org' + d.key, title: d.title,
    kind, creators: (d.author_name || []).map(n => ({ name: n })), year: d.first_publish_year, language: code, publisher: (d.publisher || [])[0],
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '', subjects: subjects.slice(0, 15), rating: 'unrated',
    access: pub ? 'read-here' : 'metadata-only',
    rights: pub ? { status: 'public-domain', statement: 'Public scan on the Internet Archive (flagged by Open Library).' } : { status: 'unknown', statement: 'Metadata only. Borrow or buy through a library or retailer.' },
    readable: pub ? { type: 'ia-embed', id: d.ia[0] } : undefined,
    identifiers: { openlibrary: d.key.replace('/works/', ''), isbn: (d.isbn || []).slice(0, 6) },
    links: [{ label: 'Open Library record', url: 'https://openlibrary.org' + d.key, kind: 'info' }, ...(pub ? [{ label: 'Internet Archive scan', url: 'https://archive.org/details/' + d.ia[0], kind: 'read' }] : [])], harvestedAt: now()
  });
}

// ---- Project Gutenberg via Gutendex ---------------------------------------------------------
export function normalizeGutendex(b) {
  if (!b?.id || !b.title || b.copyright === true) return null; // copyright:null means unknown, true means in copyright
  const subj = (b.subjects || []).concat(b.bookshelves || []);
  const text = subj.join(' ');
  const kind = /philippin|filipin/i.test(text) || (b.authors || []).some(a => /rizal/i.test(a.name)) ? 'filipiniana'
    : /juvenile|children/i.test(text) ? 'picture-book' : /fiction|stories|novel/i.test(text) ? 'novel' : 'nonfiction';
  const lang = (b.languages || [])[0] || 'en';
  const url = 'https://www.gutenberg.org/ebooks/' + b.id;
  return normalizeWork({
    source: 'gutenberg', sourceId: String(b.id), sourceUrl: url, title: b.title, kind: kind === 'picture-book' && !/picture/i.test(text) ? 'novel' : kind,
    creators: (b.authors || []).map(a => ({ name: a.name, born: a.birth_year ?? undefined, died: a.death_year ?? undefined })),
    language: lang, coverUrl: b.formats?.['image/jpeg'], subjects: (b.subjects || []).slice(0, 15), tags: (b.bookshelves || []).map(s => s.replace(/^Browsing: /, '')),
    publisher: 'Project Gutenberg', rating: /juvenile|children/i.test(text) ? 'general' : 'unrated',
    access: 'read-here', rights: { status: 'public-domain', statement: 'Public domain in the United States (Project Gutenberg). Check local copyright law elsewhere.', license: 'Project Gutenberg License' },
    readable: { type: 'gutenberg', id: String(b.id) }, identifiers: { gutenberg: b.id },
    links: [{ label: 'Project Gutenberg', url, kind: 'read' }], harvestedAt: now()
  });
}


// ---- Wikimedia Commons (open-license illustrated works; link-out unless the file carries a free licence) ----
const FREE_LIC = /^(cc[ -]by(?:[ -]sa)?|cc0|public domain|pd)\b/i;
export function normalizeCommons(pg) {
  const ii = pg?.imageinfo?.[0]; if (!pg?.pageid || !ii) return null;
  const m = ii.extmetadata || {}, v = k => String(m[k]?.value || '').replace(/<[^>]*>/g, '').trim();
  const lic = v('LicenseShortName'); if (!lic) return null; // no stated licence -> do not catalogue
  const free = FREE_LIC.test(lic);
  const title = String(pg.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
  const page = 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(String(pg.title).replace(/ /g, '_')).replace(/%3A/g, ':');
  return normalizeWork({
    source: 'commons', sourceId: String(pg.pageid), sourceUrl: page, title, kind: 'other',
    creators: v('Artist') ? [{ name: v('Artist').slice(0, 120), role: 'illustrator' }] : [], description: v('ImageDescription').slice(0, 600),
    coverUrl: ii.thumburl || '', rating: 'unrated', access: 'official-link',
    rights: { status: free ? 'open-license' : 'unknown', statement: free ? 'Open licence stated on Wikimedia Commons: ' + lic + '. Credit the creator.' : 'Licence on Commons: ' + lic + '. Check terms before reuse.', license: lic },
    links: [{ label: 'Wikimedia Commons file page', url: page, kind: 'official' }], harvestedAt: now()
  });
}

// ---- Internet Archive comics (collections hosting public-domain comic scans; rights are per issue so these link out) ----
export function normalizeArchiveComic(d) {
  if (!d?.identifier || !d.title) return null;
  const id = String(d.identifier); if (!/^[A-Za-z0-9._-]{3,100}$/.test(id)) return null;
  const url = 'https://archive.org/details/' + id;
  const creators = [].concat(d.creator || []).slice(0, 4).map(n => ({ name: String(n) }));
  return normalizeWork({
    source: 'iacomics', sourceId: id, sourceUrl: url, title: [].concat(d.title)[0], kind: 'graphic-novel', creators,
    year: parseInt(d.year || d.date, 10) || undefined, language: 'en', coverUrl: 'https://archive.org/services/img/' + id, rating: 'unrated',
    access: 'official-link', rights: { status: 'unknown', statement: 'Hosted on the Internet Archive. Public-domain status is decided per issue; check the item page before reuse.' },
    links: [{ label: 'Internet Archive item', url, kind: 'official' }], harvestedAt: now()
  });
}

// ---- Creator-authorised feed (scholi-creator-feed v1). A creator hands the school a JSON file; every entry must name who authorised it. ----
export function normalizeCreatorFeed(feed) {
  if (!feed || feed.format !== 'scholi-creator-feed/1' || !feed.creator?.name || !feed.authorization?.grantedBy || !feed.authorization?.date || !feed.authorization?.scope) return [];
  return (feed.works || []).map(w => {
    if (!w?.id || !w.title || !/^https:\/\//.test(w.url || '')) return null;
    return normalizeWork({
      source: 'creator', sourceId: String(feed.creator.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) + '-' + w.id, sourceUrl: w.url, title: w.title, kind: ['webcomic','manga','manhwa','manhua','graphic-novel','novel'].includes(w.kind) ? w.kind : 'webcomic',
      creators: [{ name: feed.creator.name }], description: String(w.description || '').slice(0, 600), language: w.language, coverUrl: /^https:\/\//.test(w.cover || '') ? w.cover : '', rating: ['general','teen','mature'].includes(w.rating) ? w.rating : 'unrated',
      access: 'official-link', rights: { status: 'institutional', statement: `Listed with the creator's authorisation (${feed.authorization.grantedBy}, ${feed.authorization.date}; scope: ${feed.authorization.scope}).` },
      links: [{ label: 'Read on the creator’s site', url: w.url, kind: 'official' }], harvestedAt: now()
    });
  }).filter(Boolean);
}

// Portals without a public API: shown as search links, never scraped.
export const PORTALS = [
  { id: 'dcm', label: 'Digital Comic Museum', note: 'Public-domain comic issues (no public API; terms limit bulk download).', search: q => 'https://digitalcomicmuseum.com/index.php?' + new URLSearchParams({ ACT: 'search', q }) },
  { id: 'cbp', label: 'Comic Book Plus', note: 'Historical comics; status varies by issue.', search: q => 'https://comicbookplus.com/?' + new URLSearchParams({ cbplus: 'search', q }) },
  { id: 'se', label: 'Standard Ebooks', note: 'Public-domain ebooks, carefully produced.', search: q => 'https://standardebooks.org/ebooks?' + new URLSearchParams({ query: q }) },
  { id: 'pc', label: 'Pepper&Carrot', note: 'Open-source webcomic by David Revoy (CC BY 4.0).', search: () => 'https://www.peppercarrot.com/en/webcomic/index.html' },
  { id: 'taddy', label: 'Taddy', note: 'Creator-authorised feeds; needs an agreement and key from Taddy.', search: () => 'https://taddy.org' }
];

// ---- search ------------------------------------------------------------------------------------
export const SOURCES = {
  gutenberg: { label: 'Project Gutenberg', kinds: ['novel','nonfiction','filipiniana','picture-book'] },
  openlibrary: { label: 'Open Library', kinds: ['novel','nonfiction','graphic-novel','filipiniana'] },
  mangadex: { label: 'MangaDex', kinds: ['manga','manhwa','manhua','webcomic'] },
  anilist: { label: 'AniList', kinds: ['manga','manhwa','manhua','webcomic','light-novel'] },
  mal: { label: 'MyAnimeList', kinds: ['manga','manhwa','manhua','light-novel'] },
  commons: { label: 'Wikimedia Commons', kinds: ['other'] },
  iacomics: { label: 'Internet Archive comics', kinds: ['graphic-novel'] }
};

export function buildRequest(source, { q = '', kind = '', page = 1, limit = 24, schoolMode = true } = {}) {
  const u = new URL('https://x'); const P = u.searchParams;
  switch (source) {
    case 'gutenberg': { const x = new URL('https://gutendex.com/books/'); if (q) x.searchParams.set('search', q); x.searchParams.set('page', page); if (kind === 'filipiniana' && !q) x.searchParams.set('topic', 'Philippines'); return { url: x.href }; }
    case 'openlibrary': { const x = new URL('https://openlibrary.org/search.json'); x.searchParams.set('q', q || (kind === 'graphic-novel' ? 'subject:"graphic novels"' : 'subject:fiction')); x.searchParams.set('limit', limit); x.searchParams.set('page', page); x.searchParams.set('fields', 'key,title,author_name,first_publish_year,isbn,cover_i,subject,language,ia,public_scan_b,publisher'); return { url: x.href }; }
    case 'mangadex': { const x = new URL('https://api.mangadex.org/manga'); if (q) x.searchParams.set('title', q); x.searchParams.set('limit', limit); x.searchParams.set('offset', (page - 1) * limit); for (const i of ['cover_art','author','artist']) x.searchParams.append('includes[]', i); x.searchParams.append('contentRating[]', 'safe'); if (!schoolMode) x.searchParams.append('contentRating[]', 'suggestive'); const ol = { manga: 'ja', manhwa: 'ko', manhua: 'zh' }[kind]; if (ol) x.searchParams.append('originalLanguage[]', ol); x.searchParams.set('order[' + (q ? 'relevance' : 'followedCount') + ']', 'desc'); x.searchParams.append('availableTranslatedLanguage[]', 'en'); return { url: x.href }; }
    case 'anilist': return { url: 'https://graphql.anilist.co', init: { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ query: ANILIST_QUERY, variables: { q: q || undefined, p: page, pp: Math.min(limit, 50), type: 'MANGA', c: { manga: 'JP', manhwa: 'KR', manhua: 'CN' }[kind], s: [q ? 'SEARCH_MATCH' : 'POPULARITY_DESC'] } }) } };
    case 'mal': { const x = new URL('https://api.jikan.moe/v4/manga'); if (q) x.searchParams.set('q', q); x.searchParams.set('limit', Math.min(limit, 25)); x.searchParams.set('page', page); x.searchParams.set('sfw', 'true'); x.searchParams.set('order_by', q ? 'popularity' : 'members'); x.searchParams.set('sort', q ? 'asc' : 'desc'); const t = { manhwa: 'manhwa', manhua: 'manhua', 'light-novel': 'lightnovel', manga: 'manga' }[kind]; if (t) x.searchParams.set('type', t); return { url: x.href }; }
    case 'commons': { const x = new URL('https://commons.wikimedia.org/w/api.php'); const set = { action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: 6, gsrsearch: (q || 'comic') + ' filetype:bitmap', gsrlimit: Math.min(limit, 30), gsroffset: (page - 1) * Math.min(limit, 30), prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 400 }; for (const k in set) x.searchParams.set(k, set[k]); return { url: x.href }; }
    case 'iacomics': { const x = new URL('https://archive.org/advancedsearch.php'); x.searchParams.set('q', `${q ? '(' + q.replace(/["()]/g, ' ') + ') AND ' : ''}mediatype:texts AND (collection:comicbookplus OR collection:digitalcomicmuseum)`); for (const f of ['identifier','title','creator','year']) x.searchParams.append('fl[]', f); x.searchParams.set('rows', limit); x.searchParams.set('page', page); x.searchParams.set('output', 'json'); return { url: x.href }; }
    default: throw new Error('Unknown source');
  }
}
const EXTRACT = {
  gutenberg: j => (j.results || []).map(normalizeGutendex),
  openlibrary: j => (j.docs || []).map(normalizeOpenLibrary),
  mangadex: j => (j.data || []).map(normalizeMangaDex),
  anilist: j => (j.data?.Page?.media || []).map(normalizeAniList),
  mal: j => (j.data || []).map(normalizeJikan),
  commons: j => Object.values(j.query?.pages || {}).map(normalizeCommons),
  iacomics: j => (j.response?.docs || []).map(normalizeArchiveComic)
};

/** Fetch one source. Throws on network/HTTP error; returns normalised works. */
export async function searchSource(source, opts = {}, { fetchFn = globalThis.fetch, signal } = {}) {
  const { url, init } = buildRequest(source, opts);
  const r = await fetchFn(url, { ...init, signal, headers: { accept: 'application/json', ...(init?.headers || {}) } });
  if (!r.ok) throw Object.assign(new Error(`${SOURCES[source].label} returned HTTP ${r.status}`), { status: r.status });
  return EXTRACT[source](await r.json()).filter(Boolean);
}

/** Query several sources in parallel; one failing source never breaks the rest. */
export async function searchAll(sources, opts = {}, ctx = {}) {
  // ctx.fallback(source, opts) -> works[]: tried when the direct request fails (e.g. browser CORS), such as the server route /api/read/catalog.
  const one = async s => { try { return await searchSource(s, opts, ctx); } catch (e) { if (!ctx.fallback) throw e; try { return await ctx.fallback(s, opts); } catch (e2) { throw new Error(e.message + '; server fallback: ' + e2.message); } } };
  const res = await Promise.allSettled(sources.map(one));
  const works = [], errors = {};
  res.forEach((r, i) => r.status === 'fulfilled' ? works.push(...r.value) : (errors[sources[i]] = String(r.reason?.message || r.reason).slice(0, 200)));
  const seen = new Set(), out = [];
  for (const w of works) { const k = w.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') + '|' + (w.creators[0]?.name || '').toLowerCase().replace(/[^\p{L}]+/gu, ''); if (!seen.has(k)) { seen.add(k); out.push(w); } }
  return { works: applySchoolMode(out, opts.schoolMode !== false), errors };
}

/** School mode keeps only titles rated 'general'. Unrated/teen/mature are hidden. */
export const applySchoolMode = (works, on) => on ? works.filter(w => w.rating === 'general') : works;

/** Librarian review list: { "anilist:30002": "general", ... }. Only titles on it can be upgraded to 'general' (School mode). Never downgrades. */
export function applyReview(works, reviewed = {}) {
  return works.map(w => (reviewed[w.id] === 'general' && w.rating !== 'mature') ? { ...w, rating: 'general' } : (reviewed[w.id] === 'mature' || reviewed[w.id] === 'teen') ? { ...w, rating: reviewed[w.id] } : w);
}
