/**
 * ScholiNexus article requests: learners ask the librarian to email them academic articles, journals
 * or other research material. The librarian fulfils each request by hand (open-access links, or items
 * the library may lawfully share), so nothing is sent to a learner automatically.
 *
 * POST /api/requests  { action: 'submit', ... }                 public, rate limited
 * POST /api/requests  { action: 'list' | 'update' | 'delete' }  librarian PIN required (x-admin-pin)
 *
 * Storage: Upstash Redis (scholi:requests:<id>, auto-deleted after 90 days).
 * Optional email alert to the librarian through Resend (RESEND_API_KEY + LIBRARIAN_EMAIL).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
export const config = { maxDuration: 30 };

const TTL = 60 * 60 * 24 * 90;
const TYPES = { articles: 'Journal or research articles', topic: 'Help finding research on a topic', fulltext: 'Full text of sources I saved', other: 'Other academic request' };
const STATUSES = ['new', 'in-progress', 'sent', 'declined'];
const ID = /^[a-z0-9-]{6,40}$/;
const MAX_SOURCES = 20;
const hits = new Map();
const fails = new Map();
const env = (a, b) => process.env[a] || (b && process.env[b]) || '';
const redisUrl = () => env('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL');
const redisToken = () => env('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN');
const hasRedis = () => !!(redisUrl() && redisToken());
const hasEmail = () => !!(env('RESEND_API_KEY') && env('LIBRARIAN_EMAIL'));

const oneLine = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const multiLine = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, n);
const EMAIL = /^[^\s@<>"',;]{1,64}@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

async function redis(cmd) {
  const r = await fetch(redisUrl(), { method: 'POST', headers: { authorization: `Bearer ${redisToken()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Database error.');
  return j.result;
}
function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(data));
}
const sha = (s) => createHash('sha256').update(String(s)).digest();

/** Check and clean a submission. Throws an Error with a learner-friendly message. */
export function validate(body) {
  const b = body || {};
  const name = oneLine(b.name, 80);
  const email = oneLine(b.email, 120).toLowerCase();
  const grade = oneLine(b.grade_section, 60);
  const type = Object.hasOwn(TYPES, b.type) ? b.type : 'articles';
  const details = multiLine(b.details, 1500);
  if (name.length < 2) throw new Error('Please enter your name.');
  if (!EMAIL.test(email)) throw new Error('Please enter a valid email address.');
  const allowed = env('REQUEST_EMAIL_DOMAINS').split(',').map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
  if (allowed.length && !allowed.some((d) => email.endsWith('@' + d) || email.endsWith('.' + d))) throw new Error(`Please use your school email (${allowed.map((d) => '@' + d).join(' or ')}).`);
  if (grade.length < 2) throw new Error('Please enter your grade and section.');
  if (b.consent !== true) throw new Error('Please tick the box to allow the library to email you.');
  const sources = (Array.isArray(b.sources) ? b.sources : []).slice(0, MAX_SOURCES).map((s) => ({
    title: oneLine(s && s.title, 300) || 'Untitled record',
    apa7: oneLine(s && s.apa7, 800),
    doi: oneLine(s && s.doi, 200),
    url: /^https?:\/\//i.test(oneLine(s && s.url, 500)) ? oneLine(s.url, 500) : ''
  }));
  if (details.length < 10 && !sources.length) throw new Error('Tell us what you need (at least a short sentence) or include sources from your basket.');
  return { name, email, grade_section: grade, type, details, sources };
}

export function emailText(r) {
  const lines = [
    `New article request (${r.id})`, '',
    `From: ${r.name} <${r.email}>`, `Grade and section: ${r.grade_section}`, `Type: ${TYPES[r.type]}`, '',
    'What they need:', r.details || '(no details, see sources)', ''
  ];
  if (r.sources.length) { lines.push(`Sources from their basket (${r.sources.length}):`); r.sources.forEach((s, i) => lines.push(`${i + 1}. ${s.apa7 || s.title}${s.doi ? ' https://doi.org/' + s.doi : s.url ? ' ' + s.url : ''}`)); lines.push(''); }
  lines.push('Reply to this email to answer the learner directly. Share open-access links or items your licences allow.');
  return lines.join('\n');
}

async function mail(payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: `Bearer ${env('RESEND_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env('REQUEST_FROM_EMAIL') || 'ScholiNexus Library <onboarding@resend.dev>', ...payload }), signal: AbortSignal.timeout(15000)
  });
  if (!r.ok) throw new Error('Email service error.');
}

async function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  if (recent.length >= 5) return true;
  recent.push(now); hits.set(ip, recent);
  if (hasRedis()) {
    try {
      const key = `scholi:rl:requests:${createHash('sha256').update(ip).digest('hex').slice(0, 24)}`;
      const n = await redis(['INCR', key]);
      if (n === 1) await redis(['EXPIRE', key, '3600']);
      if (n > 5) return true;
    } catch { /* in-memory limit still applies */ }
  }
  return false;
}

async function submit(body, ip) {
  if (body.website) return { id: 'ok' }; // honeypot: bots fill hidden fields
  if (!hasRedis() && !hasEmail()) throw Object.assign(new Error('Article requests are not switched on yet. Please ask the librarian in person.'), { status: 503 });
  const clean = validate(body);
  if (await limited(ip)) throw Object.assign(new Error('Too many requests from this network. Please try again in an hour or ask the librarian.'), { status: 429 });
  const rec = { id: `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`, created: new Date().toISOString(), status: 'new', librarian_note: '', ...clean };
  let stored = false, emailed = false;
  if (hasRedis()) { await redis(['SET', `scholi:requests:${rec.id}`, JSON.stringify(rec), 'EX', String(TTL)]); stored = true; }
  if (hasEmail()) {
    try {
      await mail({ to: [env('LIBRARIAN_EMAIL')], reply_to: rec.email, subject: `ScholiNexus request: ${oneLine(rec.name, 40)} (${oneLine(rec.grade_section, 20)})`, text: emailText(rec) });
      emailed = true;
      if (env('REQUEST_CONFIRM_STUDENT') === 'on') await mail({ to: [rec.email], subject: 'We received your ScholiNexus library request', text: `Hello ${rec.name},\n\nYour library request (${rec.id}) was received. The librarian will reply by email, usually within a few school days.\n\nSt. Scholastica's Academy of Marikina - Learning Resource Center` }).catch(() => {});
    } catch { /* the request is already stored */ }
  }
  if (!stored && !emailed) throw Object.assign(new Error('We could not send your request. Please try again or ask the librarian.'), { status: 502 });
  return { id: rec.id, stored, emailed };
}

async function admin(body) {
  if (!hasRedis()) throw new Error('The shared database is not connected. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel, then redeploy.');
  if (body.action === 'list') {
    let cursor = '0'; const keys = [];
    for (let i = 0; i < 20; i++) { const [next, found] = await redis(['SCAN', cursor, 'MATCH', 'scholi:requests:*', 'COUNT', '200']); keys.push(...found); cursor = String(next); if (cursor === '0') break; }
    const vals = keys.length ? await redis(['MGET', ...keys]) : [];
    const items = vals.map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter((x) => x && ID.test(x.id));
    items.sort((a, b) => String(b.created).localeCompare(String(a.created)));
    return { items };
  }
  const id = String(body.id || '');
  if (!ID.test(id)) throw new Error('Unknown request.');
  const key = `scholi:requests:${id}`;
  if (body.action === 'delete') { await redis(['DEL', key]); return { deleted: true }; }
  if (body.action === 'update') {
    const raw = await redis(['GET', key]);
    if (!raw) throw new Error('That request no longer exists (requests are deleted after 90 days).');
    const rec = JSON.parse(raw);
    if (STATUSES.includes(body.status)) rec.status = body.status;
    if (typeof body.librarian_note === 'string') rec.librarian_note = multiLine(body.librarian_note, 1000);
    await redis(['SET', key, JSON.stringify(rec), 'KEEPTTL']);
    return { item: rec };
  }
  throw new Error('Unknown action.');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  try {
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body);
    body = body && typeof body === 'object' ? body : {};
    if (JSON.stringify(body).length > 30000) return send(res, 413, { ok: false, error: 'That request is too large.' });
    if (body.action === 'submit') return send(res, 200, { ok: true, ...(await submit(body, ip)) });
    const pin = process.env.ADMIN_PIN || '';
    if (!pin) return send(res, 503, { ok: false, error: 'ADMIN_PIN is not set in Vercel.' });
    const recent = (fails.get(ip) || []).filter((t) => Date.now() - t < 600000);
    if (recent.length >= 5) return send(res, 429, { ok: false, error: 'Too many wrong PINs. Try again in 10 minutes.' });
    if (!timingSafeEqual(sha(req.headers['x-admin-pin'] || ''), sha(pin))) { recent.push(Date.now()); fails.set(ip, recent); return send(res, 401, { ok: false, error: 'Wrong PIN.' }); }
    return send(res, 200, { ok: true, ...(await admin(body)) });
  } catch (e) { return send(res, e.status || 400, { ok: false, error: String(e.message || 'Request failed').slice(0, 300) }); }
}

export const __test = { TYPES, STATUSES, hits, fails };
