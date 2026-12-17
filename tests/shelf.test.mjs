import test from 'node:test';
import assert from 'node:assert/strict';
import { createShelfApi } from '../lib/shelf.mjs';
const db = new Map();
const api = createShelfApi({ enabled: () => true, gate: async () => ({ ok: true, release() {} }),
  command: async ([op, , k]) => { if (op === 'HINCRBY') db.set(k, (db.get(k) || 0) + 1); return [...db].flat(); } });
const post = key => api(new Request('https://x.test/api/shelf', { method: 'POST', body: JSON.stringify({ key }) }));
test('counts listed titles only', async () => {
  assert.equal((await post('publisher-directory:solo-leveling')).status, 200);
  assert.equal((await post('publisher-directory:solo-leveling')).status, 200);
  assert.equal((await post('made-up')).status, 400);
  const got = await (await api(new Request('https://x.test/api/shelf'))).json();
  assert.deepEqual(got.counts, { 'publisher-directory:solo-leveling': 2 });
});
test('reports when storage is missing', async () => {
  const off = createShelfApi({ enabled: () => false });
  assert.equal((await off(new Request('https://x.test/api/shelf'))).status, 503);
});
