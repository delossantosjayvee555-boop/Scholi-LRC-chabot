import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, normalizeMedia, officialLinks, plainText, shelfSnippet, searchMedia, ANILIST_URL } from '../public/scholi-stories-discover-core.mjs';
import { cleanRecord } from '../public/scholi-stories-core.mjs';

const media = (o = {}) => ({
  id: 95, isAdult: false, countryOfOrigin: 'KR', chapters: null, status: 'RELEASING', genres: ['Fantasy', 'Adventure'],
  title: { romaji: 'Kami no Tou', english: 'Tower of God' },
  coverImage: { large: 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/bx1.jpg', color: '#e4a15d' },
  description: 'A boy enters the <b>Tower</b>.<br>Each floor &amp; test is harder.',
  siteUrl: 'https://anilist.co/manga/95',
  staff: { edges: [{ role: 'Story & Art', node: { name: { full: 'SIU' } } }, { role: 'Translator', node: { name: { full: 'Someone' } } }] },
  externalLinks: [
    { site: 'Webtoon', url: 'https://www.webtoons.com/en/fantasy/tower-of-god/list?title_no=95', type: 'STREAMING' },
    { site: 'Twitter', url: 'https://twitter.com/x', type: 'SOCIAL' },
    { site: 'Pirate', url: 'https://scans.example.net/tog', type: 'STREAMING' }
  ],
  ...o
});

test('request: adult content excluded in the query, country by format, relevance sort only when searching', () => {
  const r = buildRequest({ search: ' naruto ', format: 'manga', page: 2 });
  assert.match(r.query, /isAdult:false/);
  assert.match(r.query, /type:MANGA/);
  assert.deepEqual(r.variables, { page: 2, perPage: 24, search: 'naruto', country: 'JP', sort: ['SEARCH_MATCH'] });
  assert.equal(buildRequest({ format: 'manhwa' }).variables.country, 'KR');
  assert.equal(buildRequest({ format: 'manhua' }).variables.country, 'CN');
  const w = buildRequest({ format: 'webtoon', page: 'x' });
  assert.equal(w.variables.country, null); assert.equal(w.variables.page, 1); assert.deepEqual(w.variables.sort, ['POPULARITY_DESC']);
  assert.equal(buildRequest({ search: 'a'.repeat(500) }).variables.search.length, 80);
});

test('normalise: title, author, cover, status, formats, official link', () => {
  const n = normalizeMedia(media());
  assert.equal(n.id, 'anilist-95'); assert.equal(n.title, 'Tower of God'); assert.equal(n.author, 'SIU');
  assert.deepEqual(n.formats, ['manhwa', 'webtoon']);
  assert.equal(n.platform, 'WEBTOON'); assert.equal(n.url, 'https://www.webtoons.com/en/fantasy/tower-of-god/list?title_no=95');
  assert.equal(n.status, 'Ongoing'); assert.equal(n.chapters, null);
  assert.equal(n.summary, 'A boy enters the Tower. Each floor & test is harder.');
  assert.ok(n.cover.startsWith('https://s4.anilist.co/'));
  assert.equal(n.recordUrl, 'https://anilist.co/manga/95');
});

test('only official publisher/platform links are offered; pirate and social links are dropped', () => {
  const l = officialLinks(media().externalLinks);
  assert.deepEqual(l.map((x) => x.site), ['WEBTOON']);
  assert.deepEqual(officialLinks([{ type: 'STREAMING', url: 'http://www.viz.com/x' }, { type: 'STREAMING', url: 'https://viz.com.evil.example/x' }, { type: 'STREAMING', url: 'https://notviz.com/x' }, { type: 'SOCIAL', url: 'https://www.viz.com/x' }]), []);
  assert.equal(officialLinks([{ type: 'STREAMING', url: 'https://www.viz.com/a' }, { type: 'INFO', url: 'https://www.viz.com/b' }]).length, 1);
  assert.deepEqual(officialLinks(null), []);
});

test('titles that must not appear are dropped', () => {
  assert.equal(normalizeMedia(media({ isAdult: true })), null);
  assert.equal(normalizeMedia(media({ genres: ['Comedy', 'Ecchi'] })), null);
  assert.equal(normalizeMedia(media({ genres: ['hentai'] })), null);
  assert.equal(normalizeMedia(media({ coverImage: { large: null } })), null, 'no cover -> not listed');
  assert.equal(normalizeMedia(media({ coverImage: { large: 'https://evil.example/c.jpg' } })), null, 'cover must come from anilist.co');
  assert.equal(normalizeMedia(media({ coverImage: { large: 'http://s4.anilist.co/c.jpg' } })), null);
  assert.equal(normalizeMedia(media({ title: {} })), null);
  assert.equal(normalizeMedia(media({ id: 'x' })), null);
  assert.equal(normalizeMedia(media({ countryOfOrigin: 'US', externalLinks: [] })), null);
  assert.equal(normalizeMedia(null), null);
});

test('country decides the format; without an official link the record page is the fallback', () => {
  const jp = normalizeMedia(media({ countryOfOrigin: 'JP', externalLinks: [], chapters: 1100, status: 'FINISHED' }));
  assert.deepEqual(jp.formats, ['manga']); assert.equal(jp.url, 'https://anilist.co/manga/95'); assert.equal(jp.platform, 'AniList record');
  assert.equal(jp.chapters, 1100); assert.equal(jp.status, 'Completed');
  assert.deepEqual(normalizeMedia(media({ countryOfOrigin: 'CN', externalLinks: [] })).formats, ['manhua']);
  assert.equal(normalizeMedia(media({ siteUrl: 'https://evil.example/manga/95' })).recordUrl, 'https://anilist.co/manga/95');
});

test('plain text strips markup and caps length', () => {
  assert.equal(plainText('<script>x</script>Hi &lt;3'), 'xHi <3');
  assert.equal(plainText('a'.repeat(700)).length, 600);
  assert.equal(plainText(null), '');
});

test('a normalised item works with the shelf progress logic and the school-shelf snippet', () => {
  const n = normalizeMedia(media({ chapters: 40 }));
  const snippet = JSON.parse(shelfSnippet(n, new Date('2026-12-18T00:00:00Z')));
  assert.equal(snippet.approved, false); assert.equal(snippet.coverApproved, false); assert.equal(snippet.minAge, null);
  assert.equal(snippet.chapters, 40); assert.equal(snippet.chaptersAsOf, '2026-12-18');
  assert.equal(cleanRecord(snippet), null, 'unapproved until the librarian approves it');
  assert.ok(cleanRecord({ ...snippet, approved: true, minAge: 13 }));
  assert.equal(JSON.parse(shelfSnippet(normalizeMedia(media()))).chapters, undefined);
});

test('fetch wrapper: parses a page, maps 429 and failures to calm errors', async () => {
  const ok = async (url, init) => { assert.equal(url, ANILIST_URL); assert.equal(init.method, 'POST'); return { ok: true, status: 200, json: async () => ({ data: { Page: { pageInfo: { hasNextPage: true }, media: [media(), media({ id: 2, isAdult: true }), null] } } }) }; };
  const r = await searchMedia({ format: 'manhwa' }, ok);
  assert.equal(r.items.length, 1); assert.equal(r.hasNext, true);
  await assert.rejects(searchMedia({}, async () => ({ ok: false, status: 429 })), /rate/);
  await assert.rejects(searchMedia({}, async () => ({ ok: false, status: 500 })), /network/);
  await assert.rejects(searchMedia({}, async () => { throw new TypeError('offline'); }), /network/);
  await assert.rejects(searchMedia({}, async () => ({ ok: true, status: 200, json: async () => ({ errors: [{}] }) })), /network/);
  await assert.rejects(searchMedia({}, async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad'); } })), /network/);
});
