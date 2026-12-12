import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanFilm, saveFilm, publicFilm } from '../lib/top/film.mjs';
test('film rejects unsafe images and effects', () => {
  const f = cleanFilm({ effect: 'x', books: [{ title: 'A', image: 'https://evil/x.png' }] });
  assert.equal(f.effect, 'flip'); assert.equal(f.books[0].image, '');
});
test('public film masks names and keeps terms apart', async () => {
  await saveFilm(2, { readers: [{ grade: '4', name: 'Maria Cruz', count: 9 }] }, true);
  const p = await publicFilm(null, 'initial');
  assert.equal(p.term, 2); assert.equal(p.readers[0].name, 'Maria C.');
  assert.equal((await publicFilm(3, 'initial')).readers.length, 0);
});
test('student photos are not stored on the server', () => {
  const f = cleanFilm({ readers: [{ grade: '4', name: 'Ana', image: 'data:image/png;base64,AAAA' }] });
  assert.equal(f.readers[0].image, undefined);
});
