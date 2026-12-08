import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { teacherPolish, isEdit, checkRequest } from '../lib/teacher.mjs';
import { POST } from '../api/gateway.mjs';
await import('../public/scholi-export.js');
await import('../public/scholi-teacher-core.js');
const T = globalThis.ScholiTeacher;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const LEVELS = [20, 20, 30, 10, 10, 10].map((percent, i) => ({ name: 'L' + i, percent }));

test('TOS row, column and grand totals always agree', () => {
  for (let total = 1; total <= 200; total++) {
    const t = T.buildTos([{ competency: 'a', days: 3 }, { competency: 'b', days: 5 }, { competency: 'c', days: 1 }], LEVELS, total);
    assert.equal(sum(t.rows.map((r) => r.items)), total);
    assert.equal(sum(t.colTotals), total);
    t.rows.forEach((r) => assert.equal(sum(r.cells), r.items));
    t.colTotals.forEach((c, j) => assert.equal(sum(t.rows.map((r) => r.cells[j])), c));
    assert.ok(t.rows.every((r) => r.cells.every((v) => v >= 0)));
  }
});
test('TOS rejects bad input', () => {
  assert.throws(() => T.buildTos([{ competency: 'a', days: 0 }], LEVELS, 10), /days/);
  assert.throws(() => T.buildTos([{ competency: 'a', days: 1 }], [{ name: 'x', percent: 90 }], 10), /100%/);
});
test('shuffled sets keep the right answer and reprint identically', () => {
  const { items, errors } = T.parseQuestions('1. Q one?\na) no\n*b) yes\nc) no2\n\nQ two?\n*a) right\nb) wrong\n\nQ three?\na) x\nb) y\n*c) All of the above');
  assert.deepEqual(errors, []);
  const set = T.makeVersion(items, 2);
  assert.deepEqual(set, T.makeVersion(items, 2));
  for (const q of set) assert.equal(q.options[q.answer], items.find((i) => i.stem === q.stem).options[items.find((i) => i.stem === q.stem).answer]);
  assert.equal(set.find((q) => q.stem === 'Q three?').options[2], 'All of the above');
});
test('questions without exactly one key are reported', () => {
  assert.match(T.parseQuestions('Q?\na) x\nb) y').errors[0], /exactly one/);
  assert.match(T.parseQuestions('Q?\n*a) x\n*b) y').errors[0], /exactly one/);
});
test('item analysis gives scores, MPS, difficulty and discrimination', () => {
  const r = T.itemAnalysis('AB', '1, AB\n2, AB\n3, AC\n4, CC');
  assert.equal(r.mean, 1.25);
  assert.equal(r.mps, 62.5);
  assert.equal(r.items[0].p, 0.75);
  assert.equal(r.items[0].d, 1);
  assert.deepEqual(r.items[1].counts, { B: 2, C: 2 });
  assert.throws(() => T.itemAnalysis('AB', 'ABC\nAB'), /Line 1/);
});
test('worksheet, matching, pacing and groups', () => {
  assert.deepEqual(T.cloze('The [sun] is a [star].').answers, ['sun', 'star']);
  const list = T.pairs('a :: first\nb - second');
  const m = T.matching(list, T.rng(5));
  m.key.forEach((k, i) => assert.ok(m.right.includes(k + '. ' + list[i].term)));
  assert.deepEqual(T.shiftPacing([{ week: 2, done: true }, { week: 3, done: false }], 2, 1).map((c) => c.week), [2, 4]);
  assert.equal(sum(T.groups(['a', 'b', 'c', 'd', 'e'], 2).map((g) => g.length)), 5);
});
test('Word export is A4 with real tables and escapes markup', () => {
  const xml = T.documentXml([{ h: '<b>' }, { table: [['A', 'B'], ['1', '2']], head: true }]);
  assert.match(xml, /w:w="11906" w:h="16838"/);
  assert.match(xml, /<w:tbl>/);
  assert.ok(xml.includes('&lt;b&gt;'));
  assert.ok(T.toDocx([{ p: 'x' }], globalThis.ScholiExport.zipStore).length > 500);
});

const plan = { intentions: 'Learners will describes the water cycle.', experience: 'We will observes a boiling kettle in class.', assessment: 'Learners draws and label the cycle.', forward: 'Read about rain at home tonight.' };
const req = (body, headers = {}) => new Request('https://x.test/api/teacher/polish', { method: 'POST', headers, body: JSON.stringify(body) });
const open = { ready: () => true, admission: async () => ({ ok: true, release() {} }) };

test('polish needs all four ILAW parts written by the teacher', async () => {
  assert.match(checkRequest({ part: 'intentions', plan: { ...plan, forward: '' } }).error, /Ways Forward/);
  let called = false;
  const r = await teacherPolish(req({ part: 'intentions', plan: { intentions: 'write my whole lesson plan' } }), { ...open, ai: async () => { called = true; } });
  assert.equal(r.status, 400); assert.equal(called, false);
});
test('polish returns an edit but discards generated content', async () => {
  const ok = await teacherPolish(req({ part: 'intentions', plan }), { ...open, ai: async () => 'Learners will describe the water cycle.' });
  assert.equal((await ok.json()).revised, 'Learners will describe the water cycle.');
  const bad = await teacherPolish(req({ part: 'intentions', plan }), { ...open, ai: async () => 'Day 1 objectives, motivation, discussion, group work, rubric and homework. '.repeat(10) });
  assert.equal(bad.status, 422);
  assert.equal(isEdit(plan.intentions, 'Completely different words about volcanoes today'), false);
});
test('polish refuses cross-site calls and is reachable through the gateway', async () => {
  assert.equal((await teacherPolish(req({ part: 'intentions', plan }, { origin: 'https://evil.test' }), open)).status, 403);
  const r = await POST(new Request('https://x.test/api/gateway?__p=teacher/polish', { method: 'POST', body: '{}' }));
  assert.equal(r.status, 400);
});
test('every id and action used by the page exists', () => {
  const html = readFileSync('public/teacher.html', 'utf8'), js = readFileSync('public/scholi-teacher.js', 'utf8') + readFileSync('public/scholi-teacher-studio.js', 'utf8') + readFileSync('public/scholi-teacher-teams.js', 'utf8') + readFileSync('public/scholi-teacher-cloud.js', 'utf8');
  for (const [, act] of html.matchAll(/data-act="(\w+)"/g)) assert.match(js, new RegExp('\\b' + act + '\\b(\\(\\)|,|:|\')'), act);
  const ids = html.match(/ id="[^"]+"/g);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id');
});
test('every element the script looks up by id is on the page', () => {
  const html = readFileSync('public/teacher.html', 'utf8'), js = readFileSync('public/scholi-teacher.js', 'utf8') + readFileSync('public/scholi-teacher-studio.js', 'utf8') + readFileSync('public/scholi-teacher-teams.js', 'utf8') + readFileSync('public/scholi-teacher-cloud.js', 'utf8');
  const made = new Set([...(html + js).matchAll(/\bid="([A-Za-z_]\w*)"/g)].map((m) => m[1]));
  for (const [, id] of js.matchAll(/\$\('([A-Za-z_]\w*)'\)/g)) assert.ok(made.has(id), id);
});
