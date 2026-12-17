/**
 * Shared gate for the librarian/admin PIN endpoints (backup, requests, visual-admin).
 *
 * Why this exists: each endpoint used to keep its own per-instance `Map` of wrong-PIN attempts.
 * On serverless, every cold or parallel instance starts with an empty Map, so the "5 tries then
 * 10-minute lock" could be multiplied by the number of instances. This gate keeps the failure
 * counters in Upstash Redis (shared by all instances) and uses the in-memory Map only as a
 * stricter-than-nothing fallback when Redis is not configured or not reachable.
 *
 * What it does NOT do: it does not replace the shared PIN with per-institution accounts. That is
 * the commercial-edition work (see docs/DECISION-TENANT-AUTH.md). It only hardens the current PIN.
 *
 * Secrets: the PIN and the client IP are never written to Redis. Keys carry a truncated SHA-256 of the IP.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

const sha = (s) => createHash('sha256').update(String(s));
const digest = (s) => sha(s).digest();

/** Constant-time comparison of a presented PIN against the configured one. */
export const pinEquals = (given, pin) => !!pin && timingSafeEqual(digest(given ?? ''), digest(pin));

/**
 * Best available client address. `x-vercel-forwarded-for` is set by the Vercel edge and cannot be
 * supplied by the caller; `x-forwarded-for` is only a fallback for other hosts and for tests, where
 * the first hop is caller-controlled and must not be treated as proof of identity.
 */
export function trustedClientIp(headers = {}, socket) {
  const pick = (k) => { const v = headers?.[k]; return Array.isArray(v) ? v[0] : v; };
  const raw = pick('x-vercel-forwarded-for') || pick('x-real-ip') || pick('x-forwarded-for') || socket?.remoteAddress || 'unknown';
  return String(raw).split(',')[0].trim().slice(0, 128) || 'unknown';
}

const COUNT_AND_EXPIRE =
  "local c=redis.call('INCR',KEYS[1]); if c==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; " +
  "local g=redis.call('INCR',KEYS[2]); if g==1 then redis.call('EXPIRE',KEYS[2],ARGV[1]) end; return c";

function redisConfig(env) {
  const base = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '';
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '';
  if (!base || !token) return null;
  try {
    const u = new URL(base);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    return { origin: u.origin, token };
  } catch { return null; }
}

/**
 * @param {object} o
 * @param {Map}    [o.local]      per-endpoint in-memory attempts (ip -> timestamps); kept for compatibility and as fallback
 * @param {number} [o.maxFails]   wrong PINs allowed per client per window
 * @param {number} [o.globalMax]  wrong PINs allowed across ALL clients per window (distributed guessing)
 * @param {number} [o.windowSec]  lock window, seconds
 */
export function createAdminGate({
  env = process.env, fetchFn = (...a) => globalThis.fetch(...a), clock = Date.now,
  local = new Map(), maxFails = 5, globalMax = 200, windowSec = 600, scope = 'admin',
} = {}) {
  let redisRetryAt = 0;
  const redis = async (cmd) => {
    const cfg = redisConfig(env);
    if (!cfg || clock() < redisRetryAt) return { unavailable: true };
    try {
      const r = await fetchFn(cfg.origin, {
        method: 'POST',
        headers: { authorization: `Bearer ${cfg.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(cmd), signal: AbortSignal.timeout(1500),
      });
      const j = await r.json();
      if (!r.ok || j.error || !('result' in j)) throw new Error('redis');
      return { result: j.result };
    } catch { redisRetryAt = clock() + 15000; return { unavailable: true }; }
  };

  /** @returns {Promise<{ok:true}|{ok:false,status:number,error:string}>} */
  return async function check(req, pin) {
    if (!pin) return { ok: false, status: 503, error: 'ADMIN_PIN is not set in Vercel.' };
    const ip = trustedClientIp(req.headers, req.socket);
    const id = sha(ip).digest('hex').slice(0, 24);
    const keyIp = `scholi:adminfail:${scope}:${id}`, keyAll = `scholi:adminfail:${scope}:all`;
    const now = clock();
    const locked = { ok: false, status: 429, error: 'Too many wrong PINs. Try again in 10 minutes.' };

    // 1. Shared counters first: these hold across instances.
    const a = await redis(['GET', keyIp]);
    if (!a.unavailable) {
      const b = await redis(['GET', keyAll]);
      const n = Number(a.result ?? 0), g = Number(b.result ?? 0);
      if (Number.isFinite(n) && Number.isFinite(g) && (n >= maxFails || g >= globalMax)) return locked;
    }

    // 2. Local counters: fallback when Redis is absent/unreachable, and a cheap extra guard otherwise.
    const recent = (local.get(ip) || []).filter((t) => now - t < windowSec * 1000);
    if (recent.length >= maxFails) return locked;

    if (pinEquals(req.headers?.['x-admin-pin'], pin)) return { ok: true };

    recent.push(now); local.set(ip, recent);
    await redis(['EVAL', COUNT_AND_EXPIRE, 2, keyIp, keyAll, windowSec]);
    return { ok: false, status: 401, error: 'Wrong PIN.' };
  };
}
