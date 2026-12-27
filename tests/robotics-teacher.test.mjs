import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMission, lessonPlan } from '../public/robotics/teacher.mjs';
test('valid challenge uses 1-based squares', () => assert.deepEqual(makeMission({ title: 'A', goal: '4,1', walls: '2,1' }).walls, ['1,0']));
test('sealed goal and bad squares are rejected', () => {
  assert.throws(() => makeMission({ title: 'A', goal: '6,6', walls: '5,6 6,5' }), /block every path/);
  assert.throws(() => makeMission({ title: 'A', goal: '9,9' }));
});
test('lesson plan escapes text', () => assert.ok(!lessonPlan({ title: '<img>' }, 5).includes('<img>')));
