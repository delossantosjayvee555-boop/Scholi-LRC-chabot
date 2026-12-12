import test from 'node:test';
import assert from 'node:assert/strict';
import { maskName, normalizeName, normalizeGrade, parseBorrowTable, publicBoard, cleanBoard, newBookId, BOOK_ID } from '../public/top-core.mjs';
import { titleCandidates, mergeCandidates, similarity, pickCatalogMatch } from '../public/top-title.mjs';

delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN; delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
process.env.ADMIN_PIN = '4321';
const { top } = await import('../lib/top/handler.mjs');

const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]).toString('base64');
const admin = (body, pin = '4321') => top(new Request('http://x/api/top/admin', { method: 'POST', headers: { 'x-admin-pin': pin, 'content-type': 'application/json' }, body: JSON.stringify(body) }));
const get = (p) => top(new Request('http://x' + p));

test('names are normalized and masked', () => {
  assert.equal(normalizeName('Dela Cruz, Maria'), 'Maria Dela Cruz');
  assert.equal(maskName('Maria Dela Cruz'), 'Maria Dela C.');
  assert.equal(maskName('Maria Dela Cruz', 'first'), 'Maria');
  assert.equal(maskName('Maria Dela Cruz', 'full'), 'Maria Dela Cruz');
});

test('grades are normalized', () => {
  assert.equal(normalizeGrade('7'), 'Grade 7');
  assert.equal(normalizeGrade('G7'), 'Grade 7');
  assert.equal(normalizeGrade('grade 10'), 'Grade 10');
  assert.equal(normalizeGrade('K'), 'Kindergarten');
});

test('pasted tables: count rows and per-loan rows', () => {
  const a = parseBorrowTable('Name\tGrade\tSection\tBooks\nJuan Reyes\t7\tSt. Francis\t12\nAna Lim\t8\tSt. Clare\t9');
  assert.equal(a.borrowers.length, 2);
  assert.equal(a.borrowers[0].count, 12);
  const b = parseBorrowTable('Name,Grade,Section,Title\nJuan Reyes,7,A,Noli Me Tangere\nJuan Reyes,7,A,El Fili\nAna Lim,8,B,Noli Me Tangere');
  assert.equal(b.borrowers.find((x) => x.name === 'Juan Reyes').count, 2);
  assert.equal(b.books[0].title, 'Noli Me Tangere');
  assert.equal(b.books[0].count, 2);
});

test('public board selects one reader per grade, resolves ties, masks names', () => {
  const board = { settings: { names: 'initial', perGrade: 3 }, borrowers: [
    { name: 'Maria Dela Cruz', grade: '7', section: 'A', count: 30 }, { name: 'Juan Reyes', grade: '7', section: 'A', count: 20 },
    { name: 'Pedro Santos', grade: '7', section: 'B', count: 20 }, { name: 'Ana Lim', grade: '8', section: 'C', count: 5 }],
  books: [{ id: 'b_00000001', title: 'Low', borrowed: 2 }, { id: 'b_00000002', title: 'High', borrowed: 9 }] };
  const p = publicBoard(board);
  assert.deepEqual(p.grades.map((g) => g.grade), ['Grade 7', 'Grade 8']);
  const g7 = p.grades[0].borrowers;
  assert.deepEqual(g7,[{name:'Maria Dela C.',section:'A',count:30}]);
  board.borrowers[1].count=30;
  assert.equal(publicBoard(board).grades[0].borrowers[0].name,'Juan R.');
  assert.ok(g7.every((r) => /\.$/.test(r.name)), 'surnames are initials');
  assert.equal(p.books[0].title, 'High');
  assert.ok(!JSON.stringify(p).includes('Dela Cruz'));
});

test('cleanBoard caps books at 10', () => {
  const books = Array.from({ length: 15 }, (_, i) => ({ id: newBookId(), title: 'T' + i, borrowed: i }));
  assert.equal(cleanBoard({ books }).books.length, 10);
  assert.match(newBookId(), BOOK_ID);
});

test('title detection from OCR lines and file names', () => {
  const lines = [{ text: 'NOLI ME TANGERE', confidence: 90, bbox: { y0: 10, y1: 70 } }, { text: 'Jose Rizal', confidence: 90, bbox: { y0: 300, y1: 320 } }];
  const c = titleCandidates(lines);
  assert.match(c[0].text, /noli me tangere/i);
  assert.match(titleCandidates([], { fileName: 'el-filibusterismo.jpg' })[0].text, /filibusterismo/i);
  assert.ok(similarity('Noli Me Tangere', 'noli me tangere') > 0.95);
  assert.ok(similarity('Noli Me Tangere', 'Basketball Rules') < 0.4);
  const m = mergeCandidates([[{ text: 'Charlotte s Web', source: 'cover', score: 1 }], [{ text: 'Charlotte s Web', source: 'cover', score: 1 }]]);
  assert.equal(m[0].passes, 2);
  const hit = pickCatalogMatch(['Noli Me Tangere'], [{ title: 'Noli me tangere', author: 'Rizal, Jose.' }, { title: 'Other book' }]);
  assert.equal(hit.book.title, 'Noli me tangere');
});

test('public endpoints work with no data and never leak', async () => {
  const r = await get('/api/top/board'); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.show.borrowers, false);
  assert.equal((await get('/api/top/cover?id=nope')).status, 404);
  assert.equal((await top(new Request('http://x/api/top/board', { method: 'POST' }))).status, 405);
});

test('admin needs the PIN', async () => {
  assert.equal((await admin({ action: 'get' }, 'wrong')).status, 401);
  assert.equal((await admin({ action: 'get' }, '')).ok, false);
  assert.equal((await get('/api/top/admin')).status, 405);
});

test('admin save, cover upload, validation, public output', async () => {
  const id = newBookId();
  const s = await admin({ action: 'save', board: { settings: { names: 'first', perGrade: 3 }, borrowers: [{ name: 'Maria Dela Cruz', grade: '7', section: 'A', count: 4 }], books: [{ id, title: 'Noli Me Tangere', borrowed: 7 }] } });
  assert.equal((await s.json()).ok, true);
  const bad = await admin({ action: 'cover', id, dataUrl: 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64') });
  assert.equal(bad.status, 400);
  assert.equal((await admin({ action: 'cover', id, dataUrl: 'data:text/html;base64,AAAA' })).status, 400);
  assert.equal((await admin({ action: 'cover', id: 'b_ffffffff', dataUrl: PNG })).status, 400);
  assert.equal((await admin({ action: 'cover', id, dataUrl: PNG })).status, 200);
  const pub = await (await get('/api/top/board')).json();
  assert.equal(pub.grades[0].borrowers[0].name, 'Maria');
  assert.match(pub.books[0].cover, /^\/api\/top\/cover\?id=b_[a-f0-9]{8}&v=\d+$/);
  const img = await get(pub.books[0].cover);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.match(img.headers.get('content-security-policy'), /sandbox/);
  await admin({ action: 'clearCover', id });
  assert.equal((await get(pub.books[0].cover)).status, 404);
  await admin({ action: 'save', board: { books: [] } });
  assert.equal((await get('/api/top/cover?id=' + id)).status, 404);
});
