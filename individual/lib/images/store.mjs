/** Settings, cache, usage counters and review state for visuals. Upstash Redis when configured; otherwise in memory (resets on cold start). */
const env = (k, ...alts) => [k, ...alts].map((x) => process.env[x]).find(Boolean) || '';
const redisUrl = () => env('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL');
const redisToken = () => env('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN');
export const hasRedis = () => !!(redisUrl() && redisToken());
const mem = new Map();

async function redis(cmd) {
  const r = await fetch(redisUrl(), { method: 'POST', headers: { authorization: `Bearer ${redisToken()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return (await r.json()).result;
}
const memGet = (k) => { const e = mem.get(k); if (!e) return null; if (e.exp && e.exp < Date.now()) { mem.delete(k); return null; } return e.v; };
export async function kvGet(key) { if (hasRedis()) { try { return await redis(['GET', key]); } catch { /* fall through */ } } return memGet(key); }
export async function kvSet(key, value, ttlSec = 0) {
  if (hasRedis()) { try { await redis(ttlSec ? ['SET', key, value, 'EX', String(ttlSec)] : ['SET', key, value]); return; } catch { /* fall through */ } }
  mem.set(key, { v: value, exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 });
}
export async function kvIncr(key, ttlSec = 0) {
  if (hasRedis()) { try { const n = await redis(['INCR', key]); if (n === 1 && ttlSec) await redis(['EXPIRE', key, String(ttlSec)]); return Number(n); } catch { /* fall through */ } }
  const n = Number(memGet(key) || 0) + 1; mem.set(key, { v: String(n), exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 }); return n;
}
export async function kvDel(key) { if (hasRedis()) { try { await redis(['DEL', key]); } catch { /* ignore */ } } mem.delete(key); }
export async function kvSAdd(key, member) { if (hasRedis()) { try { await redis(['SADD', key, member]); return; } catch { /* fall through */ } } const cur = new Set(JSON.parse(memGet(key) || '[]')); cur.add(member); mem.set(key, { v: JSON.stringify([...cur]), exp: 0 }); }
export async function kvSRem(key, member) { if (hasRedis()) { try { await redis(['SREM', key, member]); } catch { /* ignore */ } } const cur = new Set(JSON.parse(memGet(key) || '[]')); cur.delete(member); mem.set(key, { v: JSON.stringify([...cur]), exp: 0 }); }
export async function kvSMembers(key) { if (hasRedis()) { try { return (await redis(['SMEMBERS', key])) || []; } catch { /* fall through */ } } return JSON.parse(memGet(key) || '[]'); }

export const DEFAULTS = { retrievalEnabled: true, generationEnabled: true, autoGenerate: false, maxImagesPerAnswer: 1, dailyGenerationLimit: 200, disabledProviders: [], minRelevance: 0.45, reportsToHide: 2 };
const clampInt = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function cleanSettings(x = {}) {
  return {
    retrievalEnabled: x.retrievalEnabled !== false, generationEnabled: x.generationEnabled !== false, autoGenerate: x.autoGenerate === true,
    maxImagesPerAnswer: clampInt(x.maxImagesPerAnswer, 1, 3, DEFAULTS.maxImagesPerAnswer), dailyGenerationLimit: clampInt(x.dailyGenerationLimit, 0, 5000, DEFAULTS.dailyGenerationLimit),
    disabledProviders: (Array.isArray(x.disabledProviders) ? x.disabledProviders : []).map(String).filter((p) => /^[a-z]{3,20}$/.test(p)).slice(0, 10),
    minRelevance: Math.min(0.9, Math.max(0.2, Number(x.minRelevance) || DEFAULTS.minRelevance)), reportsToHide: clampInt(x.reportsToHide, 1, 20, DEFAULTS.reportsToHide),
  };
}
export async function getSettings() { try { const raw = hasRedis() ? await redis(['GET','scholi:img:settings']) : await kvGet('scholi:img:settings'); return cleanSettings(raw ? JSON.parse(raw) : {}); } catch { return { ...DEFAULTS, generationEnabled:false, retrievalEnabled:false }; } }
export async function saveSettings(x) { const s = cleanSettings(x); if(hasRedis())await redis(['SET','scholi:img:settings',JSON.stringify(s)]);else await kvSet('scholi:img:settings', JSON.stringify(s)); return s; }

const day = () => new Date().toISOString().slice(0, 10);
export const generationsToday = async (strict=false) => Number((await (strict&&hasRedis()?redis(['GET',`scholi:img:gen:${day()}`]):kvGet(`scholi:img:gen:${day()}`))) || 0);
export const countGeneration = () => kvIncr(`scholi:img:gen:${day()}`, 172800);
export async function reserveGeneration(limit) {
 const key=`scholi:img:gen:${day()}`;
 if(hasRedis()) {
  try {
   const script="local n=tonumber(redis.call('GET',KEYS[1]) or '0'); if n>=tonumber(ARGV[1]) then return 0 end; redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],172800); return 1";
   return Number(await redis(['EVAL',script,'1',key,String(limit)]))===1;
  }catch{return false;}
 }
 // Local development only; production must configure shared state.
 if(process.env.VERCEL==='1')return false;
 if(Number(memGet(key)||0)>=limit)return false;
 const n=Number(memGet(key)||0)+1;mem.set(key,{v:String(n),exp:Date.now()+172800000});return true;
}
export const countRetrieval = (ok) => kvIncr(`scholi:img:${ok ? 'hit' : 'miss'}:${day()}`, 172800);
export const countError = () => kvIncr(`scholi:img:err:${day()}`, 172800);
export async function usage() { const d = day(); const g = async (k) => Number((await kvGet(`scholi:img:${k}:${d}`)) || 0); return { date: d, generations: await g('gen'), retrievalHits: await g('hit'), retrievalMisses: await g('miss'), errors: await g('err') }; }

export const flaggedIds = async () => new Set(await kvSMembers('scholi:img:hidden'));
export const rejectedIds = async () => new Set(await kvSMembers('scholi:img:rejected'));
export const approvedIds = async () => new Set(await kvSMembers('scholi:img:approved'));
export async function reportImage(id, reason, hideAt) {
  const n = await kvIncr(`scholi:img:reports:${id}`, 60 * 86400);
  await kvSAdd('scholi:img:reported', id); await kvSet(`scholi:img:reason:${id}`, String(reason).slice(0, 200), 60 * 86400);
  if (n >= hideAt) await kvSAdd('scholi:img:hidden', id);
  return n;
}
export async function reviewImage(id, decision) {
  if (decision === 'approve') { await kvSAdd('scholi:img:approved', id); await kvSRem('scholi:img:hidden', id); await kvSRem('scholi:img:rejected', id); await kvSRem('scholi:img:reported', id); await kvDel(`scholi:img:reports:${id}`); }
  else { await kvSAdd('scholi:img:rejected', id); await kvSRem('scholi:img:approved', id); await kvSRem('scholi:img:reported', id); }
}
export async function reportedQueue() {
  const ids = await kvSMembers('scholi:img:reported'); const out = [];
  for (const id of ids.slice(0, 100)) out.push({ image_id: id, reports: Number((await kvGet(`scholi:img:reports:${id}`)) || 0), reason: (await kvGet(`scholi:img:reason:${id}`)) || '', record: JSON.parse((await kvGet(`scholi:img:rec:${id}`)) || 'null') });
  return out;
}
export const rememberRecord = (rec) => kvSet(`scholi:img:rec:${rec.image_id}`, JSON.stringify(rec), 30 * 86400);
