import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, byId, blocker, gearSpeed } from '../public/robotics/components.mjs';

test('robotics: parts are unique, described and depend on real parts', () => {
  assert.equal(new Set(PARTS.map((p) => p.id)).size, PARTS.length);
  for (const p of PARTS) assert.ok(p.what && p.does && p.needs.every(byId), p.id);
});
test('robotics: assembly order is enforced', () => {
  const all = new Set(PARTS.map((p) => p.id));
  assert.match(blocker('motorL', all), /Left wheel/);
  assert.match(blocker('wheelL', new Set(['chassis'])), /Left motor/);
  assert.equal(blocker('wheelL', all), '');
});
test('robotics: a half-size gear turns twice as fast, the other way', () => assert.equal(gearSpeed(1, 16, 8), -2));
