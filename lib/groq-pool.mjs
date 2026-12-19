import {readCompletion} from './chat-stream.mjs';
/** Groq free-tier pool.
 *
 *  Every (API key × model) pair is a "slot" with its own daily allowance, minute window, cooldown and health. Requests are
 *  spread over slots so no single allowance is drained first, small jobs go to small models, student questions may use the last
 *  part of an allowance that background jobs may not touch, and any failure moves on to the next slot. When every slot is
 *  exhausted the pool throws a 429 with `retryAfterMs`, and lib/ai-text.mjs falls through to the emergency providers, then to
 *  Scholi's local (no-AI) answers.
 *
 *  IMPORTANT, read before relying on it:
 *   - Groq applies limits per ORGANIZATION and per model. Several keys from the same organization share one allowance; only keys
 *     from different accounts/organizations give separate daily allowances. The pool cannot tell which is which, it learns from 429s.
 *   - The default limits below are the free-tier numbers as remembered when this was written, used at a safety factor (default 80 %).
 *     They are NOT verified and Groq changes them and its model list. Override with GROQ_MODELS, check with
 *     `node scripts/check-groq.mjs`, and trust the live rate-limit headers and 429 messages over these numbers.
 *   - Nothing here was tested against the live API from the build environment (no access). It is tested with a fake server.
 *  Keys are read from environment variables only and are never logged, returned or placed in status output.
 */
const BASE = 'https://api.groq.com/openai/v1';
const DAY_MS = 86400000;

/** id, tier (large | medium | small), requests/day, tokens/day, requests/min, tokens/min. Remembered free-tier values, unverified. */
export const DEFAULT_MODELS = [
  { id: 'llama-3.3-70b-versatile', tier: 'large', rpd: 1000, tpd: 100000, rpm: 30, tpm: 12000 },
  { id: 'openai/gpt-oss-120b', tier: 'large', rpd: 1000, tpd: 200000, rpm: 30, tpm: 8000 },
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', tier: 'medium', rpd: 1000, tpd: 500000, rpm: 30, tpm: 30000 },
  { id: 'qwen/qwen3-32b', tier: 'medium', rpd: 1000, tpd: 500000, rpm: 60, tpm: 6000 },
  { id: 'openai/gpt-oss-20b', tier: 'small', rpd: 1000, tpd: 200000, rpm: 30, tpm: 8000 },
  { id: 'llama-3.1-8b-instant', tier: 'small', rpd: 14400, tpd: 500000, rpm: 30, tpm: 6000 },
];
const TIERS = new Set(['large', 'medium', 'small']);

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
const ymd = (t) => new Date(t).toISOString().slice(0, 10);
const nextUtcMidnight = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };

/** "1h2m3.5s", "250ms", "7m12s", "30" (seconds) → milliseconds. */
export function parseDuration(s) {
  const t = String(s ?? '').trim();
  if (!t) return 0;
  if (/^\d+(?:\.\d+)?$/.test(t)) return Math.round(Number(t) * 1000);
  let ms = 0, any = false;
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(ms|h|m|s)/g)) { any = true; ms += Number(m[1]) * { ms: 1, s: 1000, m: 60000, h: 3600000 }[m[2]]; }
  return any ? Math.round(ms) : 0;
}

/** Parse GROQ_MODELS: "id:tier:rpd:tpd:rpm:tpm" entries separated by commas; trailing fields optional. Unknown ids get conservative defaults. */
export function parseModels(spec) {
  const known = new Map(DEFAULT_MODELS.map((m) => [m.id, m]));
  const list = String(spec || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  if (!list.length) return DEFAULT_MODELS.map((m) => ({ ...m }));
  const out = [];
  for (const entry of list) {
    const [id, tier, rpd, tpd, rpm, tpm] = entry.split(':');
    if (!/^[A-Za-z0-9._\-/]{3,80}$/.test(id)) continue;
    const base = known.get(id) || { tier: 'medium', rpd: 500, tpd: 50000, rpm: 20, tpm: 6000 };
    out.push({ id, tier: TIERS.has(tier) ? tier : base.tier, rpd: num(rpd, base.rpd), tpd: num(tpd, base.tpd), rpm: num(rpm, base.rpm), tpm: num(tpm, base.tpm) });
  }
  return out.length ? out : DEFAULT_MODELS.map((m) => ({ ...m }));
}

/** Keys from GROQ_API_KEYS (comma/space/newline separated), GROQ_API_KEY and GROQ_API_KEY_1..9. Deduplicated, trimmed, validated by shape only. */
export function readKeys(env) {
  const raw = [env.GROQ_API_KEYS, env.GROQ_API_KEY, ...Array.from({ length: 9 }, (_, i) => env['GROQ_API_KEY_' + (i + 1)])]
    .filter(Boolean).flatMap((s) => String(s).split(/[\s,;]+/)).map((s) => s.trim()).filter((s) => /^gsk_[A-Za-z0-9_\-]{16,}$/.test(s));
  return [...new Set(raw)].slice(0, 12);
}
export const groqConfigured = (env = process.env) => env.SCHOLI_GROQ_DISABLE !== '1' && readKeys(env).length > 0;

const strip = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^\s+|\s+$/g, '');
const estTokens = (system, messages, maxTokens) => Math.ceil((String(system || '').length + messages.reduce((n, m) => n + String(m.content || '').length, 0)) / 3.5) + Math.max(64, maxTokens);

function fail(status, message, extra = {}) { return Object.assign(new Error(message), { status, ...extra }); }

export function createGroqPool({ env = process.env, fetchImpl = (...a) => globalThis.fetch(...a), clock = Date.now, redisFetch = null } = {}) {
  const keys = readKeys(env);
  const models = parseModels(env.GROQ_MODELS);
  const factor = Math.min(1, Math.max(0.3, num(env.GROQ_BUDGET_FACTOR, 0.8)));
  const rv = Number(env.GROQ_RESERVE);
  const reserve = env.GROQ_RESERVE === undefined || env.GROQ_RESERVE === '' || !Number.isFinite(rv) ? 0.15 : Math.min(0.5, Math.max(0, rv));
  const labels = String(env.GROQ_KEY_LABELS || '').split(',').map((s) => s.trim().slice(0, 24));
  const dailyCap = num(env.GROQ_DAILY_REQUEST_CAP, 0); // optional cap across the whole pool
  const cacheSec = env.GROQ_CACHE_SEC === '0' ? 0 : num(env.GROQ_CACHE_SEC, 300);
  const redisBase = (() => { const b = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '', t = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || ''; try { const u = new URL(b); return t && u.protocol === 'https:' && !u.username ? { origin: u.origin, token: t } : null; } catch { return null; } })();
  let redisRetry = 0, lastSync = 0, rr = 0;
  const slots = [];
  keys.forEach((key, ki) => models.forEach((m) => slots.push({ id: 'k' + (ki + 1) + ':' + m.id, ki, key, model: m, day: ymd(clock()), req: 0, tok: 0, minute: [], coolUntil: 0, exhaustedUntil: 0, fails: 0, lastError: '', lastOkAt: 0, remReq: null })));
  const keyState = keys.map(() => ({ disabledUntil: 0, why: '' }));
  const modelState = new Map(models.map((m) => [m.id, { disabledUntil: 0, why: '' }]));
  const cache = new Map();
  let totals = { requests: 0, ok: 0, cached: 0, fallbacks: 0, exhausted: 0, tokens: 0, day: ymd(clock()) };

  const roll = (s, now) => { const d = ymd(now); if (s.day !== d) { s.day = d; s.req = 0; s.tok = 0; s.exhaustedUntil = Math.min(s.exhaustedUntil, now); s.remReq = null; } };
  const rollTotals = (now) => { const d = ymd(now); if (totals.day !== d) totals = { requests: 0, ok: 0, cached: 0, fallbacks: 0, exhausted: 0, tokens: 0, day: d }; };
  const minuteUse = (s, now) => { s.minute = s.minute.filter((x) => now - x.t < 60000); return { req: s.minute.length, tok: s.minute.reduce((n, x) => n + x.tok, 0) }; };
  const remainingFraction = (s) => Math.max(0, Math.min(1 - s.req / (s.model.rpd * factor), 1 - s.tok / (s.model.tpd * factor)));
  const slotDown = (s, now) => keyState[s.ki].disabledUntil > now || modelState.get(s.model.id).disabledUntil > now || s.exhaustedUntil > now || s.coolUntil > now;

  /** Slots allowed for this request, best first. */
  function candidates({ task, priority, need }, now) {
    slots.forEach((s) => roll(s, now));
    const out = [];
    for (const s of slots) {
      if (slotDown(s, now)) continue;
      const rem = remainingFraction(s);
      const floor = priority === 'student' ? 0 : reserve; // background work may not touch the last share of an allowance
      if (rem <= floor) continue;
      if (s.tok + need > s.model.tpd * factor && priority !== 'student') continue;
      if (s.tok + need > s.model.tpd) continue;
      const mu = minuteUse(s, now);
      if (mu.req >= s.model.rpm - 1 || mu.tok + need > s.model.tpm * 0.92) continue;
      if (need > s.model.tpm) continue; // would be rejected outright
      out.push({ s, rem });
    }
    const primary = (c) => c.s.model.tier !== 'small';
    const order = task === 'light' ? [(c) => !primary(c), primary] : [primary, (c) => !primary(c)];
    const sorted = [];
    for (const pick of order) sorted.push(...out.filter(pick).sort((a, b) => b.rem - a.rem || ((slots.indexOf(a.s) + rr) % slots.length) - ((slots.indexOf(b.s) + rr) % slots.length)));
    rr = (rr + 1) % Math.max(1, slots.length);
    return sorted.map((c) => c.s);
  }

  async function redis(commands) {
    if (!redisBase || clock() < redisRetry) return null;
    try {
      const f = redisFetch || fetchImpl;
      const r = await f(redisBase.origin + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + redisBase.token, 'content-type': 'application/json' }, body: JSON.stringify(commands), signal: AbortSignal.timeout(1500) });
      if (!r.ok) throw new Error('redis ' + r.status);
      return await r.json();
    } catch { redisRetry = clock() + 20000; return null; }
  }
  async function syncShared(now) { // other instances may have used the same allowances: take the larger counts
    if (!redisBase || now - lastSync < 30000) return;
    lastSync = now;
    const cmds = slots.flatMap((s) => [['GET', `scholi:groq:${s.day}:${s.id}:req`], ['GET', `scholi:groq:${s.day}:${s.id}:tok`]]);
    const res = await redis(cmds);
    if (!Array.isArray(res)) return;
    slots.forEach((s, i) => { const r = Number(res[i * 2]?.result), t = Number(res[i * 2 + 1]?.result); if (Number.isFinite(r)) s.req = Math.max(s.req, r); if (Number.isFinite(t)) s.tok = Math.max(s.tok, t); });
  }
  const shareUse = (s, tok) => { if (!redisBase) return; void redis([['INCRBY', `scholi:groq:${s.day}:${s.id}:req`, 1], ['INCRBY', `scholi:groq:${s.day}:${s.id}:tok`, tok], ['EXPIRE', `scholi:groq:${s.day}:${s.id}:req`, 172800], ['EXPIRE', `scholi:groq:${s.day}:${s.id}:tok`, 172800]]); };

  function onRateLimit(s, res, bodyText, now) {
    const msg = bodyText || '';
    const retryHeader = parseDuration(res.headers?.get?.('retry-after'));
    const m = /try again in\s+([0-9hms.\s]+?)(?:[.,]|$|\s*\()/i.exec(msg);
    const wait = retryHeader || (m ? parseDuration(m[1].replace(/\s+/g, '')) : 0);
    const daily = /per day|\(RPD\)|\(TPD\)|tokens per day|requests per day/i.test(msg) || wait > 20 * 60000;
    if (daily) { s.exhaustedUntil = wait ? now + Math.min(wait, DAY_MS) : nextUtcMidnight(now); s.lastError = 'daily limit reached'; }
    else { s.coolUntil = now + Math.min(Math.max(wait, 2000), 120000); s.lastError = 'rate limited, cooling'; }
    return daily;
  }

  async function chat(system, messages, { maxTokens = 1200, timeout = 25000, task, priority = 'student', temperature = 0.3, onText } = {}) {
    const now0 = clock();
    rollTotals(now0);
    if (!slots.length || env.SCHOLI_GROQ_DISABLE === '1') throw fail(503, 'Groq is not configured.');
    const kind = task || (maxTokens <= 700 ? 'light' : 'main');
    const cap = kind === 'light' ? 700 : 3900; // keep free allowances for more students
    const max = Math.max(64, Math.min(maxTokens, cap));
    const msgs = messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content ?? '') }));
    const need = estTokens(system, msgs, max);
    const ck = cacheSec ? kind + '|' + max + '|' + String(system).length + '|' + String(system).slice(0, 80) + '|' + msgs.map((m) => m.content).join('\u0001') : '';
    if (ck && cache.has(ck) && cache.get(ck).until > now0) { totals.cached++; return cache.get(ck).text; }
    if (dailyCap && totals.ok >= dailyCap) { totals.exhausted++; throw fail(429, 'The daily Groq request cap set by the librarian has been reached.', { retryAfterMs: nextUtcMidnight(now0) - now0, code: 'GROQ_DAILY_CAP' }); }
    await syncShared(now0);
    const deadline = now0 + timeout;
    let attempts = 0, lastStatus = 0;
    const tried = new Set();
    while (attempts < 5) {
      const now = clock();
      if (now >= deadline - 300) break;
      const next = candidates({ task: kind, priority, need }, now).find((s) => !tried.has(s.id));
      if (!next) break;
      tried.add(next.id); attempts++; totals.requests++;
      if (attempts > 1) totals.fallbacks++;
      const body = { model: next.model.id, messages: [{ role: 'system', content: String(system || '') }, ...msgs], max_tokens: max, temperature, stream: !!onText };
      if (/gpt-oss/.test(next.model.id)) body.reasoning_effort = 'low';
      if (/qwen3/.test(next.model.id)) body.reasoning_format = 'hidden';
      next.minute.push({ t: now, tok: need });
      try {
        let res = await fetchImpl(BASE + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + next.key }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1000, Math.min(deadline - now, 20000))) });
        if (res.status === 400 && (body.reasoning_effort || body.reasoning_format)) { // parameter not accepted by this model: retry once without the extras
          const t = await res.text().catch(() => '');
          if (/reasoning|unsupported|unknown|invalid/i.test(t)) { delete body.reasoning_effort; delete body.reasoning_format; res = await fetchImpl(BASE + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + next.key }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1000, Math.min(deadline - clock(), 20000))) }); }
        }
        lastStatus = res.status;
        if (res.ok) {
          const streaming=onText&&res.headers?.get?.('content-type')?.includes('text/event-stream');
          const j = streaming ? {choices:[{message:{content:await readCompletion(res,onText)}}]} : await res.json();
          const c = j.choices?.[0]?.message?.content;
          const text = strip(Array.isArray(c) ? c.map((p) => p.text || '').join('') : c);
          if (!text) { next.fails++; next.coolUntil = clock() + 10000; next.lastError = 'empty response'; continue; }
          const used = Number(j.usage?.total_tokens) || need;
          const t = clock();
          next.req++; next.tok += used; next.fails = 0; next.lastOkAt = t; next.lastError = '';
          const rr2 = res.headers?.get?.('x-ratelimit-remaining-requests'); if (rr2 != null && rr2 !== '' && Number.isFinite(Number(rr2))) { next.remReq = Number(rr2); if (next.remReq <= 0) next.exhaustedUntil = t + Math.max(parseDuration(res.headers.get('x-ratelimit-reset-requests')), 60000); }
          totals.ok++; totals.tokens += used; shareUse(next, used);
          if (ck) { cache.set(ck, { text, until: t + cacheSec * 1000 }); if (cache.size > 200) cache.delete(cache.keys().next().value); }
          return text;
        }
        const errText = await res.text().catch(() => '');
        const t = clock();
        if (res.status === 429) { onRateLimit(next, res, errText, t); continue; }
        if (res.status === 401 || res.status === 403) { keyState[next.ki].disabledUntil = t + 3600000; keyState[next.ki].why = 'key rejected (' + res.status + ')'; next.lastError = 'key rejected'; continue; }
        if (res.status === 404 || (res.status === 400 && /model|decommission|not found|does not exist/i.test(errText))) { modelState.get(next.model.id).disabledUntil = t + 6 * 3600000; modelState.get(next.model.id).why = 'model unavailable (' + res.status + ')'; next.lastError = 'model unavailable'; continue; }
        if (res.status === 413) { next.coolUntil = t + 60000; next.lastError = 'request too large for this model'; continue; }
        next.fails++; next.coolUntil = t + Math.min(120000, 15000 * 2 ** Math.min(next.fails, 3)); next.lastError = 'error ' + res.status;
      } catch (e) {
        onText?.('');
        const t = clock(); lastStatus = 0;
        next.fails++; next.coolUntil = t + Math.min(120000, 10000 * 2 ** Math.min(next.fails, 3)); next.lastError = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'network error';
      }
    }
    totals.exhausted++;
    const now = clock();
    const waits = slots.map((s) => Math.max(s.coolUntil, s.exhaustedUntil, keyState[s.ki].disabledUntil, modelState.get(s.model.id).disabledUntil) - now).filter((x) => x > 0);
    const retryAfterMs = waits.length ? Math.min(...waits) : 30000;
    throw fail(lastStatus === 401 || lastStatus === 403 ? 401 : 429, 'The free Groq allowances are used up or busy right now.', { retryAfterMs: Math.min(retryAfterMs, DAY_MS), code: 'GROQ_POOL_EXHAUSTED' });
  }

  /** Sanitized state for the librarian: counts and health only, never key material. */
  function status() {
    const now = clock(); slots.forEach((s) => roll(s, now)); rollTotals(now);
    return {
      configured: slots.length > 0, keys: keys.length, models: models.length, day: ymd(now), budgetFactor: factor, reserve, dailyRequestCap: dailyCap || null, sharedCounters: !!redisBase,
      totals: { ...totals },
      keyHealth: keyState.map((k, i) => ({ key: labels[i] || 'key ' + (i + 1), disabled: k.disabledUntil > now, why: k.disabledUntil > now ? k.why : '', disabledForMs: Math.max(0, k.disabledUntil - now) })),
      slots: slots.map((s) => ({
        id: s.id, key: labels[s.ki] || 'key ' + (s.ki + 1), model: s.model.id, tier: s.model.tier,
        requestsToday: s.req, tokensToday: s.tok, requestBudget: Math.floor(s.model.rpd * factor), tokenBudget: Math.floor(s.model.tpd * factor),
        remainingPercent: Math.round(remainingFraction(s) * 100), providerRemainingRequests: s.remReq,
        state: keyState[s.ki].disabledUntil > now ? 'key problem' : modelState.get(s.model.id).disabledUntil > now ? 'model unavailable' : s.exhaustedUntil > now ? 'exhausted' : s.coolUntil > now ? 'cooling' : remainingFraction(s) <= reserve ? 'reserve only' : 'ready',
        retryInMs: Math.max(0, Math.max(s.coolUntil, s.exhaustedUntil) - now), lastError: s.lastError, lastOkAt: s.lastOkAt ? new Date(s.lastOkAt).toISOString() : null,
      })),
    };
  }
  return { chat, status, configured: () => slots.length > 0, _slots: slots };
}

/* Shared instance, rebuilt only when the configuration changes. */
let shared = null, sig = '';
function pool(env = process.env) {
  const s = [readKeys(env).length, readKeys(env).map((k) => k.slice(-4)).join(''), env.GROQ_MODELS || '', env.GROQ_BUDGET_FACTOR || '', env.GROQ_RESERVE || '', env.SCHOLI_GROQ_DISABLE || ''].join('|');
  if (!shared || s !== sig) { shared = createGroqPool({ env }); sig = s; }
  return shared;
}
export const groqChat = (system, messages, opts) => pool().chat(system, messages, opts);
export const groqStatus = () => pool().status();
export const hasGroq = groqConfigured;
