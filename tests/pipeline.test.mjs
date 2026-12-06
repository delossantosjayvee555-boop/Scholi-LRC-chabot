import test from 'node:test';
import assert from 'node:assert/strict';
import { detectIntent, isFollowUp, resolveFollowUp, planVisual, depthFor } from '../lib/pipeline/intent.mjs';

const H = [{ role: 'user', content: 'How does photosynthesis work?' }, { role: 'assistant', content: 'Plants turn light into sugar.' }];
test('detects question types', () => {
  assert.equal(detectIntent('What is the difference between fiction and nonfiction?').type, 'comparison');
  assert.equal(detectIntent('What is a bibliography?').type, 'definition');
  assert.equal(detectIntent('how to cite a website in APA').type, 'citation');
  assert.equal(detectIntent('How do plants make food step by step?').type, 'procedure');
  assert.equal(detectIntent('What are your library hours?').type, 'library_info');
  assert.equal(detectIntent('Do you have books about dinosaurs?').type, 'catalog');
});
test('recognises follow-ups only when there is something to refer to', () => {
  for (const t of ['Explain that further.', 'Give me a simple example.', 'Can you show me a diagram?', 'What is the difference between the two?', 'Explain it in simpler terms.']) assert.equal(isFollowUp(t, H), true, t);
  assert.equal(isFollowUp('Explain that further.', []), false);
  assert.equal(isFollowUp('What is the water cycle and why does it matter to farmers in the Philippines?', H), false);
});
test('resolves a follow-up to the earlier topic', () => {
  const r = resolveFollowUp('Can you show me a diagram?', H);
  assert.equal(r.resolved, true); assert.match(r.text, /photosynthesis/i);
  assert.equal(resolveFollowUp('What is the water cycle?', H).resolved, false);
});
test('visual plan: yes for visual science topics, no for hours, catalog and chit-chat', () => {
  assert.equal(planVisual('How does photosynthesis work?').needed, true);
  assert.equal(planVisual('Can you show me a diagram?', H).topicId, 'photosynthesis');
  assert.equal(planVisual('Explain the solar system').provider, 'nasa');
  assert.equal(planVisual('What are your library hours?').needed, false);
  assert.equal(planVisual('Do you have books about the water cycle?').needed, false);
  assert.equal(planVisual('hello').needed, false);
  assert.equal(planVisual('How does the Dewey Decimal Classification organize books?').preferGenerated, true);
});
test('answer depth adapts', () => {
  assert.equal(depthFor('What is a noun?', detectIntent('What is a noun?')), 'moderate');
  assert.equal(depthFor('Find research on reading habits', detectIntent('Find research on reading habits')), 'research');
  assert.equal(depthFor('explain photosynthesis in simple words', detectIntent('explain photosynthesis in simple words')), 'simple');
});
