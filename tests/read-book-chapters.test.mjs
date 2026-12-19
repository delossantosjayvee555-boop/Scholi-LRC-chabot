import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDoi, chapterDoiUrl, chaptersFromCrossref, isbnForDoi, findBookChapters } from '../lib/read/book-chapters.mjs';
import { createReadApi, readRoute } from '../lib/read/api.mjs';
import { getBookChapters, bookKey } from '../public/scholi-chapters.mjs';
import { hasChapters, hasBookChapters, loadChaptersFor } from '../read-studio/src/chapters.js';

const ISBN = '9780306406157'; // valid ISBN-13
const item = (doi, title, page, extra = {}) => ({ DOI: doi, title: title == null ? [] : [title], page, publisher: 'Example Press', author: [{ given: 'Ana', family: 'Reyes' }], ...extra });
const mkFetch = ({ chapters = [], isbn = [ISBN], status = 200 } = {}) => {
  const calls = [];
  const f = async url => {
    const u = String(url); calls.push(u);
    if (status !== 200) return new Response('', { status });
    if (u.includes('/works?')) { const off = Number(new URL(u).searchParams.get('offset') || 0); return Response.json({ message: { items: chapters.slice(off, off + 200) } }); }
    return Response.json({ message: { ISBN: isbn } });
  };
  f.calls = calls; return f;
};

test('chapter links are only ever the DOI resolver', () => {
  assert.equal(normalizeDoi('https://doi.org/10.1000/ch1'), '10.1000/ch1');
  assert.equal(normalizeDoi('doi:10.1000/ch1'), '10.1000/ch1');
  assert.equal(chapterDoiUrl('10.1000/a#c(1)'), 'https://doi.org/10.1000/a%23c(1)');
  for (const bad of ['', 'not a doi', '11.1000/x', 'http://evil.example/10.1000/x']) assert.equal(chapterDoiUrl(bad), null, bad);
});

test('Crossref items become an ordered chapter list: by first page, one per DOI, no untitled or invalid records', () => {
  const list = chaptersFromCrossref([
    item('10.1000/c3', 'Third', '61-90'), item('10.1000/c1', 'First', '1-30'), item('10.1000/c2', 'Second', '31-60'),
    item('10.1000/C1', 'First again', '1-30'), item('10.1000/no-title', null, '5'), item('bad', 'Bad doi', '9'), item('10.1000/nopage', 'Afterword', undefined)
  ]);
  assert.deepEqual(list.map(c => c.title), ['First', 'Second', 'Third', 'Afterword']);
  assert.deepEqual(list.map(c => c.n), [1, 2, 3, 4]);
  assert.equal(list[0].url, 'https://doi.org/10.1000/c1'); assert.equal(list[0].site, 'Example Press');
  assert.deepEqual([list[0].pageFirst, list[0].pageLast], [1, 30]); assert.deepEqual(list[0].authors, ['Ana Reyes']);
  assert.equal(list[3].pageFirst, null);
});

test('findBookChapters: by ISBN, by DOI (ISBN looked up first), paging, and no ISBN means no chapters', async () => {
  const f = mkFetch({ chapters: [item('10.1000/c2', 'Two', '10-20'), item('10.1000/c1', 'One', '1-9')] });
  const r = await findBookChapters({ isbn: '978-0-306-40615-7' }, { fetchFn: f });
  assert.equal(r.total, 2); assert.equal(r.first.title, 'One'); assert.equal(r.latest.title, 'Two'); assert.equal(r.isbn, ISBN);
  assert.ok(f.calls[0].includes('type%3Abook-chapter%2Cisbn%3A' + ISBN));
  const f2 = mkFetch({ chapters: [item('10.1000/c1', 'One', '1-9')] });
  const byDoi = await findBookChapters({ doi: '10.1000/book' }, { fetchFn: f2 });
  assert.equal(byDoi.total, 1); assert.ok(f2.calls[0].includes('/works/10.1000/book') && f2.calls[1].includes('/works?'));
  assert.equal(await isbnForDoi('10.1000/book', { fetchFn: mkFetch({ isbn: ['not-an-isbn'] }) }), null);
  const none = await findBookChapters({ doi: '10.1000/book' }, { fetchFn: mkFetch({ isbn: [] }) });
  assert.deepEqual(none.chapters, []); assert.equal(none.isbn, null);
  const big = Array.from({ length: 200 }, (_, i) => item('10.1000/p' + i, 'Ch ' + i, String(i + 1)));
  const f3 = mkFetch({ chapters: [...big, item('10.1000/p200', 'Last', '999')] });
  assert.equal((await findBookChapters({ isbn: ISBN }, { fetchFn: f3 })).total, 201);
  await assert.rejects(findBookChapters({ isbn: ISBN }, { fetchFn: mkFetch({ status: 500 }) }));
});

test('GET /api/read/book-chapters validates input and returns chapters', async () => {
  const f = mkFetch({ chapters: [item('10.1000/c1', 'One', '1-9')] });
  const api = createReadApi({ aiText: async () => '[]', admit: async () => ({ ok: true }), busyResponse: () => new Response('busy', { status: 429 }), sameOrigin: () => true, boundedJson: async () => ({}), fetchFn: f });
  const route = readRoute(api); const g = q => route(new Request('https://x.test/api/read/book-chapters' + q));
  assert.equal((await g('')).status, 400); assert.equal((await g('?isbn=123')).status, 400); assert.equal((await g('?doi=nope')).status, 400);
  const ok = await g('?isbn=' + ISBN); assert.equal(ok.status, 200);
  const j = await ok.json(); assert.equal(j.chapters[0].url, 'https://doi.org/10.1000/c1'); assert.match(ok.headers.get('cache-control'), /s-maxage/);
  assert.equal((await route(new Request('https://x.test/api/read/book-chapters', { method: 'POST' }))).status, 405);
});

test('client getBookChapters caches results on the device and drops non-https links', async () => {
  const store = new Map(); const st = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let calls = 0; const fetchImpl = async () => { calls++; return Response.json({ chapters: [{ n: 1, title: 'One', url: 'https://doi.org/10.1000/c1', site: 'Example Press' }, { n: 2, title: 'Two', url: 'http://bad.example/x', site: 'x' }] }); };
  const a = await getBookChapters({ isbn: ISBN }, { fetchImpl, storage: st }); assert.equal(a.chapters.length, 1);
  const b = await getBookChapters({ isbn: ISBN }, { fetchImpl, storage: st }); assert.equal(calls, 1); assert.equal(b.latest.n, 1);
  assert.equal(await getBookChapters({}, { fetchImpl, storage: st }), null);
  assert.equal(await getBookChapters({ doi: '10.1000/zz' }, { fetchImpl: async () => new Response('', { status: 500 }), storage: st }), null);
  assert.equal(bookKey({ isbn: '978-0-306-40615-7' }), 'i' + ISBN);
});

test('books on a publisher site with an ISBN or DOI get chapter links; in-app reads and records without an id do not', () => {
  const book = { kind: 'academic', access: 'official-link', links: [{ kind: 'official', url: 'https://example.org/b' }], identifiers: { isbn: [ISBN] } };
  assert.ok(hasBookChapters(book) && hasChapters(book));
  assert.ok(hasChapters({ ...book, identifiers: { doi: ['10.1000/book'] } }));
  assert.ok(!hasChapters({ ...book, identifiers: {} }));
  assert.ok(!hasChapters({ ...book, access: 'read-here' }));
  assert.ok(!hasChapters({ ...book, links: [] }));
  assert.ok(!hasChapters({ ...book, kind: 'picture-book' }));
  assert.ok(hasChapters({ kind: 'manga', access: 'official-link', links: [{ kind: 'official' }], identifiers: {} })); // comics unchanged
});

test('loadChaptersFor returns [] for a work with no chapter source', async () => {
  assert.deepEqual(await loadChaptersFor({ kind: 'picture-book', links: [] }), []);
});
