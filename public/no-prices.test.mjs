import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const kb = JSON.parse(readFileSync(new URL('../public/knowledge_base.json', import.meta.url), 'utf8'));
const bundle = readFileSync(new URL('../api/[...path].mjs', import.meta.url), 'utf8');

test('public knowledge base has no price on any copy record', () => {
  for (const b of kb.collection) for (const cp of b.cp) assert.ok(cp.length <= 5, `${b.id} still has a price field`);
});

test('embedded API data has no price on any copy record', () => {
  const left = bundle.match(/"\d{4}-\d\d-\d\d","[^"]*",[0-9.e+\-]+\]/g) || [];
  assert.equal(left.length, 0);
});

test('Destiny catalog link is configured', () => {
  assert.match(kb.config.catalog_url, /^https?:\/\//);
  assert.ok(bundle.includes(kb.config.catalog_url));
});
