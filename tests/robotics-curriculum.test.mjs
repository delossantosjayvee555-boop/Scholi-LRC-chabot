import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, COMPETENCIES, bandFor, competenciesFor } from '../public/robotics/curriculum.mjs';

test('robotics: every grade 1-6 has one band', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(bandFor), ['beginner', 'beginner', 'intermediate', 'intermediate', 'advanced', 'advanced']);
  for (const g of [0, 7, 4.5, '4']) assert.throws(() => bandFor(g), RangeError);
});
test('robotics: each band keeps the blocks of the band below', () => {
  const { beginner, intermediate, advanced } = BANDS;
  assert.ok(beginner.blocks.every((b) => intermediate.blocks.includes(b)));
  assert.ok(intermediate.blocks.every((b) => advanced.blocks.includes(b)));
});
test('robotics: no MATATAG claim is made for grades 1-3', () => {
  for (const g of [1, 2, 3]) assert.equal(competenciesFor(g).length, 0);
  assert.equal(new Set(COMPETENCIES.map((c) => c.id)).size, COMPETENCIES.length);
});
