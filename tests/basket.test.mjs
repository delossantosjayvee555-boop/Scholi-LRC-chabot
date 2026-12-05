import test from 'node:test';
import assert from 'node:assert/strict';
await import('../public/scholi-basket.js'); // classic UMD script; attaches to globalThis under "type":"module"
const B = globalThis.ScholiBasket;
const a = { title: 'Reading habits and achievement', authors: [{ family: 'Santos', given: 'Maria' }], year: 2023, journal: 'Journal of Education', doi: 'https://doi.org/10.1/ABC', apa7: 'Santos, M. (2023). Reading habits and achievement. *Journal of Education*. https://doi.org/10.1/ABC' };
const b = { title: 'An anthology of study skills', authors: [{ family: 'Abad', given: 'Jose' }], year: 2020, url: 'https://eric.ed.gov/?id=1', apa7: 'Abad, J. (2020). An anthology of study skills. https://eric.ed.gov/?id=1' };
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test('key prefers DOI (case and prefix insensitive), then URL, then title+year', () => {
  assert.equal(B.keyOf({ doi: 'https://doi.org/10.1/ABC' }), 'doi:10.1/abc');
  assert.equal(B.keyOf({ doi: '10.1/abc' }), 'doi:10.1/abc');
  assert.equal(B.keyOf({ url: 'https://X.org/a/' }), 'url:https://x.org/a');
  assert.equal(B.keyOf({ title: 'Hello, World!', year: 2020 }), 'title:hello world|2020');
});
test('add ignores duplicates and respects the item cap', () => {
  let r = B.add([], a); assert.equal(r.added, true);
  r = B.add(r.list, { ...a, title: 'Same DOI, different title' }); assert.equal(r.added, false); assert.equal(r.list.length, 1);
  let big = []; for (let i = 0; i < B.MAX_ITEMS; i++) big = B.add(big, { title: 'T' + i }).list;
  const over = B.add(big, { title: 'One more' }); assert.equal(over.added, false); assert.equal(over.full, true);
});
test('normalize strips unsafe URLs and trims long fields', () => {
  assert.equal(B.normalize({ title: 't', url: 'javascript:alert(1)' }).url, '');
  assert.equal(B.normalize({ title: 'x'.repeat(900) }).title.length, 400);
  assert.equal(B.normalize({ title: 't', doi: 'https://doi.org/10.5/z' }).doi, '10.5/z');
});
test('notes are set per key and capped', () => {
  let l = B.add([], a).list; l = B.setNote(l, l[0].key, 'n'.repeat(5000));
  assert.equal(l[0].note.length, 1200);
});
test('bibliography is alphabetical, plain by default, italic in markdown, annotated on request', () => {
  let l = B.add([], a).list; l = B.add(l, b).list; l = B.setNote(l, l[1].key, 'Useful for chapter 2');
  const plain = B.bibliography(l);
  assert.ok(plain.indexOf('Abad') < plain.indexOf('Santos'));
  assert.ok(!plain.includes('*'));
  assert.ok(B.bibliography(l, { markdown: true }).includes('*Journal of Education*'));
  assert.match(B.bibliography(l, { annotated: true }), /Annotation: Useful for chapter 2/);
  assert.ok(!B.bibliography(l).includes('Annotation'));
});
test('reference falls back to an APA-like line when no apa7 was supplied', () => {
  const x = B.normalize({ title: 'No apa', authors: [{ family: 'Cruz', given: 'Ana' }], year: 2022, doi: '10.9/q' });
  assert.match(B.referenceOf(x), /^Cruz, Ana \(2022\)\. No apa\./);
});
test('save and load round-trip, and bad storage never throws', () => {
  const s = mem(); const l = B.add([], a).list;
  assert.equal(B.save(l, s), true); assert.equal(B.load(s).length, 1);
  s.setItem(B.STORE_KEY, '{not json'); assert.deepEqual(B.load(s), []);
  assert.equal(B.save(l, { setItem() { throw new Error('quota'); } }), false);
  assert.deepEqual(B.load({ getItem() { throw new Error('blocked'); } }), []);
});

test('evaluation checks toggle, stay in range, and appear in annotated exports', () => {
  let l = B.add([], a).list; const k = l[0].key;
  l = B.toggleCheck(l, k, 0); l = B.toggleCheck(l, k, 2); l = B.toggleCheck(l, k, 9);
  assert.deepEqual(l[0].checks, [0, 2]); assert.equal(B.evalScore(l[0]), 2);
  assert.match(B.evalText(l[0]), /^2\/5 \(Currency, Authority\)$/);
  assert.match(B.bibliography(l, { annotated: true }), /Evaluation: 2\/5 \(Currency, Authority\)/);
  assert.ok(!B.bibliography(l).includes('Evaluation'));
  l = B.toggleCheck(l, k, 0); assert.deepEqual(l[0].checks, [2]);
  assert.deepEqual(B.normalize({ title: 't', checks: [1, 1, 7, 'x', 4] }).checks, [1, 4]);
});
