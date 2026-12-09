/* Three-layer cache for SEARCH METADATA. L1 in-process LRU, L2 Upstash Redis (optional), L3 is the Supabase table in the migration.
   Keys always include tenant, language, filters, role, knowledge-base version and response type, so private content can never be
   served to another school. AI-written claims are refused by set(): only retrieved, source-attributed metadata is cached. */
import { createHash } from 'node:crypto';
import { normalize } from './query.mjs';

export const cacheKey = ({ tenant = 'public', lang = 'en', filters = {}, role = 'public', kb = '1', kind = 'results', query = '' } = {}) => {
  const f = Object.keys(filters || {}).sort().filter((k) => filters[k] !== '' && filters[k] != null && filters[k] !== false).map((k) => k + '=' + filters[k]).join('&');
  return 'scholi:s:' + createHash('sha256').update([tenant, lang, role, kb, kind, f, normalize(query)].join('\u0001')).digest('hex').slice(0, 40);
};
const contentTerms = (q) => new Set(normalize(q).split(' ').filter((w) => w.length > 2));
export const jaccard = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return a.size + b.size - i ? i / (a.size + b.size - i) : 0; };

export class SearchCache {
  constructor({ max = 500, ttlMs = 10 * 60_000, staleMs = 60 * 60_000, semanticThreshold = 0.8, env = process.env, fetchImpl = fetch, now = Date.now } = {}) {
    Object.assign(this, { max, ttlMs, staleMs, semanticThreshold, env, fetchImpl, now });
    this.m = new Map(); this.inflight = new Map(); this.stats = { l1: 0, l2: 0, semantic: 0, stale: 0, miss: 0, coalesced: 0, rejected: 0 };
  }
  scope(meta) { return [meta.tenant || 'public', meta.lang || 'en', meta.role || 'public', meta.kb || '1', meta.kind || 'results', JSON.stringify(meta.filters || {})].join('|'); }
  async redis(cmd) {
    const { UPSTASH_REDIS_REST_URL: u, UPSTASH_REDIS_REST_TOKEN: t } = this.env; if (!u || !t || (this.redisDownUntil || 0) > this.now()) return null;
    try { const url = new URL(u); if (url.protocol !== 'https:') return null; const r = await this.fetchImpl(url.origin, { method: 'POST', headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(1200) }); const j = await r.json(); if (!r.ok || j.error) throw new Error('redis'); return j.result; }
    catch { this.redisDownUntil = this.now() + 15_000; return null; }
  }
  /** -> {value, state:'fresh'|'stale', layer} | null */
  async get(key, meta = {}, query = '') {
    const e = this.m.get(key), t = this.now();
    if (e) { if (t < e.exp) { this.m.delete(key); this.m.set(key, e); this.stats.l1++; return { value: e.value, state: 'fresh', layer: 'l1' }; } if (t < e.exp + this.staleMs) { this.stats.stale++; return { value: e.value, state: 'stale', layer: 'l1' }; } this.m.delete(key); }
    const raw = await this.redis(['GET', key]);
    if (raw) { try { const v = JSON.parse(raw); this.put(key, v, meta, query, this.ttlMs, true); this.stats.l2++; return { value: v, state: 'fresh', layer: 'l2' }; } catch { /* corrupt entry: ignore */ } }
    if (query) { // semantic reuse: same scope, near-identical meaning
      const sc = this.scope(meta), qs = contentTerms(query); let best = null, bs = 0;
      for (const x of this.m.values()) if (x.scope === sc && t < x.exp && x.terms) { const s = jaccard(qs, x.terms); if (s > bs) { bs = s; best = x; } }
      if (best && bs >= this.semanticThreshold) { this.stats.semantic++; return { value: best.value, state: 'fresh', layer: 'semantic', similarity: +bs.toFixed(2) }; }
    }
    this.stats.miss++; return null;
  }
  put(key, value, meta, query, ttl, skipRedis) { this.m.delete(key); this.m.set(key, { value, exp: this.now() + ttl, scope: this.scope(meta), terms: query ? contentTerms(query) : null }); while (this.m.size > this.max) this.m.delete(this.m.keys().next().value); }
  async set(key, value, meta = {}, query = '', { ttlMs = this.ttlMs, ai = false } = {}) {
    if (ai || value?.ai || value?.generated) { this.stats.rejected++; return false; } // never persist unverified AI claims as knowledge
    this.put(key, value, meta, query, ttlMs);
    if ((meta.tenant || 'public') === 'public') await this.redis(['SET', key, JSON.stringify(value), 'EX', Math.ceil((ttlMs + this.staleMs) / 1000)]);
    return true;
  }
  invalidate(pred = () => true) { let n = 0; for (const [k, v] of this.m) if (pred(k, v)) { this.m.delete(k); n++; } return n; }
  invalidateTenant(tenant) { return this.invalidate((_, v) => v.scope.startsWith(tenant + '|')); }
  /** Request coalescing: identical concurrent loads share one call. The call is aborted only when every waiter has cancelled. */
  coalesce(key, load) {
    let f = this.inflight.get(key);
    if (f) { f.n++; this.stats.coalesced++; } else { const ac = new AbortController(); f = { n: 1, ac, p: new Promise((res) => res(load(ac.signal))).finally(() => this.inflight.delete(key)) }; this.inflight.set(key, f); }
    const release = () => { if (--f.n <= 0) f.ac.abort(); };
    return { promise: f.p, release };
  }
  /** Cache-aside with stale-while-revalidate. `load(signal)` must return source-attributed metadata only. */
  async cached(meta, query, load, { ttlMs, onRefresh } = {}) {
    const key = cacheKey({ ...meta, query }), hit = await this.get(key, meta, query);
    if (hit?.state === 'fresh') return { ...hit, key };
    if (hit?.state === 'stale') { const c = this.coalesce(key + ':r', load); c.promise.then(async (v) => { if (v && v.ok !== false) { await this.set(key, v, meta, query, { ttlMs }); onRefresh?.(v); } }).catch(() => {}).finally(c.release); return { ...hit, key, revalidating: true }; }
    const c = this.coalesce(key, load); try { const v = await c.promise; if (v && v.ok !== false && !v.partialFailure) await this.set(key, v, meta, query, { ttlMs }); return { value: v, state: 'miss', layer: 'origin', key }; } finally { c.release(); }
  }
  /** Share of lookups that avoided an origin call: cache hits plus requests that joined an in-flight identical load. */
  ratio() { const s = this.stats, hits = s.l1 + s.l2 + s.semantic, all = hits + s.miss; return all ? Math.min(1, (hits + s.coalesced) / all) : 0; }
}
export const sharedCache = new SearchCache();
