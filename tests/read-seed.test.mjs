import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_WORKS, DEMO_WORK, DEMO_CHAPTERS } from '../read-studio/src/seed.mjs';
import { validateWork } from '../lib/read/schema.mjs';
test('seed works are valid, unique and public-domain read-here', () => {
  assert.ok(SEED_WORKS.length >= 18); assert.equal(new Set(SEED_WORKS.map(w => w.id)).size, SEED_WORKS.length);
  for (const w of [...SEED_WORKS, DEMO_WORK]) { assert.deepEqual(validateWork(w).filter(i => i.level === 'error'), [], w.id); if (w.source === 'peppercarrot') { assert.equal(w.access, 'official-link'); assert.equal(w.rights.status, 'open-license'); continue; } assert.equal(w.access, 'read-here'); assert.ok(w.readable); }
  assert.ok(SEED_WORKS.filter(w => w.categories.includes('filipiniana')).length >= 4);
});
test('demo comic pages carry a text layer', () => {
  assert.equal(DEMO_CHAPTERS.length, 2); const p = DEMO_CHAPTERS[1].pages[1];
  assert.ok(p.url.startsWith('data:image/svg+xml')); assert.ok(p.regions.length >= 2); for (const r of p.regions) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1 && r.y + r.h <= 1, JSON.stringify(r));
  assert.equal(p.regions[0].lang, 'ko');
});
