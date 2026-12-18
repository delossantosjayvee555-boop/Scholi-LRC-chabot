// AniList "Browse all stories" -> SCHOLI READ Collection Hall.
// Uses the same AniList request, the same safety filters (adult and Ecchi/Hentai titles dropped, cover required,
// official publisher links only) and the same normalizer as the homepage "Browse all stories" panel, then turns each
// title into a SCHOLI READ work so the hall can show its schema, JSON, SQL and English tabs and save it to the
// SCHOLI Nexus collection. Metadata only: chapters are always read on the publisher's own site.
// Pure module (no DOM): fetch and storage are injected, which keeps it testable in Node.
import { searchMedia } from '../../public/scholi-stories-discover-core.mjs';
import { normalizeWork } from './schema.mjs';

export const STORIES_CACHE_KEY = 'scholi-read:anilist-stories:v1';
export const STORIES_TTL = 6 * 3600e3;
export const STORY_FORMATS = ['manga', 'manhwa', 'manhua'];
const LANG = { manga: 'ja', manhwa: 'ko', manhua: 'zh' };
const STATUS = { Completed: 'completed', Ongoing: 'ongoing', 'On hiatus': 'hiatus', Cancelled: 'cancelled' };

/** One normalized AniList story (from scholi-stories-discover-core) -> a SCHOLI READ work, or null. */
export function storyToWork(s, now = () => new Date().toISOString()) {
  if (!s || typeof s.id !== 'string' || !/^anilist-\d+$/.test(s.id)) return null;
  const webtoon = s.formats.includes('webtoon');
  const kind = webtoon ? 'webcomic' : s.formats[0];
  const official = (s.officialLinks || []).map(l => ({ label: 'Read on ' + l.site, url: l.url, kind: 'official' }));
  return normalizeWork({
    source: 'anilist', sourceId: s.id.slice(8), sourceUrl: s.recordUrl,
    title: s.title, kind, creators: (s.author ? s.author.split(', ') : []).map(name => ({ name, role: 'author' })),
    language: 'en', originalLanguage: LANG[s.formats[0]] || null,
    description: s.summary, status: STATUS[s.status] || 'unknown', chapters: s.chapters,
    coverUrl: s.cover, rating: 'unrated',
    access: official.length ? 'official-link' : 'metadata-only',
    rights: { status: 'copyrighted', statement: 'Catalogue record from AniList. Chapters are read on the publisher\u2019s own site; SCHOLI READ does not host them.' },
    tags: [...s.formats, ...(s.genres || [])], subjects: s.genres || [],
    identifiers: { anilist: s.id.slice(8) },
    links: [...official, { label: 'AniList record', url: s.recordUrl, kind: 'info' }],
    publisher: s.platform && s.platform !== 'AniList record' ? s.platform : '',
    harvestedAt: now()
  });
}

const readCache = (storage, nowMs) => {
  try { const v = JSON.parse(storage?.getItem(STORIES_CACHE_KEY)); if (v && Array.isArray(v.works) && nowMs - v.at < STORIES_TTL) return v; } catch { /* no cache */ }
  return null;
};

/**
 * Fetch page 1 of manga, manhwa and manhua (popular first) and return SCHOLI READ works.
 * A format that fails is skipped; `failed` lists them. Fresh results are cached for 6 hours unless `force`.
 * Returns { works, failed, cached, at }.
 */
export async function loadStories({ fetchImpl = globalThis.fetch, storage = null, formats = STORY_FORMATS, force = false, nowMs = Date.now() } = {}) {
  if (!force) { const c = readCache(storage, nowMs); if (c) return { works: c.works.map(w => normalizeWork({ ...w, source: w.source, sourceId: w.sourceId })).filter(Boolean), failed: [], cached: true, at: c.at }; }
  const results = await Promise.all(formats.map(f => searchMedia({ format: f, page: 1 }, fetchImpl).then(r => ({ f, items: r.items }), () => ({ f, items: null }))));
  const seen = new Set(), works = [], failed = [];
  for (const r of results) {
    if (!r.items) { failed.push(r.f); continue; }
    for (const s of r.items) { const w = storyToWork(s); if (w && !seen.has(w.id)) { seen.add(w.id); works.push(w); } }
  }
  if (works.length) { try { storage?.setItem(STORIES_CACHE_KEY, JSON.stringify({ at: nowMs, works })); } catch { /* quota or blocked */ } }
  else if (failed.length === formats.length) { const stale = (() => { try { const v = JSON.parse(storage?.getItem(STORIES_CACHE_KEY)); return v && Array.isArray(v.works) ? v : null; } catch { return null; } })(); if (stale) return { works: stale.works, failed, cached: true, at: stale.at }; }
  return { works, failed, cached: false, at: nowMs };
}
