import test from 'node:test';
import assert from 'node:assert/strict';
import { GET, POST, restore } from '../api/gateway.mjs';
test('rewritten catalog search reaches the catalog', async () => {
  const r = await GET(new Request('https://x.test/api/gateway?q=science&lib=GS&__p=catalog/search'));
  assert.equal(r.status, 200); assert.ok((await r.json()).total > 0);
});
test('original addresses pass through unchanged', () => assert.equal(new URL(restore(new Request('https://x.test/api/catalog/search?q=a')).url).pathname, '/api/catalog/search'));
test('POST bodies survive the rewrite', async () => {
  const q = restore(new Request('https://x.test/api/gateway?__p=live/send', { method: 'POST', body: '{"a":1}' }));
  assert.equal(await q.text(), '{"a":1}');
  assert.equal(typeof POST, 'function');
});
