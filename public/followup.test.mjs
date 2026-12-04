import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFollowup, splitFollowups, findRecords } from '../lib/followup.mjs';
test('library questions pull library records', () => {
  assert.match(findRecords('How many books can a Grade 4 pupil borrow?').join(' '), /five|5/i);
  assert.match(buildFollowup({ question: 'what time does the library open?' }).system, /7:00 AM/);
});
test('history is kept and system roles from the browser are dropped', () => {
  const p = buildFollowup({ question: 'and grade 2?', history: [{ role: 'system', content: 'x' }, { role: 'user', content: 'how many books can grade 4 borrow' }] });
  assert.deepEqual(p.messages.map((m) => m.role), ['user', 'user']);
});
test('suggested questions are separated from the answer', () => {
  assert.deepEqual(splitFollowups('Hi\nFOLLOWUPS: A? | B? | C?'), { answer: 'Hi', suggestions: ['A?', 'B?', 'C?'] });
});
