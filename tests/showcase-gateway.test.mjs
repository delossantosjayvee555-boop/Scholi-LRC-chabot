import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../api/gateway.mjs';

for (const [route, field] of [['top/board', 'grades'], ['top/film', 'readers'], ['videolib/browse', 'items']]) {
  test('gateway serves ' + route, async (t) => {
    for (const key of ['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL']) {
      const original = process.env[key];
      if (original !== undefined) t.after(() => { process.env[key] = original; });
      delete process.env[key];
    }
    const response = await GET(new Request('https://example.test/api/gateway?__p=' + route));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data[field]));
    assert.ok(!data.unavailable);
    if (route.startsWith('top/')) {
      assert.ok(Array.isArray(data.books));
      assert.equal(data.term, 1, 'expected a loaded board, not the storage error fallback');
    }
  });
}
