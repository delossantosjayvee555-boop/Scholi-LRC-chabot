import test from 'node:test';
import assert from 'node:assert/strict';
import { LEARN, feedback } from '../public/robotics/coach.mjs';
import { MISSIONS } from '../public/robotics/program.mjs';
import { report } from '../public/robotics/portfolio.mjs';
test('every mission has an objective and hints', () => { for (const m of MISSIONS.filter((x) => x.goal)) assert.ok(LEARN[m.id].goal && LEARN[m.id].hints.length); });
test('feedback names the bump', () => assert.match(feedback({ passed: false, bumps: 1 }, 1), /bumped/));
test('report escapes pupil text', () => assert.ok(!report({ name: '<img onerror=x>', notes: '<script>' }).includes('<img')));
