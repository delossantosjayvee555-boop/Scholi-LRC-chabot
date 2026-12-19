/* Browse-all metadata: titles, authors, covers and chapter counts from AniList's public bibliographic API.
   Metadata only. Chapters are always read on the publisher's own site. No DOM here; fetch is injectable for tests. */
import { safeHttps } from './scholi-stories-core.mjs';

export const ANILIST_URL = 'https://graphql.anilist.co';
export const PAGE_SIZE = 24;

/* Publisher and platform sites a "Read on" button may point to. Anything else is dropped. */
export const OFFICIAL_HOSTS = {
  'viz.com': 'VIZ', 'webtoons.com': 'WEBTOON', 'mangaplus.shueisha.co.jp': 'MANGA Plus', 'tappytoon.com': 'Tappytoon',
  'tapas.io': 'Tapas', 'comikey.com': 'Comikey', 'lezhin.com': 'Lezhin', 'kmanga.kodansha.com': 'K Manga',
  'azuki.co': 'Azuki', 'global.bookwalker.jp': 'BOOK\u2606WALKER'
};
const WEBTOON_HOSTS = new Set(['webtoons.com', 'tapas.io', 'tappytoon.com', 'lezhin.com']);
const BLOCKED_GENRES = new Set(['hentai', 'ecchi']);
const COUNTRY = { manga: 'JP', manhwa: 'KR', manhua: 'CN' };
const STATUS = { FINISHED: 'Completed', RELEASING: 'Ongoing', NOT_YET_RELEASED: 'Not yet released', CANCELLED: 'Cancelled', HIATUS: 'On hiatus' };

const QUERY = `query($page:Int,$perPage:Int,$search:String,$country:CountryCode,$sort:[MediaSort]){Page(page:$page,perPage:$perPage){pageInfo{hasNextPage}media(type:MANGA,format_in:[MANGA,ONE_SHOT],isAdult:false,search:$search,countryOfOrigin:$country,sort:$sort){id title{romaji english}coverImage{large color}chapters status genres description(asHtml:false)siteUrl countryOfOrigin isAdult staff(perPage:6,sort:RELEVANCE){edges{role node{name{full}}}}externalLinks{site url type}}}}`;

export function buildRequest({ search = '', format = 'manga', page = 1 } = {}) {
  const q = String(search || '').trim().slice(0, 80);
  return {
    query: QUERY,
    variables: {
      page: Math.max(1, Math.floor(Number(page) || 1)),
      perPage: PAGE_SIZE,
      search: q || null,
      country: COUNTRY[format] || null,
      sort: [q ? 'SEARCH_MATCH' : 'POPULARITY_DESC']
    }
  };
}

const hostKey = (href) => {
  try {
    const h = new URL(href).hostname.toLowerCase();
    return Object.keys(OFFICIAL_HOSTS).find((k) => h === k || h.endsWith('.' + k)) || null;
  } catch { return null; }
};

export function plainText(html, max = 600) {
  const s = String(html == null ? '' : html)
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '\u2026' : s;
}

export function officialLinks(links) {
  const out = [];
  const seen = new Set();
  for (const l of Array.isArray(links) ? links : []) {
    if (!l || (l.type !== 'STREAMING' && l.type !== 'INFO')) continue;
    const url = safeHttps(l.url);
    const key = url && hostKey(url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ site: OFFICIAL_HOSTS[key], host: key, url });
  }
  return out;
}

function authorOf(staff) {
  const edges = (staff && Array.isArray(staff.edges)) ? staff.edges : [];
  const names = [];
  for (const e of edges) {
    const role = String((e && e.role) || '');
    const name = e && e.node && e.node.name && e.node.name.full;
    if (name && /story|art/i.test(role) && !names.includes(name)) names.push(String(name).slice(0, 60));
  }
  return names.slice(0, 3).join(', ');
}

/* One AniList media object -> a record for the panel, or null when it must not be shown. */
export function normalizeMedia(m) {
  if (!m || typeof m !== 'object' || m.isAdult === true || !Number.isInteger(m.id) || m.id < 1) return null;
  const genres = (Array.isArray(m.genres) ? m.genres : []).map(String);
  if (genres.some((g) => BLOCKED_GENRES.has(g.toLowerCase()))) return null;
  const t = m.title || {};
  const title = String(t.english || t.romaji || '').trim().slice(0, 120);
  const cover = (() => {
    const u = safeHttps(m.coverImage && m.coverImage.large);
    return u && /(^|\.)anilist\.co$/.test(new URL(u).hostname) ? u : null;
  })();
  if (!title || !cover) return null; /* every listed title must have a cover */
  const links = officialLinks(m.externalLinks);
  const formats = [];
  if (m.countryOfOrigin === 'JP') formats.push('manga');
  else if (m.countryOfOrigin === 'KR') formats.push('manhwa');
  else if (m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW') formats.push('manhua');
  if (links.some((l) => WEBTOON_HOSTS.has(l.host))) formats.push('webtoon');
  if (!formats.length) return null;
  const site = safeHttps(m.siteUrl);
  const recordUrl = site && /^https:\/\/anilist\.co\/manga\/\d+/.test(site) ? site : 'https://anilist.co/manga/' + m.id;
  return {
    id: 'anilist-' + m.id,
    title,
    author: authorOf(m.staff),
    formats,
    platform: links[0] ? links[0].site : 'AniList record',
    url: links[0] ? links[0].url : recordUrl,
    officialLinks: links,
    recordUrl,
    chapters: Number.isInteger(m.chapters) && m.chapters > 0 ? m.chapters : null,
    status: STATUS[m.status] || '',
    genres: genres.slice(0, 5),
    summary: plainText(m.description),
    cover,
    coverColor: /^#[0-9a-f]{6}$/i.test(String(m.coverImage.color || '')) ? m.coverImage.color : '#1a49a8',
    chapterUrlTemplate: null
  };
}

/* Ready-to-edit entry for public/stories.json. Starts unapproved: the librarian sets the age and approval. */
export function shelfSnippet(item, today = new Date()) {
  const e = {
    id: item.id, title: item.title, author: item.author, formats: item.formats, platform: item.platform, url: item.url,
    minAge: null, ageRating: '', approved: false, coverApproved: false, cover: item.cover
  };
  if (item.chapters) { e.chapters = item.chapters; e.chaptersAsOf = today.toISOString().slice(0, 10); }
  return JSON.stringify(e, null, 2);
}

/* fetchImpl is injectable. Throws Error('rate') on 429, Error('network') otherwise. */
export async function searchMedia(opts, fetchImpl = globalThis.fetch) {
  let res;
  try {
    res = await fetchImpl(ANILIST_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(buildRequest(opts)) });
  } catch { throw new Error('network'); }
  if (res.status === 429) throw new Error('rate');
  if (!res.ok) throw new Error('network');
  let body;
  try { body = await res.json(); } catch { throw new Error('network'); }
  const page = body && body.data && body.data.Page;
  if (!page || !Array.isArray(page.media)) throw new Error('network');
  return { items: page.media.map(normalizeMedia).filter(Boolean), hasNext: !!(page.pageInfo && page.pageInfo.hasNextPage) };
}
