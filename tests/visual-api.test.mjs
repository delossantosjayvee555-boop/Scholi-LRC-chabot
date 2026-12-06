import test from 'node:test';
import assert from 'node:assert/strict';
import visuals from '../lib/pilot/visuals.mjs';
import admin from '../lib/pilot/visual-admin.mjs';
import images from '../api/images.mjs';
import { saveSettings, DEFAULTS } from '../lib/images/store.mjs';
const mk = () => ({ headers: {}, statusCode: 0, body: null, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } });
const call = async (h, body, headers = {}, ip = String(Math.random())) => { const res = mk(); await h({ method: 'POST', headers: { 'x-forwarded-for': ip, ...headers }, body }, res); return res; };

test('visuals route validates input and never errors the chat', async () => {
  assert.equal((await call(visuals, { text: '' })).statusCode, 400);
  const r = await call(visuals, { text: 'What are your library hours?' });
  assert.equal(r.statusCode, 200); assert.equal(r.body.needed, false);
  const g = mk(); await visuals({ method: 'GET', headers: {} }, g); assert.equal(g.statusCode, 405);
});
test('admin: PIN enforced on the server; wrong PIN rejected; settings validated', async () => {
  process.env.ADMIN_PIN = '4821';
  assert.equal((await call(admin, { action: 'get' })).statusCode, 401);
  assert.equal((await call(admin, { action: 'save', settings: {} }, { 'x-admin-pin': 'nope' })).statusCode, 401);
  const ok = await call(admin, { action: 'save', settings: { maxImagesPerAnswer: 99, dailyGenerationLimit: -5, disabledProviders: ['nasa', '<script>'] } }, { 'x-admin-pin': '4821' });
  assert.equal(ok.statusCode, 200); assert.equal(ok.body.settings.maxImagesPerAnswer, 3); assert.equal(ok.body.settings.dailyGenerationLimit, 0); assert.deepEqual(ok.body.settings.disabledProviders, ['nasa']);
  await saveSettings({ ...DEFAULTS });
  delete process.env.ADMIN_PIN;
  assert.equal((await call(admin, { action: 'get' })).statusCode, 503);
});
test('admin: public report works without PIN but rejects bad ids; review needs PIN', async () => {
  process.env.ADMIN_PIN = '4821';
  assert.equal((await call(admin, { action: 'report', image_id: 'x' })).statusCode, 400);
  const id = 'img_0123456789abcdef';
  const r = await call(admin, { action: 'report', image_id: id, reason: 'not accurate' }); assert.equal(r.statusCode, 200);
  assert.equal((await call(admin, { action: 'review', image_id: id, decision: 'reject' })).statusCode, 401);
  const q = await call(admin, { action: 'queue' }, { 'x-admin-pin': '4821' }); assert.ok(q.body.queue.some((i) => i.image_id === id));
  assert.equal((await call(admin, { action: 'review', image_id: id, decision: 'reject' }, { 'x-admin-pin': '4821' })).statusCode, 200);
  delete process.env.ADMIN_PIN;
});
test('image generation honours the librarian switch and the daily limit', async () => {
  process.env.OPENAI_API_KEY = 'k';
  await saveSettings({ ...DEFAULTS, generationEnabled: false });
  assert.equal((await call(images, { prompt: 'water cycle diagram' })).statusCode, 403);
  await saveSettings({ ...DEFAULTS, dailyGenerationLimit: 0 });
  assert.equal((await call(images, { prompt: 'water cycle diagram' })).statusCode, 429);
  await saveSettings({ ...DEFAULTS }); delete process.env.OPENAI_API_KEY;
});

test('generation readiness describes actual configuration without exposing credentials',async()=>{
 const old=process.env.VERCEL;process.env.VERCEL='1';process.env.OPENAI_API_KEY='test-key';
 await saveSettings({...DEFAULTS});
 const r=mk();await images({method:'GET',headers:{}},r);
 assert.equal(r.statusCode,200);assert.equal(r.body.available,false);assert.equal(r.body.reason,'shared-quota-not-configured');
 assert.doesNotMatch(JSON.stringify(r.body),/test-key/);
 if(old===undefined)delete process.env.VERCEL;else process.env.VERCEL=old;delete process.env.OPENAI_API_KEY;
});

test('gateway routes generation status correctly',async()=>{
 const {GET}=await import('../api/gateway.mjs');
 const r=await GET(new Request('https://example.test/api/gateway?__p=images'));
 assert.equal(r.status,200);assert.equal(typeof (await r.json()).available,'boolean');
});
