import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../lib/tools.mjs';
import '../public/scholi-companion.js';
const C = globalThis.ScholiCat;

test('LC Cutter table', () => {
  const cases = { Abernathy: 'A24', Adams: 'A33', Santos: 'S26', Schmidt: 'S36', Steel: 'S74', Quinn: 'Q56', Campbell: 'C36', Rizal: 'R59', Ocampo: 'O23' };
  for (const [n, c] of Object.entries(cases)) assert.equal(C.lcCutter(n), c, n);
});
test('own Cutter table takes the closest preceding entry', () => {
  const rows = C.parseCutterTable('Santa,235\nSantos,237\n238,Sanu');
  assert.deepEqual(C.tableCutter('Santosa', rows), { cutter: 'S237', entry: 'santos' });
});
test('headings and ISBN check digits', () => {
  assert.equal(C.heading('Jayvee C. Delos Santos'), 'Delos Santos, Jayvee C.');
  assert.equal(C.heading('LINDGREN, ASTRID.'), 'Lindgren, Astrid');
  assert.equal(C.heading('Rex Publishing'), 'Rex Publishing');
  assert.ok(C.isbnValid('978-0-306-40615-7')); assert.ok(!C.isbnValid('978-0-306-40615-8'));
});
test('MARC record has a correct ISO 2709 structure', () => {
  const rec = C.marcRecord({ title: 'The ñandu: a study', authors: 'Ana Reyes\nJuan Cruz', year: '2022', isbn: '9780306406157', ddc: '598', subjects: 'Birds' });
  const b = C.toIso2709(rec), s = new TextDecoder().decode(b);
  assert.equal(Number(s.slice(0, 5)), b.length); assert.equal(b[b.length - 1], 0x1d);
  const f245 = rec.fields.find((f) => f.tag === '245'); assert.equal(f245.ind, '14');
  assert.equal(rec.fields.find((f) => f.tag === '008').data.length, 40);
});
test('quality check finds missing, invalid, duplicate and inconsistent data', () => {
  const rows = C.parseCsv('title,author,year,isbn\n"Cats, big","Cruz, Ana",2001,123\n"Cats, big","Cruz, Ana",2001,\nDogs,Ana Cruz,,\n');
  const q = C.qualityCheck(rows);
  for (const k of ['Missing', 'Invalid', 'Duplicate', 'Inconsistent']) assert.ok(q.counts[k], k);
});
test('catalog search uses real records and never returns prices', async () => {
  const r = await T.opac(null, { query: 'volcanoes' });
  assert.ok(r.books.length); assert.ok(!JSON.stringify(r).includes('price'));
});
test('recommendations only contain catalog books, even if the AI invents one', async () => {
  const ai = async (s) => (s.startsWith('List words') ? '{"words":["island","treasure"]}' : '{"picks":[{"id":"FAKE","reason":"x"}]}');
  const r = await T.recommend(ai, { interests: 'adventure', grade: 'Grade 5', count: 5 });
  assert.equal(r.picks.length, 5); assert.ok(r.picks.every((p) => /^C\d+/.test(p.id) && p.library === 'GS'));
});
test('matrix fills missing cells and evaluator drops invented quotes', async () => {
  const text = 'This study surveyed forty pupils about reading habits. '.repeat(12);
  const m = await T.matrixRow(async () => '{"authorYear":"Cruz (2020)","findings":"x"}', { text });
  assert.match(m.row.participants, /Not stated/);
  const e = await T.evaluate(async () => '{"criteria":[{"name":"Clarity of writing","score":9,"quote":"words that are not in the paper at all"}]}', { text });
  assert.equal(e.criteria[1].score, 4); assert.equal(e.criteria[1].quote, '');
});
test('local names and shelf examples come from the catalog', () => {
  assert.ok(T.localNames({ name: 'Astrid Lindgren' }).variants.length);
  assert.ok(T.shelfExamples('398').length);
});
test('chat questions point to the right tool', () => {
  assert.match(globalThis.ScholiCompanion.match('Recommend five adventure books for Grade 5')[0].href, /discover\.html\?q=.*#recommend/);
  assert.equal(globalThis.ScholiCompanion.match('What is photosynthesis?').length, 0);
});
