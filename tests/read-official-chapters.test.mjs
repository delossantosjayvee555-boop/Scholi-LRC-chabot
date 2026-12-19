import test from 'node:test';
import assert from 'node:assert/strict';
import { officialChapterUrl, matchManga, chaptersFromFeed, findOfficialChapters, pickNext } from '../lib/read/official-chapters.mjs';
import { createReadApi, readRoute } from '../lib/read/api.mjs';
import { getChapters, pickNext as pickNextClient } from '../public/scholi-chapters.mjs';

const ID = '11111111-2222-3333-4444-555555555555';
const manga = (id, title, al, author, alt = []) => ({ id, attributes: { title: { en: title }, altTitles: alt.map(t => ({ ja: t })), links: al ? { al: String(al) } : {} }, relationships: author ? [{ type: 'author', attributes: { name: author } }] : [] });
const ch = (n, url, extra = {}) => ({ id: 'c' + n, attributes: { chapter: n == null ? null : String(n), title: 'T' + n, externalUrl: url, pages: 0, translatedLanguage: 'en', ...extra } });
const feed = data => ({ data });
const mkFetch = ({ search = [], pages = [[]] } = {}) => { const calls = []; const f = async url => { calls.push(String(url)); const u = String(url); if (u.includes('/feed')) { const off = Number(new URL(u).searchParams.get('offset')) / 500; return Response.json(feed(pages[off] || [])); } return Response.json({ data: search }); }; f.calls = calls; return f; };

test('only https links on publisher hosts are accepted', () => {
  assert.equal(officialChapterUrl('https://mangaplus.shueisha.co.jp/viewer/1000486').site, 'MANGA Plus');
  assert.equal(officialChapterUrl('https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-1/viewer?title_no=95&episode_no=1').site, 'WEBTOON');
  for (const bad of ['http://www.viz.com/x', 'https://evil.example/read', 'https://user:pw@www.viz.com/x', 'https://viz.com.evil.example/x', 'javascript:alert(1)', 'not a url']) assert.equal(officialChapterUrl(bad), null, bad);
});

test('a story is matched by AniList id, or by exact title plus author, never by title alone', () => {
  const list = [manga('a', 'One Piece (Fan Colored)', 0, 'Someone'), manga('b', 'One Piece', 30013, 'Oda Eiichiro')];
  assert.equal(matchManga(list, { anilistId: 30013 }).id, 'b');
  assert.equal(matchManga(list, { title: 'One Piece', author: 'Eiichiro Oda' }).id, 'b'); // same person, name order differs
  assert.equal(matchManga([manga('z', 'One Piece', 0, 'Oda Nobunaga')], { title: 'One Piece', author: 'Eiichiro Oda' }), null);
  assert.equal(matchManga([manga('b', 'One Piece', 0, 'Eiichiro Oda')], { title: 'one piece', author: 'Eiichiro Oda' }).id, 'b');
  assert.equal(matchManga([manga('b', 'One Piece', 0, 'Eiichiro Oda')], { title: 'One Piece' }), null);
  assert.equal(matchManga([manga('b', 'One Piece', 0, 'Eiichiro Oda')], { title: 'One Piece', author: 'Stranger Danger' }), null);
  assert.equal(matchManga([manga('c', 'Other', 0, 'X', ['Dr. STONE'])], { title: 'Dr. Stone', author: 'x' }).id, 'c');
});

test('chapters: fan uploads, unknown hosts and chapters without a number are dropped; one link per number, in order', () => {
  const r = chaptersFromFeed([ch(2, 'https://mangaplus.shueisha.co.jp/viewer/2'), ch(1, 'https://mangaplus.shueisha.co.jp/viewer/1'), ch(1, 'https://www.viz.com/dup'), ch(3, null), ch(4, 'https://scan.example/4'), ch(null, 'https://www.viz.com/oneshot'), ch(2.5, 'https://www.viz.com/chapter/2-5')]);
  assert.deepEqual(r.chapters.map(c => c.n), [1, 2, 2.5]);
  assert.equal(r.chapters[0].url, 'https://mangaplus.shueisha.co.jp/viewer/1'); assert.equal(r.skipped, 2);
});

test('findOfficialChapters: search, match, feed, pagination, and no match returns an empty list', async () => {
  const f = mkFetch({ search: [manga(ID, 'Tower of God', 777, 'SIU')], pages: [[ch(1, 'https://www.webtoons.com/en/x/ep-1/viewer?title_no=95&episode_no=1'), ch(2, 'https://www.webtoons.com/en/x/ep-2/viewer?title_no=95&episode_no=2')]] });
  const r = await findOfficialChapters({ anilistId: '777', title: 'Tower of God', author: 'SIU' }, { fetchFn: f });
  assert.equal(r.mangadexId, ID); assert.equal(r.total, 2); assert.equal(r.first.n, 1); assert.equal(r.latest.n, 2);
  assert.ok(f.calls.some(u => u.includes('includeExternalUrl=1')) && f.calls.every(u => !u.includes('contentRating%5B%5D=erotica') && !u.includes('pornographic')));
  const none = await findOfficialChapters({ title: 'Unknown', author: 'Nobody' }, { fetchFn: mkFetch({ search: [manga(ID, 'Different', 1, 'Nobody')] }) });
  assert.deepEqual(none.chapters, []); assert.equal(none.mangadexId, null);
  const big = Array.from({ length: 500 }, (_, i) => ch(i + 1, 'https://www.viz.com/c' + (i + 1)));
  const f2 = mkFetch({ pages: [big, [ch(501, 'https://www.viz.com/c501')]] });
  const r2 = await findOfficialChapters({ mangadexId: ID }, { fetchFn: f2 }); assert.equal(r2.total, 501);
});

test('pickNext opens chapter 1 for a new reader and the first chapter after the last one read', () => {
  const list = [{ n: 1 }, { n: 2 }, { n: 4 }];
  for (const pn of [pickNext, pickNextClient]) { assert.equal(pn(list, 0).n, 1); assert.equal(pn(list, 2).n, 4); assert.equal(pn(list, 4), null); assert.equal(pn([], 1), null); }
});

test('GET /api/read/chapters validates input and returns official chapters', async () => {
  const f = mkFetch({ search: [manga(ID, 'Dr. STONE', 98416, 'Riichiro Inagaki')], pages: [[ch(1, 'https://mangaplus.shueisha.co.jp/viewer/9')]] });
  const api = createReadApi({ aiText: async () => '[]', admit: async () => ({ ok: true }), busyResponse: () => new Response('busy', { status: 429 }), sameOrigin: () => true, boundedJson: async () => ({}), fetchFn: f });
  const route = readRoute(api); const g = q => route(new Request('https://x.test/api/read/chapters' + q));
  assert.equal((await g('')).status, 400); assert.equal((await g('?anilist=abc')).status, 400); assert.equal((await g('?mangadex=zzz')).status, 400);
  const ok = await g('?anilist=98416&title=Dr.%20STONE'); assert.equal(ok.status, 200);
  const j = await ok.json(); assert.equal(j.chapters[0].site, 'MANGA Plus'); assert.match(ok.headers.get('cache-control'), /s-maxage/);
  assert.equal((await route(new Request('https://x.test/api/read/chapters', { method: 'POST' }))).status, 405);
});

test('client getChapters caches results (and empty results) on the device', async () => {
  const store = new Map(); const st = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let calls = 0; const fetchImpl = async () => { calls++; return Response.json({ chapters: [{ n: 1, title: '', url: 'https://www.viz.com/c1', site: 'VIZ' }, { n: 2, title: '', url: 'http://bad.example/x', site: 'x' }] }); };
  const a = await getChapters({ anilist: '555' }, { fetchImpl, storage: st }); assert.equal(a.chapters.length, 1);
  const b = await getChapters({ anilist: '555' }, { fetchImpl, storage: st }); assert.equal(calls, 1); assert.equal(b.latest.n, 1);
  assert.equal(await getChapters({ title: '' }, { fetchImpl, storage: st }), null);
  assert.equal(await getChapters({ anilist: '556' }, { fetchImpl: async () => new Response('', { status: 500 }), storage: st }), null);
});
