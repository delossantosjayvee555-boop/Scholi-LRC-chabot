import test from 'node:test';
import assert from 'node:assert/strict';
import { storyToWork, loadStories, STORIES_CACHE_KEY } from '../lib/read/anilist-stories.mjs';

const media = (id, over = {}) => ({ id, isAdult: false, title: { english: 'Story ' + id }, countryOfOrigin: 'JP', genres: ['Action'], status: 'RELEASING', chapters: 12,
  description: 'A <b>short</b> pitch.', coverImage: { large: 'https://s4.anilist.co/file/c' + id + '.jpg', color: '#112233' }, siteUrl: 'https://anilist.co/manga/' + id,
  externalLinks: [{ type: 'INFO', url: 'https://www.viz.com/story-' + id }], staff: { edges: [{ role: 'Story & Art', node: { name: { full: 'Author ' + id } } }] }, ...over });
const fakeFetch = pages => async (_u, init) => {
  const v = JSON.parse(init.body).variables; const media = pages[v.country] ?? [];
  if (media === 'fail') return { ok: false, status: 500, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({ data: { Page: { pageInfo: { hasNextPage: false }, media } } }) };
};
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('an AniList story becomes a valid SCHOLI READ work', async () => {
  const { works } = await loadStories({ fetchImpl: fakeFetch({ JP: [media(1)], KR: [], CN: [] }) });
  assert.equal(works.length, 1);
  const w = works[0];
  assert.equal(w.id, 'anilist:1'); assert.equal(w.kind, 'manga'); assert.equal(w.source, 'anilist');
  assert.equal(w.access, 'official-link'); assert.equal(w.rights.status, 'copyrighted'); assert.equal(w.readable, null);
  assert.equal(w.creators[0].name, 'Author 1'); assert.equal(w.status, 'ongoing'); assert.equal(w.rating, 'unrated');
  assert.ok(w.categories.includes('manga')); assert.equal(w.description, 'A short pitch.');
  assert.ok(w.links.some(l => l.kind === 'official' && l.url.startsWith('https://www.viz.com/')));
  assert.match(w.coverUrl, /^https:\/\/s4\.anilist\.co\//);
});

test('adult, Ecchi and cover-less titles never reach the hall', async () => {
  const bad = [media(2, { isAdult: true }), media(3, { genres: ['Ecchi'] }), media(4, { coverImage: {} }), media(5)];
  const { works } = await loadStories({ fetchImpl: fakeFetch({ JP: bad, KR: [], CN: [] }) });
  assert.deepEqual(works.map(w => w.id), ['anilist:5']);
});

test('manhwa and manhua keep their kind, webtoon hosts become webcomic', async () => {
  const kr = media(6, { countryOfOrigin: 'KR', externalLinks: [{ type: 'STREAMING', url: 'https://www.webtoons.com/en/x/y/list?title_no=1' }] });
  const cn = media(7, { countryOfOrigin: 'CN', externalLinks: [] });
  const { works } = await loadStories({ fetchImpl: fakeFetch({ JP: [], KR: [kr], CN: [cn] }) });
  const by = Object.fromEntries(works.map(w => [w.id, w]));
  assert.equal(by['anilist:6'].kind, 'webcomic'); assert.ok(by['anilist:6'].categories.includes('webcomics'));
  assert.equal(by['anilist:7'].kind, 'manhua'); assert.equal(by['anilist:7'].access, 'metadata-only');
});

test('a failing format is skipped, the others still load; all failing falls back to the cache', async () => {
  const st = mem();
  let r = await loadStories({ fetchImpl: fakeFetch({ JP: [media(8)], KR: 'fail', CN: [] }), storage: st });
  assert.equal(r.works.length, 1); assert.deepEqual(r.failed, ['manhwa']);
  assert.ok(st.m.has(STORIES_CACHE_KEY));
  r = await loadStories({ fetchImpl: fakeFetch({ JP: 'fail', KR: 'fail', CN: 'fail' }), storage: st, force: true });
  assert.equal(r.works.length, 1); assert.equal(r.cached, true);
  r = await loadStories({ fetchImpl: fakeFetch({ JP: 'fail', KR: 'fail', CN: 'fail' }) });
  assert.equal(r.works.length, 0);
});

test('fresh cache is used without calling AniList; expired cache is refetched', async () => {
  const st = mem(); let calls = 0; const f = pages => { const g = fakeFetch(pages); return (...a) => { calls++; return g(...a); }; };
  await loadStories({ fetchImpl: f({ JP: [media(9)], KR: [], CN: [] }), storage: st, nowMs: 1000 });
  assert.equal(calls, 3);
  const hit = await loadStories({ fetchImpl: f({ JP: [] }), storage: st, nowMs: 2000 });
  assert.equal(calls, 3); assert.equal(hit.cached, true); assert.equal(hit.works[0].id, 'anilist:9');
  await loadStories({ fetchImpl: f({ JP: [media(9)], KR: [], CN: [] }), storage: st, nowMs: 1000 + 7 * 3600e3 });
  assert.equal(calls, 6);
});

test('storyToWork rejects anything that is not an AniList story', () => {
  assert.equal(storyToWork(null), null); assert.equal(storyToWork({ id: 'one-piece', formats: ['manga'], title: 'x' }), null);
});
