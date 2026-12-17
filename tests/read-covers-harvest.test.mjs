import test from 'node:test';
import assert from 'node:assert/strict';
import { pickAniList, bookMatches, titles } from '../scripts/harvest-covers.mjs';
const media = (o) => ({ title: { english: 'Solo Leveling' }, coverImage: { large: 'https://x/y.jpg' }, siteUrl: 'https://x', ...o });
test('cover matching is exact and skips adult records', () => {
  assert.equal(pickAniList('Solo Leveling', [media()]).url, 'https://x/y.jpg');
  assert.equal(pickAniList('Solo', [media()]), null);
  assert.equal(pickAniList('Solo Leveling', [media({ isAdult: true })]), null);
  assert.ok(bookMatches({ title: 'The word detective : a life', author: 'Simpson, John.' }, { title: 'The Word Detective', authors: ['John Simpson'] }));
  assert.ok(!bookMatches({ title: 'The word detective', author: 'Simpson, John.' }, { title: 'The Word Detective', authors: ['Jane Doe'] }));
});
test('every title has a unique key', () => {
  const list = titles();
  assert.ok(list.length > 100);
  assert.equal(new Set(list.map(w => w.key)).size, list.length);
  assert.ok(list.every(w => w.key && w.title));
});
