import test from 'node:test';
import assert from 'node:assert/strict';
import {supabaseHealth} from '../lib/supabase-health.mjs';

const req = new Request('https://school.example/api/supabase/health');
test('Supabase probe does not make requests before configuration', async () => {
 const response = await supabaseHealth(req, {env: {}, fetchFn: () => assert.fail()});
 assert.deepEqual(await response.json(), {connected: false, status: 'unconfigured'});
});
test('Supabase probe checks metadata table without exposing keys or rows', async () => {
 const env = {SUPABASE_URL: 'https://db.example.com', SUPABASE_SERVICE_ROLE_KEY: 'test-secret'};
 const response = await supabaseHealth(req, {env, fetchFn: async (url, options) => {
  assert.equal(url.pathname, '/rest/v1/library_resources');
  assert.equal(url.searchParams.get('limit'), '0');
  assert.equal(options.headers.apikey, 'test-secret');
  return Response.json([]);
 }});
 assert.deepEqual(await response.json(), {connected: true, status: 'ready'});
 const failed = await supabaseHealth(req, {env, fetchFn: async () => new Response('private detail', {status: 401})});
 assert.deepEqual(await failed.json(), {connected: false, status: 'unavailable'});
});
