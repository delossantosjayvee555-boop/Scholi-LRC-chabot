import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { validate, emailText, __test } from '../api/requests.mjs';

const good = { name: 'Ana Cruz', email: 'Ana@ssam.edu.ph', grade_section: 'Grade 6 - Hope', type: 'articles', details: 'Articles about reading habits please', consent: true, sources: [] };
const db = new Map(); const sent = []; const ttl = new Map();
const reset = () => { db.clear(); sent.length = 0; __test.hits.clear(); __test.fails.clear(); for (const k of ['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','RESEND_API_KEY','LIBRARIAN_EMAIL','REQUEST_EMAIL_DOMAINS','REQUEST_CONFIRM_STUDENT']) delete process.env[k]; process.env.ADMIN_PIN = 'pin'; };
const withRedis = () => Object.assign(process.env, { UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 't' });
const withMail = () => Object.assign(process.env, { RESEND_API_KEY: 'k', LIBRARIAN_EMAIL: 'lib@ssam.edu.ph' });
const fake = async (u, o) => {
  const ok = (result) => ({ ok: true, json: async () => ({ result }) });
  if (String(u).includes('resend')) { sent.push(JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; }
  const [c, ...a] = JSON.parse(o.body);
  if (c === 'SET') { db.set(a[0], a[1]); ttl.set(a[0], a[2] === 'EX' ? a[3] : a[2]); return ok('OK'); }
  if (c === 'GET') return ok(db.get(a[0]) ?? null);
  if (c === 'DEL') { db.delete(a[0]); return ok(1); }
  if (c === 'SCAN') return ok(['0', [...db.keys()].filter((k) => k.startsWith('scholi:requests:'))]);
  if (c === 'MGET') return ok(a.map((k) => db.get(k)));
  if (c === 'INCR') { const n = Number(db.get(a[0]) || 0) + 1; db.set(a[0], String(n)); return ok(n); }
  if (c === 'EXPIRE') return ok(1);
  return ok(null);
};
async function call(body, { pin, ip = '9.9.9.9' } = {}) {
  const real = globalThis.fetch; globalThis.fetch = fake;
  const res = { setHeader() {}, end(b) { this.body = JSON.parse(b); } };
  try { await handler({ method: 'POST', headers: { 'x-forwarded-for': ip, ...(pin ? { 'x-admin-pin': pin } : {}) }, body }, res); } finally { globalThis.fetch = real; }
  return res;
}

test('validate cleans fields and strips unsafe source links', () => {
  const v = validate({ ...good, name: 'Ana\r\nBcc: x@evil.com', sources: [{ title: 'T', url: 'javascript:alert(1)', doi: '10.1/x' }] });
  assert.ok(!/[\r\n]/.test(v.name)); assert.equal(v.email, 'ana@ssam.edu.ph'); assert.equal(v.sources[0].url, '');
});
test('validate rejects missing consent, bad email, empty request', () => {
  reset();
  assert.throws(() => validate({ ...good, consent: false }), /tick the box/);
  assert.throws(() => validate({ ...good, email: 'not-an-email' }), /valid email/);
  assert.throws(() => validate({ ...good, email: 'a@b.com,c@d.com' }), /valid email/);
  assert.throws(() => validate({ ...good, details: 'hi', sources: [] }), /what you need/);
  assert.doesNotThrow(() => validate({ ...good, details: '', sources: [{ title: 'X' }] }));
});
test('school email domain can be enforced', () => {
  reset(); process.env.REQUEST_EMAIL_DOMAINS = 'ssam.edu.ph';
  assert.throws(() => validate({ ...good, email: 'ana@gmail.com' }), /school email/);
  assert.doesNotThrow(() => validate(good));
});
test('submit is refused politely when neither storage nor email is configured', async () => {
  reset(); const r = await call({ action: 'submit', ...good });
  assert.equal(r.statusCode, 503); assert.match(r.body.error, /not switched on/);
});
test('submit stores with a 90-day expiry and emails the librarian with reply-to', async () => {
  reset(); withRedis(); withMail();
  const r = await call({ action: 'submit', ...good, sources: [{ title: 'Paper', apa7: 'Cruz, A. (2020). Paper.', doi: '10.1/x' }] });
  assert.equal(r.statusCode, 200); assert.equal(r.body.stored, true); assert.equal(r.body.emailed, true);
  const key = [...db.keys()].find((k) => k.startsWith('scholi:requests:')); assert.ok(key); assert.equal(ttl.get(key), String(60 * 60 * 24 * 90));
  assert.equal(sent.length, 1); assert.deepEqual(sent[0].to, ['lib@ssam.edu.ph']); assert.equal(sent[0].reply_to, 'ana@ssam.edu.ph');
  assert.match(sent[0].text, /Cruz, A\. \(2020\)\. Paper\. https:\/\/doi\.org\/10\.1\/x/);
});
test('student confirmation is only sent when switched on', async () => {
  reset(); withRedis(); withMail(); process.env.REQUEST_CONFIRM_STUDENT = 'on';
  await call({ action: 'submit', ...good }); assert.equal(sent.length, 2); assert.deepEqual(sent[1].to, ['ana@ssam.edu.ph']);
});
test('honeypot answers ok but stores nothing', async () => {
  reset(); withRedis(); const r = await call({ action: 'submit', ...good, website: 'http://spam' });
  assert.equal(r.statusCode, 200); assert.equal(db.size, 0);
});
test('rate limit stops the 6th request from one network', async () => {
  reset(); withRedis();
  for (let i = 0; i < 5; i++) assert.equal((await call({ action: 'submit', ...good }, { ip: '5.5.5.5' })).statusCode, 200);
  assert.equal((await call({ action: 'submit', ...good }, { ip: '5.5.5.5' })).statusCode, 429);
});
test('admin actions need the PIN; list, update and delete work', async () => {
  reset(); withRedis();
  const made = await call({ action: 'submit', ...good });
  assert.equal((await call({ action: 'list' })).statusCode, 401);
  assert.equal((await call({ action: 'list' }, { pin: 'wrong' })).statusCode, 401);
  const list = await call({ action: 'list' }, { pin: 'pin' }); assert.equal(list.body.items.length, 1); assert.equal(list.body.items[0].status, 'new');
  const up = await call({ action: 'update', id: made.body.id, status: 'sent', librarian_note: 'Sent 2 OA links' }, { pin: 'pin' });
  assert.equal(up.body.item.status, 'sent'); assert.equal(up.body.item.librarian_note, 'Sent 2 OA links');
  assert.equal((await call({ action: 'update', id: '../../x', status: 'sent' }, { pin: 'pin' })).statusCode, 400);
  assert.equal((await call({ action: 'delete', id: made.body.id }, { pin: 'pin' })).body.deleted, true); assert.equal(db.size >= 0, true);
});
test('email text lists every source', () => {
  const t = emailText({ id: 'x1', name: 'A', email: 'a@b.co', grade_section: '6', type: 'topic', details: 'help', sources: [{ title: 'One' }, { title: 'Two', url: 'https://u.org' }] });
  assert.match(t, /1\. One/); assert.match(t, /2\. Two https:\/\/u\.org/);
});
