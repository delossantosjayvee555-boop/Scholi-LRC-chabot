/** Backup and restore of the shared ScholiNexus database (Upstash Redis). Librarian PIN required. */
import { createHash, timingSafeEqual } from 'node:crypto';
export const config = { maxDuration: 60 };

const STORES = ['settings', 'repository', 'audit', 'synclogs', 'logs', 'suggestions', 'feedback'];
const KEY = new RegExp(`^scholi:(${STORES.join('|')}):[^\\s]{1,200}$`);
const fails = new Map();
const env = (a, b) => process.env[a] || process.env[b] || '';
const url = () => env('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL');
const token = () => env('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN');

async function redis(cmd) {
  const r = await fetch(url(), { method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Database error: ${String(j.error || r.status).slice(0, 150)}`);
  return j.result;
}
function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(data));
}
const hash = (s) => createHash('sha256').update(String(s)).digest();

async function main(body) {
  if (body.action === 'status') return { connected: (await redis(['PING'])) === 'PONG' };
  if (body.action === 'export') {
    const [next, found] = await redis(['SCAN', /^\d{1,30}$/.test(body.cursor) ? body.cursor : '0', 'MATCH', 'scholi:*', 'COUNT', '100']);
    const keys = found.filter((k) => KEY.test(k));
    const values = keys.length ? await redis(['MGET', ...keys]) : [];
    return { cursor: String(next), items: keys.map((k, i) => ({ k, v: values[i] })).filter((x) => x.v !== null) };
  }
  if (body.action === 'import') {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length || items.length > 200) throw new Error('Send between 1 and 200 records at a time.');
    if (!items.every((x) => x && typeof x.k === 'string' && KEY.test(x.k) && typeof x.v === 'string')) throw new Error('This is not a valid ScholiNexus backup file.');
    await redis(['MSET', ...items.flatMap((x) => [x.k, x.v])]);
    return { restored: items.length };
  }
  throw new Error('Unknown action.');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' });
  const pin = process.env.ADMIN_PIN || '';
  if (!pin) return send(res, 503, { ok: false, error: 'ADMIN_PIN is not set in Vercel.' });
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const recent = (fails.get(ip) || []).filter((t) => Date.now() - t < 600000);
  if (recent.length >= 5) return send(res, 429, { ok: false, error: 'Too many wrong PINs. Try again in 10 minutes.' });
  if (!timingSafeEqual(hash(req.headers['x-admin-pin'] || ''), hash(pin))) {
    recent.push(Date.now()); fails.set(ip, recent);
    return send(res, 401, { ok: false, error: 'Wrong PIN.' });
  }
  if (!url() || !token()) return send(res, 503, { ok: false, error: 'The shared database is not connected. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel, then redeploy.' });
  try {
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body);
    return send(res, 200, { ok: true, ...(await main(body || {})) });
  } catch (e) { return send(res, 400, { ok: false, error: String(e.message).slice(0, 300) }); }
}
