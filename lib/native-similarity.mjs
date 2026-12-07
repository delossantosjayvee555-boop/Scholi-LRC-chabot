import {admit, boundedJson, busyResponse, sameOrigin} from './admission.mjs';

const respond = (body, status = 200) => Response.json(body, {status, headers: {'cache-control': 'no-store'}});

export async function nativeSimilarity(request, {env = process.env, send = fetch} = {}) {
  let endpoint;
  try {
    const url = new URL(env.SCHOLI_SIMILARITY_WORKER_URL);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol === 'https:' || (local && url.protocol === 'http:')) &&
        !url.username && !url.password && env.SCHOLI_SIMILARITY_WORKER_TOKEN) {
      endpoint = new URL('/compare', url.origin);
    }
  } catch { /* Unconfigured installations retain their local checker. */ }
  if (!sameOrigin(request)) return respond({error: 'Cross-origin request denied.'}, 403);
  if (request.method === 'GET') return respond({enabled: Boolean(endpoint)});
  if (request.method !== 'POST') return respond({error: 'Use POST to compare.'}, 405);
  if (!endpoint) return respond({error: 'Server comparison is not configured.'}, 503);
  const lease = await admit(request, 'native-similarity');
  if (!lease.ok) return busyResponse(lease);
  try {
    const {draft, sources} = await boundedJson(request, 260000);
    if (typeof draft !== 'string' || !Array.isArray(sources) || !sources.length || sources.length > 15 ||
        [draft, ...sources].some(t => typeof t !== 'string' || !t.trim() || t.length > 15000) ||
        sources.reduce((sum, t) => sum + t.length, draft.length) > 60000) {
      return respond({error: 'Use 1–15 references, up to 15,000 characters per text and 60,000 total.'}, 400);
    }
    const result = await send(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(35000),
      headers: {'content-type': 'application/json', authorization: 'Bearer ' + env.SCHOLI_SIMILARITY_WORKER_TOKEN},
      body: JSON.stringify({draft, sources})
    });
    if (result.status === 400) return respond({error: 'Each text must contain at least five words.'}, 400);
    if (!result.ok) return respond({error: 'The comparison worker is unavailable.'}, 503);
    const data = await result.json();
    if (!data.ok || data.sources?.length !== sources.length) throw Error('Invalid worker response');
    return respond(data);
  } catch (e) {
    if ([400,413].includes(e.status)) return respond({error: e.message}, e.status);
    return respond({error: 'The comparison worker did not complete the review.'}, 503);
  } finally { lease.release(); }
}
