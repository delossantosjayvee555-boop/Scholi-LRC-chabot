import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { VIEWS, viewFromHash, MISSIONS } from '../public/robotics/views.mjs';
import { BANDS } from '../public/robotics/curriculum.mjs';

test('robotics: every view has a link and a section', async () => {
  const html = await readFile(new URL('../public/robotics-lab.html', import.meta.url), 'utf8');
  for (const v of VIEWS) assert.ok(html.includes(`href="#${v}"`) && html.includes(`data-view="${v}"`), v);
  assert.equal(viewFromHash('#nope'), 'lab');
});
test('robotics: each band has mission briefs', () => {
  for (const band of Object.keys(BANDS)) assert.ok(MISSIONS.some((m) => m.band === band));
});
