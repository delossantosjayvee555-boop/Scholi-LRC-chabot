import { createHash, timingSafeEqual } from 'node:crypto';
export function send(res, status, data) { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.setHeader('x-content-type-options', 'nosniff'); res.end(JSON.stringify(data)); }
export const clientIp = (req) => String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
const sha = (s) => createHash('sha256').update(String(s)).digest();
export const pinMatches = (given, pin) => !!pin && timingSafeEqual(sha(given || ''), sha(pin));
export function limiter(name, perMin) {
  const buckets = new Map();
  return (req, max = perMin) => { const ip = clientIp(req), now = Date.now(); const recent = (buckets.get(ip) || []).filter((t) => now - t < 60000); if (recent.length >= max) return true; recent.push(now); buckets.set(ip, recent); if (buckets.size > 2000) for (const [k, v] of buckets) if (!v.length || now - v.at(-1) > 120000) buckets.delete(k); return false; };
}
export async function readJson(req, max = 20000) {
  if (req.body && typeof req.body === 'object') { if (JSON.stringify(req.body).length > max) throw Object.assign(new Error('Too large'), { status: 413 }); return req.body; }
  let raw = typeof req.body === 'string' ? req.body : '';
  if (!raw) for await (const c of req) { raw += c.toString(); if (raw.length > max) throw Object.assign(new Error('Too large'), { status: 413 }); }
  try { return JSON.parse(raw || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
