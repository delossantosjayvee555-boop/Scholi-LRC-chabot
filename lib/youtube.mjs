/** The only code that talks to YouTube for the video library. Used by the librarian and the weekly refresh, never by learners. */
import { idOf, parseDuration } from './core.mjs';

/** oEmbed needs no API key. 401 = the owner turned embedding off, 404 = private or removed. */
export async function oembed(id, fetcher = fetch) {
  const u = new URL('https://www.youtube.com/oembed');
  u.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${id}`, format: 'json' });
  const r = await fetcher(u, { signal: AbortSignal.timeout(8000), redirect: 'error' });
  if (r.status === 401) return { ok: false, error: 'The owner does not allow this video to be embedded.' };
  if (r.status === 404) return { ok: false, error: 'The video was not found (removed or private).' };
  if (!r.ok) return { ok: false, error: `YouTube answered ${r.status}.` };
  const j = await r.json();
  return { ok: true, title: j.title, channel: j.author_name };
}

/** One batched call for up to 50 ids costs one quota unit. Optional: needs YOUTUBE_API_KEY. */
export async function details(ids, key, fetcher = fetch) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const u = new URL('https://www.googleapis.com/youtube/v3/videos');
    u.search = new URLSearchParams({ part: 'snippet,contentDetails,status', id: ids.slice(i, i + 50).join(','), maxResults: '50', key });
    const r = await fetcher(u, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!r.ok) throw new Error(`YouTube API ${r.status}`);
    for (const it of (await r.json()).items || []) {
      out.set(it.id, {
        title: it.snippet?.title, channel: it.snippet?.channelTitle, about: it.snippet?.description,
        duration: parseDuration(it.contentDetails?.duration),
        meta: { embeddable: it.status?.embeddable, madeForKids: it.status?.madeForKids, privacy: it.status?.privacyStatus, checkedAt: new Date().toISOString() },
      });
    }
  }
  return out;
}
export { idOf };

/** Librarian-only: find candidate videos for a search. One search costs 100 quota units, so it is run by hand, never by learners. */
export async function search(query, key, fetcher = fetch) {
  const u = new URL('https://www.googleapis.com/youtube/v3/search');
  u.search = new URLSearchParams({ part: 'snippet', type: 'video', safeSearch: 'strict', videoEmbeddable: 'true', maxResults: '6', q: String(query).slice(0, 120), key });
  const r = await fetcher(u, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (!r.ok) throw new Error(`YouTube API ${r.status}`);
  const ids = ((await r.json()).items || []).map((i) => i.id?.videoId).filter((x) => /^[\w-]{11}$/.test(x || ''));
  const det = ids.length ? await details(ids, key, fetcher) : new Map();
  return ids.filter((id) => det.has(id)).map((id) => ({ id, ...det.get(id) }));
}
