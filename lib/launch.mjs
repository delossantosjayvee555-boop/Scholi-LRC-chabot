import { sameOrigin, boundedJson, createAdmission, busyResponse } from './admission.mjs';
import { createAdminGate } from './security/admin-gate.mjs';
import { federate } from './search/federated.mjs';

// Independent local quotas so optional counters never consume chatbot capacity.
const quota = () => createAdmission({ env: { SCHOLI_IP_RATE_PER_MIN: 120 },
  localBuckets: new Map(), active: new Map() });
const searches = quota(), events = quota();
const gate = createAdminGate({scope:'site-usage'});
const fields = ['home','ask','videos','studio'];
const reply = (data, status = 200) => Response.json(data, {status, headers:{'cache-control':'no-store'}});
const fail = status => reply({ok:false}, status);

async function counts(event) {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!endpoint || !token || new URL(endpoint).protocol !== 'https:') return fail(503);
  const day = new Date().toISOString().slice(0,10);
  const key = 'scholi:usage:' + day;
  const command = event
    ? ['EVAL', "redis.call('HINCRBY',KEYS[1],ARGV[1],1) redis.call('EXPIRE',KEYS[1],2592000) return 1",1,key,event]
    : ['HMGET',key,...fields];
  const response = await fetch(new URL(endpoint).origin, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(2500),
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify(command)
  });
  const {result,error} = await response.json();
  if (!response.ok || error) return fail(503);
  if (event) return reply({ok:true});
  return reply({day,...Object.fromEntries(fields.map((name,i)=>[name,Number(result[i] || 0)]))});
}

export async function launch(request, usage) {
  if (!sameOrigin(request)) return fail(403);
  let lease;
  try {
    if (usage && request.method === 'GET') {
      const auth = await gate({headers:Object.fromEntries(request.headers)},process.env.ADMIN_PIN || '');
      if (!auth.ok) return fail(auth.status || 403);
      return await counts();
    }
    if (request.method !== 'POST') return fail(405);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return fail(415);
    const body = await boundedJson(request,512);
    if (Object.keys(body).length !== 1) return fail(400);
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    if (usage ? !fields.includes(body.event) : query.length < 3 || query.length > 140) return fail(400);
    lease = await (usage ? events : searches)(request);
    if (!lease.ok) return busyResponse(lease);
    if (usage) return await counts(body.event);
    const providers = ['openalex','core'].filter(name => process.env[name.toUpperCase()+'_API_KEY']);
    if (!providers.length) return fail(503);
    const {docs,status} = await federate(providers,query,{signal:request.signal});
    if (!Object.values(status).some(s=>s.ok)) return fail(503);
    return reply({records:docs.slice(0,30).map(d=>({
      title:d.title, url:d.url, doi:d.doi, year:d.year, journal:d.venue, src:d.provider,
      authors:d.authors.map(a=>a.name || [a.family,a.given].filter(Boolean).join(', '))
    }))});
  } catch (e) {
    return fail([400,413].includes(e.status) ? e.status : 503);
  } finally {
    if (lease?.ok) lease.release();
  }
}
