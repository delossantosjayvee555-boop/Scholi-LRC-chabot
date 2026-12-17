/* HTTP handlers for the Filipiniana repository and the Research Toolkit. Wired in api/gateway.mjs:
   GET  /api/research/filipiniana?q=&collection=&from=&to=&field=&page=   (add &diagnostics=1 for a live source check)
   POST /api/research/synthesis   { scope: "each" | "across", items: [...], focus }
   POST /api/research/outline     { topic, level, design, field } */
import { hasAI } from '../ai.mjs';
import { aiText } from '../ai-text.mjs';
import { admit, busyResponse, boundedJson, sameOrigin } from '../admission.mjs';
import { harvestMetadata } from './metadata-harvest.mjs';
import { browseFilipiniana, diagnostics } from './filipiniana.mjs';
import { synthesizeEach, synthesizeAcross, generateOutline } from './toolkit.mjs';

const json = (body, status = 200, cache = 'no-store') => Response.json(body, { status, headers: { 'cache-control': cache, 'x-content-type-options': 'nosniff' } });
const fail = (e, label) => json({ ok: false, error: [400, 413].includes(e?.status) ? e.message : `${label} is unavailable right now. Please try again.` }, [400, 413].includes(e?.status) ? e.status : 503);

export async function filipiniana(request, { browse = browseFilipiniana, check = diagnostics, harvest = harvestMetadata, admission = admit } = {}) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Use GET.' }, 405);
  let lease;
  try {
    lease = await admission(request, 'filipiniana'); if (!lease.ok) return busyResponse(lease);
    const q = new URL(request.url).searchParams;
    if (q.get('harvest') === '1') return json(await harvest({topic:q.get('topic'),scope:q.get('scope'),page:Number(q.get('page'))}),200,'public, s-maxage=300');
    if (q.get('diagnostics')) return json(await check());
    const r = await browse({ query: q.get('q') || '', collection: q.get('collection') || 'all', yearFrom: q.get('from'), yearTo: q.get('to'), field: q.get('field') || '', page: q.get('page'), perPage: q.get('per') });
    return json(r, 200, r.ok ? 'public, s-maxage=300, stale-while-revalidate=900' : 'no-store');
  } catch (e) { return fail(e, 'The Filipiniana repository'); } finally { lease?.release?.(); }
}

export async function synthesis(request, { ai = hasAI() ? aiText : undefined, admission = admit } = {}) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Use POST.' }, 405);
  let lease;
  try {
    if (!sameOrigin(request)) return json({ ok: false, error: 'Cross-origin request denied.' }, 403);
    const b = await boundedJson(request, 60000);
    lease = await admission(request, 'rtk-synthesis'); if (!lease.ok) return busyResponse(lease);
    if (b.scope === 'across') return json({ ok: true, ...(await synthesizeAcross(b.items, b.focus, { ai })) });
    return json({ ok: true, ...(await synthesizeEach(b.items, b.focus, { ai })) });
  } catch (e) { return fail(e, 'Synthesis'); } finally { lease?.release?.(); }
}

export async function outline(request, { ai = hasAI() ? aiText : undefined, admission = admit } = {}) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Use POST.' }, 405);
  let lease;
  try {
    if (!sameOrigin(request)) return json({ ok: false, error: 'Cross-origin request denied.' }, 403);
    const b = await boundedJson(request, 4000);
    lease = await admission(request, 'rtk-outline'); if (!lease.ok) return busyResponse(lease);
    return json({ ok: true, ...(await generateOutline(b, { ai })) });
  } catch (e) { return fail(e, 'The outline tool'); } finally { lease?.release?.(); }
}
