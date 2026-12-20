import {protectNodeRoute} from '../lib/feature-routes.mjs';
/** Backup and restore of the shared ScholiNexus database (Upstash Redis). Librarian PIN required. */
import { createAdminGate } from '../lib/security/admin-gate.mjs';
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
const gate = createAdminGate({ local: fails, maxFails: 5, scope: 'backup' });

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

async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' });
  const auth = await gate(req, process.env.ADMIN_PIN || '');
  if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
  if (!url() || !token()) return send(res, 503, { ok: false, error: 'The shared database is not connected. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel, then redeploy.' });
  try {
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body);
    return send(res, 200, { ok: true, ...(await main(body || {})) });
  } catch (e) { return send(res, 400, { ok: false, error: String(e.message).slice(0, 300) }); }
}


export default function protectedHandler(req,res){return protectNodeRoute('/api/backup',handler,req,res);}
