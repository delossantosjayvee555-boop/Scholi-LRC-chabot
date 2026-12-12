/** Supplementary video search. Strict SafeSearch, embeddable videos only. The API key stays on the server. */
await import('../public/scholi-videos.js'); // shares topicOf with the browser
const { match } = globalThis.ScholiVideos;
const cache = new Map(), TTL = 6 * 3600e3, MAX = 500;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const plain = (s) => String(s || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export async function videos(request, { env = process.env, fetcher = fetch } = {}) {
  if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
  const q = (new URL(request.url).searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (q.length < 3) return json({ error: 'Type a topic of at least 3 characters.' }, 400);
  if (!env.YOUTUBE_API_KEY) return json({ configured: false, items: [] });
  const key = q.toLowerCase(), hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return json({ configured: true, items: hit.items });
  const u = new URL('https://www.googleapis.com/youtube/v3/search');
  u.search = new URLSearchParams({ part: 'snippet', type: 'video', safeSearch: 'strict', videoEmbeddable: 'true', maxResults: '15', regionCode: 'PH', q: q + ' lesson', key: env.YOUTUBE_API_KEY });
  try {
    const r = await fetcher(u, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return json({ configured: true, items: [], unavailable: true });
    const found = ((await r.json()).items || []).filter((i) => /^[\w-]{11}$/.test(i.id?.videoId || ''))
      .map((i) => ({ id: i.id.videoId, title: plain(i.snippet?.title), channel: plain(i.snippet?.channelTitle), about: plain(i.snippet?.description) }));
    // Keep only videos whose title or description covers the question, closest first.
    const order = match(found.map((v) => ({ title: v.title, keywords: [v.about], url: 'https://youtu.be/' + v.id })), q, '');
    const items = order.map(({ id }) => found.find((v) => v.id === id)).slice(0, 4).map(({ id, title, channel }) => ({ id, title, channel }));
    if (cache.size >= MAX) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), items });
    return json({ configured: true, items });
  } catch { return json({ configured: true, items: [], unavailable: true }); }
}
