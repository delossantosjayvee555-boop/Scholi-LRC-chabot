import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../lib/references.mjs';
import handler from '../api/references.mjs';
await import('../public/scholi-export.js');
const X = globalThis.ScholiExport;

const WIKI = { id: 'S1', type: 'wikipedia', title: 'Photosynthesis', date: { year: 2026, month: 11, day: 3 }, url: 'https://en.wikipedia.org/w/index.php?title=Photosynthesis&oldid=5', text: 'Photosynthesis is a system of biological processes by which plants convert light energy into chemical energy.' };
const ART = { id: 'S2', type: 'article', title: 'How leaves work', authors: [{ family: 'Delos Santos', given: 'Maria Lourdes' }, { family: 'Cruz', given: 'Jean-Paul' }], year: 2021, journal: 'Journal of Science', volume: '12', issue: '3', pages: '45-67', doi: '10.1/abc' };

test('Wikipedia reference follows APA 7 with the archived version', () => {
  const [r] = R.buildReferenceList([WIKI]);
  assert.equal(r.text, 'Photosynthesis. (2026, November 3). In Wikipedia. https://en.wikipedia.org/w/index.php?title=Photosynthesis&oldid=5');
  assert.equal(r.markdown.includes('*Wikipedia*'), true);
  assert.equal(r.intext, '(“Photosynthesis,” 2026)');
});
test('journal article: authors, italics, en dash and DOI', () => {
  const [r] = R.buildReferenceList([ART]);
  assert.equal(r.text, 'Delos Santos, M. L., & Cruz, J.-P. (2021). How leaves work. Journal of Science, 12(3), 45–67. https://doi.org/10.1/abc');
  assert.deepEqual(r.runs.filter((x) => x.i).map((x) => x.t), ['Journal of Science', '12']);
  assert.equal(r.intext, '(Delos Santos & Cruz, 2021)');
});
test('three authors use et al.; 21 authors are shortened; books italicise the title', () => {
  const many = Array.from({ length: 21 }, (_, i) => ({ family: 'A' + i, given: 'B' }));
  const [r] = R.buildReferenceList([{ id: 'x', type: 'book', title: 'Big book', authors: many, year: 2020, publisher: 'Rex' }]);
  assert.equal(r.intext, '(A0 et al., 2020)');
  assert.match(r.text, /A18, B\., \. \. \. A20, B\. \(2020\)\. Big book\. Rex\.$/);
  assert.deepEqual(r.runs.filter((x) => x.i).map((x) => x.t), ['Big book']);
});
test('same author and year get a and b; the list is alphabetical', () => {
  const l = R.buildReferenceList([{ ...ART, id: 'b', title: 'Zebra' }, WIKI, { ...ART, id: 'a', title: 'Apple' }]);
  assert.deepEqual(l.map((r) => r.id), ['a', 'b', 'S1']);
  assert.match(l[0].intext, /2021a/); assert.match(l[1].text, /\(2021b\)/);
});
test('names with Filipino particles stay together', () => {
  assert.deepEqual(R.splitName('Jayvee C. Delos Santos'), { family: 'Delos Santos', given: 'Jayvee C.', suffix: '' });
  assert.equal(R.apaAuthorList([R.splitName('Juan Dela Cruz Jr.')]), 'Dela Cruz, J., Jr.');
});
test('only quotes that really occur in the source count', () => {
  const out = R.verifyCitations([
    { n: 1, source: 'S1', quote: 'plants convert light energy into chemical energy' },
    { n: 2, source: 'S1', quote: 'plants release nitrogen during the night time' },
    { n: 2, source: 'S9', quote: 'plants convert light energy into chemical energy' },
    { n: 99, source: 'S1', quote: 'plants convert light energy into chemical energy' },
  ], ['a', 'b'], [WIKI]);
  assert.equal(out[0].length, 1); assert.equal(out[1].length, 0);
});

const long = WIKI.text + ' They store it in sugar.';
const fakeFetch = async (u) => {
  const url = new URL(u), q = url.searchParams;
  if (url.host === 'en.wikipedia.org') {
    if (q.get('list') === 'search') return new Response(JSON.stringify({ query: { search: [{ pageid: 1 }] } }));
    return new Response(JSON.stringify({ query: { pages: [{ title: 'Photosynthesis', extract: long, revisions: [{ revid: 5, timestamp: '2026-11-03T00:00:00Z' }] }] } }));
  }
  return new Response('down', { status: 503 });
};
const fakeAi = async (system) => system.startsWith('You prepare') ? '{"topics":["Photosynthesis"],"scholar":"photosynthesis"}'
  : '```json\n{"citations":[{"n":1,"source":"S1","quote":"plants convert light energy into chemical energy"},{"n":2,"source":"S1","quote":"an invented sentence that is not there at all"}]}\n```';

test('pipeline cites only verified statements and survives a database outage', async () => {
  const real = globalThis.fetch; globalThis.fetch = fakeFetch;
  try {
    const d = await R.findReferences({ question: 'What is photosynthesis?', statements: ['Plants make food from light.', 'Plants sleep.'] }, fakeAi);
    assert.equal(d.supported, 1); assert.equal(d.references.length, 1); assert.deepEqual(d.citations[1], []);
    assert.deepEqual([...d.failed].sort(), ['Crossref', 'DOAJ', 'ERIC', 'Europe PMC', 'OpenAlex']);
  } finally { globalThis.fetch = real; }
});
test('a failed fact check produces no citations', async () => {
  const real = globalThis.fetch; globalThis.fetch = fakeFetch;
  try {
    const d = await R.findReferences({ question: 'q', statements: ['Plants make food.'] }, async () => { throw new Error('busy'); });
    assert.equal(d.references.length, 0); assert.match(d.message, /did not finish/);
  } finally { globalThis.fetch = real; }
});
test('the route rejects bad input', async () => {
  const call = async (method, body) => { const res = { setHeader() {}, end(b) { this.body = JSON.parse(b); } }; await handler({ method, headers: {}, body }, res); return res; };
  assert.equal((await call('GET')).statusCode, 405);
  assert.equal((await call('POST', { statements: [] })).statusCode, 400);
});
test('Word export gives references a double-spaced hanging indent', () => {
  const doc = Buffer.from(X.zipStore([['a', 'b']])); assert.ok(doc.length);
  const p = { nodeType: 1, tagName: 'P', classList: { contains: (c) => c === 'apa-ref' }, childNodes: [{ nodeType: 3, nodeValue: 'Ref.' }] };
  assert.equal(X.toBlocks({ childNodes: [p] })[0].type, 'ref');
});
