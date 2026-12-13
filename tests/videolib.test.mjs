import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanVideo, recommend, parseDuration, durationText, flagText, isTrustedChannel, isStale, publicVideo } from '../lib/videolib/core.mjs';
import { videolib } from '../lib/videolib/handler.mjs';
import * as store from '../lib/videolib/store.mjs';
import { SEED_VIDEOS } from '../lib/videolib/seed.mjs';

const ID = (n) => String(n).padStart(11, 'a');
const vid = (o) => cleanVideo({ id: ID(1), title: 'The water cycle', channel: 'SciShow Kids', subject: 'Science', gradeMin: 1, gradeMax: 3, status: 'approved', keywords: ['evaporation', 'rain'], duration: 253, ...o });

test('ids, grades and text are cleaned', () => {
  assert.equal(cleanVideo({ id: 'short' }), null);
  const v = cleanVideo({ id: ID(2), title: '<b>Hi</b>\u0000 there', gradeMin: 6, gradeMax: 2, subject: 'Hacking', lang: 'xx', kind: '??', status: 'weird' });
  assert.equal(v.title, 'Hi there'); assert.deepEqual([v.gradeMin, v.gradeMax], [2, 6]);
  assert.equal(v.subject, ''); assert.equal(v.lang, 'en'); assert.equal(v.kind, 'lesson'); assert.equal(v.status, 'pending');
});
test('a video with unsafe words or no embedding cannot be approved', () => {
  assert.equal(vid({ title: 'Scary horror prank' }).status, 'pending');
  assert.equal(vid({ meta: { embeddable: false } }).status, 'pending');
  assert.equal(vid().status, 'approved');
  assert.ok(flagText('free casino'));
});
test('durations', () => {
  assert.equal(parseDuration('PT4M13S'), 253); assert.equal(parseDuration('PT1H2M'), 3720); assert.equal(parseDuration('junk'), 0);
  assert.equal(durationText(253), '4:13'); assert.equal(durationText(3725), '1:02:05'); assert.equal(durationText(0), '');
});
test('trusted channels are matched by name', () => {
  assert.ok(isTrustedChannel('SciShow Kids')); assert.ok(isTrustedChannel('Knowledge Channel Foundation')); assert.ok(!isTrustedChannel('Random Kidz'));
});
test('only approved videos reach learners, matched to the topic', () => {
  const list = [vid(), vid({ id: ID(2), title: 'Water cycle (draft)', status: 'pending' }), vid({ id: ID(3), title: 'Fractions made easy', keywords: ['fractions'], subject: 'Mathematics' })];
  const r = recommend(list, { q: 'explain the water cycle' });
  assert.deepEqual(r.map((x) => x.id), [ID(1)]);
  assert.equal(recommend(list, { q: 'volcanoes' }).length, 0);
});
test('grade fit: nothing far above the learner, a stretch is marked', () => {
  const list = [vid({ id: ID(1), gradeMin: 1, gradeMax: 3 }), vid({ id: ID(2), gradeMin: 5, gradeMax: 6, title: 'Water cycle advanced' }), vid({ id: ID(3), gradeMin: 3, gradeMax: 4, title: 'Water cycle deeper' })];
  const r = recommend(list, { q: 'water cycle', grade: 2 });
  assert.deepEqual(r.map((x) => x.id).sort(), [ID(1), ID(3)].sort());
  assert.equal(r.find((x) => x.id === ID(3)).stretch, true); assert.equal(r.find((x) => x.id === ID(1)).stretch, false);
  assert.equal(r[0].id, ID(1)); // in range ranks above a stretch
  assert.equal(recommend(list, { q: 'water cycle', grade: 6 }).length, 3);
});
test('language and subject filters', () => {
  const list = [vid({ lang: 'fil' }), vid({ id: ID(2), lang: 'en' }), vid({ id: ID(3), lang: 'both' })];
  assert.deepEqual(recommend(list, { q: 'water cycle', lang: 'fil' }).map((x) => x.id).sort(), [ID(1), ID(3)].sort());
  assert.equal(recommend(list, { q: 'water cycle', subject: 'English' }).length, 0);
});
test('learners get no internal fields and only privacy-enhanced embeds', () => {
  const p = publicVideo(vid());
  assert.ok(p.embed.startsWith('https://www.youtube-nocookie.com/embed/')); assert.ok(!('status' in p)); assert.ok(!('meta' in p));
  assert.equal(p.grades, 'Grades 1\u20133'); assert.equal(p.durationText, '4:13');
});
test('stale metadata is detected after 30 days', () => {
  assert.ok(isStale(vid()));
  assert.ok(!isStale(vid({ meta: { checkedAt: new Date().toISOString() } })));
});

// ---- API ----
const env = { ADMIN_PIN: 'pin-1234' };
const req = (path, o = {}) => new Request('https://x.test' + path, o);
const admin = (body, pin = 'pin-1234') => req('/api/videolib/admin', { method: 'POST', headers: { 'x-admin-pin': pin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const oembedOk = (calls = []) => async (u) => {
  calls.push(String(u));
  const id = new URL(u).searchParams.get('url').split('v=')[1];
  if (id === 'blocked0000') return new Response('', { status: 401 });
  if (id === 'gone0000000') return new Response('', { status: 404 });
  return Response.json({ title: 'Water cycle song', author_name: 'SciShow Kids' });
};
// The admin writes need Redis; the store falls back to memory for reads, so tests stub the storage switch.
const withRedis = async (fn) => {
  const keep = { u: process.env.UPSTASH_REDIS_REST_URL, t: process.env.UPSTASH_REDIS_REST_TOKEN, f: globalThis.fetch };
  const mem = new Map();
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test'; process.env.UPSTASH_REDIS_REST_TOKEN = 't';
  globalThis.fetch = async (u, o) => { const c = JSON.parse(o.body); if (c[0] === 'GET') return Response.json({ result: mem.get(c[1]) ?? null }); if (c[0] === 'SET') { mem.set(c[1], c[2]); return Response.json({ result: 'OK' }); } return Response.json({ result: null }); };
  store.resetCache(); store.setSeed([]);
  try { await fn(); } finally { globalThis.fetch = keep.f; process.env.UPSTASH_REDIS_REST_URL = keep.u ?? ''; process.env.UPSTASH_REDIS_REST_TOKEN = keep.t ?? ''; if (keep.u === undefined) { delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN; } store.resetCache(); store.setSeed(SEED_VIDEOS); }
};

test('the admin endpoint needs the PIN', async () => {
  assert.equal((await videolib(admin({ action: 'get' }, 'wrong'), { env })).status, 401);
  assert.equal((await videolib(req('/api/videolib/admin'), { env })).status, 405);
  assert.equal((await videolib(admin({ action: 'get' }), { env: {} })).status, 503);
});
test('recommend is public, GET only, and needs a topic', async () => {
  assert.equal((await videolib(req('/api/videolib/recommend?q=a'), { env })).status, 400);
  assert.equal((await videolib(req('/api/videolib/recommend?q=water', { method: 'POST' }), { env })).status, 405);
  const r = await videolib(req('/api/videolib/recommend?q=lunar+eclipse&grade=2'), { env }); assert.equal(r.status, 200); assert.deepEqual((await r.json()).items, []);
});
test('librarian adds a video: checked with YouTube once, held when unsafe, then shown to learners', async () => {
  await withRedis(async () => {
    const calls = [];
    const opt = { env, fetcher: oembedOk(calls) };
    let r = await videolib(admin({ action: 'add', video: { url: `https://youtu.be/${ID(7)}`, gradeMin: 1, gradeMax: 3, subject: 'Science', status: 'approved', keywords: 'water cycle, rain' } }), opt);
    assert.equal(r.status, 200); assert.equal((await r.json()).status, 'approved');
    assert.equal(calls.length, 1);
    r = await videolib(req('/api/videolib/recommend?q=water+cycle&grade=2'), opt);
    const body = await r.json(); assert.equal(body.items.length, 1); assert.equal(body.items[0].channel, 'SciShow Kids'); assert.equal(body.items[0].trusted, true);
    assert.equal(calls.length, 1, 'learners cause no YouTube call');
    assert.equal((await (await videolib(admin({ action: 'add', video: { url: `https://youtu.be/${ID(7)}` } }), opt)).json()).error, 'Already in the library.');
    assert.equal((await videolib(admin({ action: 'add', video: { url: 'https://evil.test/watch?v=' + ID(8) } }), opt)).status, 400);
    r = await videolib(admin({ action: 'add', video: { url: 'https://youtu.be/blocked0000' } }), opt); assert.match((await r.json()).error, /embedded/);
    r = await videolib(admin({ action: 'add', video: { url: 'https://youtu.be/gone0000000' } }), opt); assert.match((await r.json()).error, /not found/);
    // hide it, and learners stop seeing it
    assert.equal((await videolib(admin({ action: 'update', id: ID(7), patch: { status: 'hidden' } }), opt)).status, 200);
    store.resetCache(); // new server instance
    assert.deepEqual((await (await videolib(req('/api/videolib/recommend?q=water+cycle'), opt)).json()).items, []);
    assert.equal((await videolib(admin({ action: 'remove', id: ID(7) }), opt)).status, 200);
  });
});
test('approval is refused when the title needs review', async () => {
  await withRedis(async () => {
    const opt = { env, fetcher: async () => Response.json({ title: 'Scary prank for kids', author_name: 'X' }) };
    const r = await videolib(admin({ action: 'add', video: { url: `https://youtu.be/${ID(9)}`, status: 'approved' } }), opt);
    const j = await r.json(); assert.equal(j.status, 'pending'); assert.equal(j.held, true);
  });
});
test('refresh fills durations from one batched API call and hides videos YouTube dropped', async () => {
  await withRedis(async () => {
    const opt = { env: { ...env, YOUTUBE_API_KEY: 'k' }, fetcher: async (u) => {
      if (String(u).includes('oembed')) return Response.json({ title: 'Plants', author_name: 'Khan Academy' });
      return Response.json({ items: [{ id: ID(1), snippet: { title: 'Plants', channelTitle: 'Khan Academy' }, contentDetails: { duration: 'PT5M' }, status: { embeddable: true, madeForKids: true, privacyStatus: 'public' } }] });
    } };
    for (const n of [1, 2]) await videolib(admin({ action: 'add', video: { url: `https://youtu.be/${ID(n)}`, status: 'approved', subject: 'Science', keywords: 'plants' } }), opt);
    const r = await (await videolib(admin({ action: 'refresh' }), opt)).json();
    assert.deepEqual([r.checked, r.missing, r.held], [2, 1, 1]);
    const g = await (await videolib(admin({ action: 'get' }), opt)).json();
    assert.equal(g.videos.find((v) => v.id === ID(1)).duration, 300);
    assert.equal(g.videos.find((v) => v.id === ID(2)).status, 'hidden');
  });
});
test('the weekly refresh needs a strong secret', async () => {
  const bad = req('/api/videolib/cron', { headers: { authorization: 'Bearer short' } });
  assert.equal((await videolib(bad, { env: { CRON_SECRET: 'short' } })).status, 401);
  assert.equal((await videolib(req('/api/videolib/cron'), { env: {} })).status, 401);
});

// ---- faculty, classification, starter pack, browse ----
import { classify, inferIntent } from '../lib/videolib/core.mjs';
import { STARTER } from '../lib/videolib/starter.mjs';
import { readFileSync } from 'node:fs';

test('a learner never gets faculty videos; faculty get faculty and shared ones', () => {
  const list = [vid({ id: ID(1), title: 'Differentiated instruction basics', subject: 'Differentiated Instruction' }), vid({ id: ID(2), title: 'Differentiated fractions practice', audience: 'both' }), vid({ id: ID(3), title: 'Differentiated fractions song', audience: 'learner' })];
  assert.equal(list[0].audience, 'faculty');
  assert.deepEqual(recommend(list, { q: 'differentiated', role: 'learner' }).map((x) => x.id).sort(), [ID(2), ID(3)].sort());
  assert.deepEqual(recommend(list, { q: 'differentiated', role: 'faculty' }).map((x) => x.id).sort(), [ID(1), ID(2)].sort());
});
test('intent is read from the question, in English and Filipino', () => {
  assert.equal(inferIntent('how do I write a lesson plan').subject, 'Lesson Planning');
  assert.equal(inferIntent('how do I write a lesson plan').role, 'faculty');
  assert.equal(inferIntent('ano ang pandiwa').subject, 'Filipino');
  assert.equal(inferIntent('kuwento tungkol sa bayanihan').kind, 'story');
  assert.equal(inferIntent('how to use the Dewey decimal system').subject, 'Library Skills');
  assert.deepEqual(inferIntent('hello'), {});
});
test('a new video is classified from its title, channel and hint', () => {
  const c = classify({ title: 'Wikaharian: Pandiwa', channel: 'Knowledge Channel Foundation' });
  assert.equal(c.subject, 'Filipino'); assert.equal(c.lang, 'fil'); assert.equal(c.audience, 'learner');
  assert.equal(classify({ title: 'Classroom management routines for teachers' }).audience, 'faculty');
  assert.equal(classify({ title: 'Anything', hint: { subject: 'Science', gradeMin: 2, gradeMax: 4, lang: 'fil' } }).lang, 'fil');
});
test('browse lists approved videos by grade, paged, without a search word', () => {
  const list = [3, 1, 2].map((g) => vid({ id: ID(g), title: 'Lesson ' + g, gradeMin: g, gradeMax: g + 1 }));
  const r = recommend(list, { browse: true, limit: 2 });
  assert.equal(r.total, 3); assert.deepEqual(r.items.map((x) => x.id), [ID(1), ID(2)]);
  assert.deepEqual(recommend(list, { browse: true, limit: 2, page: 2 }).items.map((x) => x.id), [ID(3)]);
});
test('playback never starts by itself', () => {
  const p = publicVideo(vid());
  assert.ok(!/autoplay/i.test(p.embed));
  assert.ok(!/autoplay=1/.test(readFileSync(new URL('../public/scholi-videos.js', import.meta.url), 'utf8')));
});
test('the starter pack has the 20 resources: 8 direct ids and 12 searches', () => {
  assert.equal(STARTER.length, 20);
  assert.equal(STARTER.filter((x) => x.type === 'direct').length, 8);
  for (const x of STARTER.filter((y) => y.type === 'direct')) assert.match(x.id, /^[\w-]{11}$/);
  assert.equal(STARTER.filter((x) => x.type === 'search').length, 12);
});
test('starter import adds the direct links for review, never approved', async () => {
  await withRedis(async () => {
    const opt = { env, fetcher: async () => Response.json({ title: 'Wikaharian Pandiwa', author_name: 'Knowledge Channel Foundation, Inc.' }) };
    const j = await (await videolib(admin({ action: 'starterImport' }), opt)).json();
    assert.equal(j.added, 8);
    const g = await (await videolib(admin({ action: 'get' }), opt)).json();
    assert.ok(g.videos.every((v) => v.status === 'pending'));
    assert.deepEqual(await (await videolib(req('/api/videolib/recommend?q=pandiwa'), opt)).json().then((x) => x.items), []);
  });
});
test('resolving a search needs the API key, saves nothing, and returns suggestions', async () => {
  await withRedis(async () => {
    assert.equal((await videolib(admin({ action: 'resolve', query: 'Dr Binocs solar system' }), { env })).status, 400);
    const fetcher = async (u) => String(u).includes('/search')
      ? Response.json({ items: [{ id: { videoId: ID(5) } }, { id: { videoId: ID(6) } }] })
      : Response.json({ items: [{ id: ID(5), snippet: { title: 'Solar System for Kids', channelTitle: 'Peekaboo Kidz' }, contentDetails: { duration: 'PT7M' }, status: { embeddable: true } }] });
    const opt = { env: { ...env, YOUTUBE_API_KEY: 'k' }, fetcher };
    const j = await (await videolib(admin({ action: 'resolve', query: 'Dr Binocs solar system' }), opt)).json();
    assert.equal(j.candidates.length, 1); assert.equal(j.candidates[0].suggest.subject, 'Science'); assert.equal(j.candidates[0].duration, 420);
    assert.equal((await (await videolib(admin({ action: 'get' }), opt)).json()).videos.length, 0);
  });
});
test('browse endpoint is public and role-aware', async () => {
  const r = await videolib(req('/api/videolib/browse?role=faculty&limit=5'), { env });
  assert.equal(r.status, 200);
  const page = await r.json();
  assert.equal(page.total, SEED_VIDEOS.filter(v => v.audience !== 'learner').length);
  assert.ok(page.items.length && page.items.every(v => v.audience === 'both' || v.audience === 'faculty'));
});

test('the launch library has the approved fractions video, and learners can find it', async () => {
  store.resetCache();
  const j = await (await videolib(req('/api/videolib/recommend?q=what+are+fractions&grade=4'), { env })).json();
  assert.deepEqual(j.items.map((x) => x.id), ['I1u3pM9g9o8']);
  assert.equal(j.items[0].trusted, true); assert.ok(!/autoplay/.test(j.items[0].embed));
  assert.equal((await (await videolib(req('/api/videolib/recommend?q=what+are+fractions&grade=1'), { env })).json()).items.length, 0, 'too advanced for grade 1');
  assert.equal((await (await videolib(req('/api/videolib/recommend?q=what+are+fractions&role=faculty'), { env })).json()).items.length, 0, 'not shared with faculty unless marked both');
});

test('"I curated these": starter import can approve on add, but unsafe-looking titles are still held', async () => {
  await withRedis(async () => {
    const titles = ['Fractions for kids', 'Scary horror prank'];
    let n = 0;
    const opt = { env, fetcher: async () => Response.json({ title: titles[n++ % 2], author_name: 'Math Antics' }) };
    const j = await (await videolib(admin({ action: 'starterImport', approve: true }), opt)).json();
    assert.equal(j.added, 8); assert.equal(j.held, 4);
    const g = await (await videolib(admin({ action: 'get' }), opt)).json();
    assert.equal(g.videos.filter((v) => v.status === 'approved').length, 4);
  });
});

test('curated starter lessons are discoverable by topic and come from the selected channels', async () => {
  store.resetCache();
  for (const [topic, id, channel] of [
    ['mdas', 'xJBmbfs0R6M', 'Knowledge Channel'],
    ['tap+water', 'cGi4PugN4qY', 'SciShow Kids'],
    ['bayanihan', '7PDsjaIZmpI', 'Knowledge Channel'],
    ['pandiwa', 'Mme3TG_5IG8', 'Knowledge Channel'],
  ]) {
    const response = await videolib(req('/api/videolib/recommend?q=' + topic + '&grade=4'), { env });
    const item = (await response.json()).items.find(v => v.id === id);
    assert.equal(item?.channel, channel);
    assert.equal(item.trusted, true);
  }
});

test('topic match separates the water cycle from plumbing and supports classroom use', () => {
  const videos = SEED_VIDEOS.map(v => cleanVideo(v));
  assert.ok(videos.every(v => v.status === 'approved' && v.trusted));
  assert.equal(new Set(videos.map(v => v.id)).size, videos.length);
  for (const role of ['learner', 'faculty']) {
    assert.deepEqual(recommend(videos, { q:'water cycle', role, grade:3 }).map(v=>v.id), ['vD-ZwMjRDPU']);
    assert.equal(recommend(videos, { q:'how to make a solar system model', role })[0].kind, 'tutorial');
  }
});
