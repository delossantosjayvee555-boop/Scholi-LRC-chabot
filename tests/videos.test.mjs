import test from 'node:test';
import assert from 'node:assert/strict';
import { videos } from '../lib/videos.mjs';
await import('../public/scholi-videos.js');
const V = globalThis.ScholiVideos, req = (q) => new Request('https://x.test/api/videos?q=' + encodeURIComponent(q));

test('only real YouTube links yield an id', () => {
  assert.equal(V.idOf('https://youtu.be/abcdefghijk'), 'abcdefghijk');
  assert.equal(V.idOf('https://www.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  assert.equal(V.idOf('https://evil.test/watch?v=abcdefghijk'), '');
});
test('approved videos match the topic', () => {
  const list = [{ title: 'Water cycle', url: 'https://youtu.be/abcdefghijk', subject: 'Science' }];
  assert.equal(V.match(list, 'explain the water cycle', '').length, 1);
  assert.equal(V.match(list, 'fractions', '').length, 0);
});
test('without a key nothing is fetched', async () => {
  const r = await videos(req('water cycle'), { env: {}, fetcher: () => assert.fail() });
  assert.equal((await r.json()).configured, false);
});
test('search is strict and cached', async () => {
  let calls = 0;
  const fetcher = async (u) => { calls++; assert.equal(u.searchParams.get('safeSearch'), 'strict'); return Response.json({ items: [{ id: { videoId: 'abcdefghijk' }, snippet: { title: 'Volcano A &amp; B' } }, { id: { videoId: 'zzzzzzzzzzz' }, snippet: { title: 'Funny cats' } }] }); };
  const opts = { env: { YOUTUBE_API_KEY: 'k' }, fetcher };
  await videos(req('volcano'), opts);
  assert.equal((await (await videos(req('volcano'), opts)).json()).items[0].title, 'Volcano A & B');
  assert.equal(calls, 1);
});

test('the topic comes from the question, and off-topic results are dropped', async () => {
  assert.equal(V.topicOf('Can you explain what is photosynthesis?'), 'photosynthesis');
  assert.equal(V.topicOf('explain more please'), '');
  const fetcher = async () => Response.json({ items: [{ id: { videoId: 'zzzzzzzzzzz' }, snippet: { title: 'Funny cats' } }] });
  const r = await videos(req('photosynthesis'), { env: { YOUTUBE_API_KEY: 'k' }, fetcher });
  assert.deepEqual((await r.json()).items, []);
});
