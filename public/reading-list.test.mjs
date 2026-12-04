import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const list = JSON.parse(read('public/reading-list.json'));
const kb = JSON.parse(read('public/knowledge_base.json'));

test('reading list matches the knowledge base', () => {
  assert.deepEqual(list.map((b) => b.id), kb.teachers_reading_list.map((b) => b.id));
  assert.ok(list.every((b) => b.t && b.area && !('price' in b)));
});

test('homepage links to the reading list and every subject area exists', () => {
  const home = read('public/index.html');
  assert.ok(home.includes('href="/reading-list.html"'));
  const areas = new Set(list.map((b) => b.area));
  const linked = [...home.matchAll(/reading-list\.html\?area=([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
  assert.deepEqual(new Set(linked), areas);
});

test('every local page linked from a page exists', () => {
  for (const page of ['index', 'catalog', 'reading-list', 'reservation', 'reservation-card', 'academic', 'library-studio']) {
    for (const [, target] of read(`public/${page}.html`).matchAll(/(?:href|src)="\/([\w.-]+\.(?:html|js|json|svg|webmanifest))/g)) {
      assert.ok(existsSync(new URL(`../public/${target}`, import.meta.url)), `${page}.html links to missing ${target}`);
    }
  }
});
