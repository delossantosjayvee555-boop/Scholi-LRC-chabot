import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/backup.mjs';
const db = new Map([['scholi:settings:current', '{"a":1}'], ['scholi:counters:x', '1'], ['scholi:logs:1', '{}']]);
Object.assign(process.env, { ADMIN_PIN: 'test-pin', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 't' });
const fake = async (u, o) => { const [c, ...a] = JSON.parse(o.body); let result; if (c === 'SCAN') result = ['0', [...db.keys()]]; if (c === 'MGET') result = a.map((k) => db.get(k)); if (c === 'MSET') { for (let i = 0; i < a.length; i += 2) db.set(a[i], a[i + 1]); result = 'OK'; } return new Response(JSON.stringify({ result })); };
async function call(body, pin = 'test-pin', ip = '1') {
  const real = globalThis.fetch; globalThis.fetch = fake;
  const res = { setHeader() {}, end(b) { this.body = JSON.parse(b); } };
  try { await handler({ method: 'POST', headers: { 'x-admin-pin': pin, 'x-forwarded-for': ip }, body }, res); } finally { globalThis.fetch = real; }
  return res;
}
test('export needs the PIN', async () => assert.equal((await call({ action: 'export' }, 'bad', '2')).statusCode, 401));
test('export then restore round-trips and skips counters', async () => {
  const x = await call({ action: 'export', cursor: '0' });
  assert.deepEqual(x.body.items.map((i) => i.k), ['scholi:settings:current', 'scholi:logs:1']);
  db.delete('scholi:settings:current');
  assert.equal((await call({ action: 'import', items: x.body.items })).body.restored, 2);
  assert.equal(db.get('scholi:settings:current'), '{"a":1}');
});
test('restore rejects foreign keys', async () => assert.equal((await call({ action: 'import', items: [{ k: 'scholi:counters:x', v: '0' }] })).statusCode, 400));
