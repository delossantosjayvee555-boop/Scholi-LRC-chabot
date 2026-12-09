import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminGate, pinEquals, trustedClientIp } from '../lib/security/admin-gate.mjs';

const PIN = 'correct-horse-battery-staple';
const ENV = { UPSTASH_REDIS_REST_URL: 'https://redis.example.test', UPSTASH_REDIS_REST_TOKEN: 'tok' };

/** Minimal Upstash REST fake: GET and the gate's own EVAL (two INCRs). Records every command. */
function fakeRedis() {
  const kv = new Map(), log = [];
  const f = async (_url, init) => {
    const cmd = JSON.parse(init.body); log.push(cmd);
    if (cmd[0] === 'GET') return Response.json({ result: kv.has(cmd[1]) ? String(kv.get(cmd[1])) : null });
    if (cmd[0] === 'EVAL') { for (const k of [cmd[3], cmd[4]]) kv.set(k, (kv.get(k) || 0) + 1); return Response.json({ result: kv.get(cmd[3]) }); }
    return Response.json({ error: 'unsupported' }, { status: 400 });
  };
  return { f, kv, log };
}
const req = (pin, headers = {}) => ({ headers: { 'x-admin-pin': pin, ...headers } });

test('correct PIN passes; wrong PIN is 401; missing server PIN is 503', async () => {
  const gate = createAdminGate({ env: {} });
  assert.equal((await gate(req(PIN, { 'x-forwarded-for': '1.1.1.1' }), PIN)).ok, true);
  const bad = await gate(req('nope', { 'x-forwarded-for': '1.1.1.1' }), PIN);
  assert.deepEqual([bad.ok, bad.status], [false, 401]);
  assert.equal((await gate(req(PIN), '')).status, 503);
});

test('pinEquals is exact and never throws on odd input', () => {
  assert.equal(pinEquals(PIN, PIN), true);
  assert.equal(pinEquals(PIN + ' ', PIN), false);
  assert.equal(pinEquals(undefined, PIN), false);
  assert.equal(pinEquals(PIN, ''), false);
  assert.equal(pinEquals({ toString() { return PIN; } }, PIN), true); // coerced like the old code; documented, not relied upon
});

test('local fallback locks after 5 wrong PINs, and then even the right PIN is refused', async () => {
  const gate = createAdminGate({ env: {}, local: new Map(), maxFails: 5 });
  const h = { 'x-forwarded-for': '2.2.2.2' };
  for (let i = 0; i < 5; i++) assert.equal((await gate(req('x' + i, h), PIN)).status, 401);
  assert.equal((await gate(req('x', h), PIN)).status, 429);
  assert.equal((await gate(req(PIN, h), PIN)).status, 429, 'lock must not be bypassed by the right PIN');
});

test('LOCK IS SHARED ACROSS INSTANCES: failures on instance A lock instance B', async () => {
  const r = fakeRedis();
  const A = createAdminGate({ env: ENV, fetchFn: r.f, local: new Map() });
  const B = createAdminGate({ env: ENV, fetchFn: r.f, local: new Map() }); // fresh Map = a cold serverless instance
  const h = { 'x-vercel-forwarded-for': '3.3.3.3' };
  for (let i = 0; i < 5; i++) assert.equal((await A(req('x' + i, h), PIN)).status, 401);
  const onB = await B(req(PIN, h), PIN);
  assert.deepEqual([onB.ok, onB.status], [false, 429]);
});

test('a spoofed x-forwarded-for cannot dodge the lock when the platform header is present', async () => {
  const r = fakeRedis();
  const gate = createAdminGate({ env: ENV, fetchFn: r.f, local: new Map() });
  for (let i = 0; i < 5; i++) await gate(req('x' + i, { 'x-vercel-forwarded-for': '4.4.4.4', 'x-forwarded-for': `9.9.9.${i}` }), PIN);
  const after = await gate(req(PIN, { 'x-vercel-forwarded-for': '4.4.4.4', 'x-forwarded-for': '8.8.8.8' }), PIN);
  assert.equal(after.status, 429);
  assert.equal(trustedClientIp({ 'x-vercel-forwarded-for': '4.4.4.4', 'x-forwarded-for': '1.2.3.4' }), '4.4.4.4');
});

test('distributed guessing from many addresses trips the global cap', async () => {
  const r = fakeRedis();
  const gate = createAdminGate({ env: ENV, fetchFn: r.f, local: new Map(), maxFails: 5, globalMax: 10 });
  for (let i = 0; i < 10; i++) await gate(req('x', { 'x-vercel-forwarded-for': `10.0.0.${i}` }), PIN);
  assert.equal((await gate(req(PIN, { 'x-vercel-forwarded-for': '10.0.1.1' }), PIN)).status, 429);
});

test('Redis outage does not fail open: local counting still locks', async () => {
  const down = async () => { throw new Error('network'); };
  const gate = createAdminGate({ env: ENV, fetchFn: down, local: new Map(), maxFails: 3 });
  const h = { 'x-vercel-forwarded-for': '5.5.5.5' };
  for (let i = 0; i < 3; i++) assert.equal((await gate(req('x', h), PIN)).status, 401);
  assert.equal((await gate(req(PIN, h), PIN)).status, 429);
});

test('Redis returning garbage is treated as unavailable, not as "zero failures"', async () => {
  const junk = async () => new Response('<html>oops</html>', { status: 200 });
  const gate = createAdminGate({ env: ENV, fetchFn: junk, local: new Map(), maxFails: 2 });
  const h = { 'x-vercel-forwarded-for': '6.6.6.6' };
  await gate(req('x', h), PIN); await gate(req('x', h), PIN);
  assert.equal((await gate(req(PIN, h), PIN)).status, 429);
});

test('neither the PIN nor the raw IP is ever sent to Redis', async () => {
  const r = fakeRedis();
  const gate = createAdminGate({ env: ENV, fetchFn: r.f, local: new Map() });
  await gate(req('guess-123', { 'x-vercel-forwarded-for': '203.0.113.77' }), PIN);
  const wire = JSON.stringify(r.log);
  assert.ok(!wire.includes('guess-123') && !wire.includes(PIN) && !wire.includes('203.0.113.77'));
  assert.ok(r.log.length >= 2);
});

test('plain-HTTP or credentialed Redis URLs are ignored (no token over cleartext)', async () => {
  let called = 0; const f = async () => { called++; return Response.json({ result: null }); };
  for (const url of ['http://redis.example.test', 'https://user:pw@redis.example.test']) {
    const gate = createAdminGate({ env: { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: 't' }, fetchFn: f, local: new Map() });
    await gate(req('x', {}), PIN);
  }
  assert.equal(called, 0);
});
