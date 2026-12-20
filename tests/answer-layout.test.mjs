import test from 'node:test';
import assert from 'node:assert/strict';
import {restructureReply,answerConfidence,enrichAnswer} from '../lib/pipeline/presentation.mjs';
await import('../public/scholi-answer.js');

const PLAIN='General knowledge: Photosynthesis is how plants make food from light.\n\nPlants take in carbon dioxide and water, and the process results in glucose and oxygen.\n\nFor example, a leaf in sunlight makes sugar.\n\nIt is important because almost all food chains begin with it.\n\nHowever, the rate can vary with light and temperature.\n\nSource: Clark et al. (2018).\n\nWant to explore leaves next?';

test('plain paragraphs are grouped into named sections without changing any text', () => {
  const out = restructureReply(PLAIN);
  assert.match(out, /^General knowledge: Photosynthesis is how plants/);
  for (const h of ['## How it works', '## Example', '## Why it matters', '## Limits and caveats']) assert.ok(out.includes(h), h);
  const strip = (t) => t.replace(/^## .*$/gm, '').replace(/\s+/g, ' ').trim();
  assert.equal(strip(out), strip(PLAIN));
});
test('Filipino replies get Filipino section titles', () => {
  const out = restructureReply('Pangkalahatang kaalaman: Ang ulan ay tubig.\n\nHalimbawa, bumabagsak ito sa bubong.\n\nMahalaga ito sa pananim.', true);
  assert.match(out, /## Halimbawa/); assert.match(out, /## Kahalagahan/);
});
test('already structured, tabular, listed or short replies are left alone', () => {
  assert.equal(restructureReply('Lead.\n\n## Part\nBody\n\nMore.'), null);
  assert.equal(restructureReply('Lead.\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\nMore.'), null);
  assert.equal(restructureReply('Lead.\n\n- one\n- two\n\nMore.'), null);
  assert.equal(restructureReply('One paragraph.\n\nTwo paragraphs.'), null);
});
test('a closing takeaway block stays after the sections', () => {
  const out = restructureReply(PLAIN + '\n\n> Plants turn light into food.');
  assert.ok(out.endsWith('> Plants turn light into food.'));
});
test('confidence reflects the sources actually present', () => {
  assert.equal(answerConfidence({ references: [{}, {}], status: 'Source-linked explanation' }).level, 'strong');
  assert.equal(answerConfidence({ references: [{}], status: 'x' }).level, 'moderate');
  assert.equal(answerConfidence({ references: [], status: 'Curated introductory lesson' }).level, 'moderate');
  assert.equal(answerConfidence({ references: [], status: 'General answer' }).level, 'general');
  assert.equal(answerConfidence({ references: [{}, {}], status: 'x · AI temporarily unavailable' }).level, 'limited');
  assert.match(answerConfidence({ references: [], learning: { language: 'filipino' } }).label, /Pangkalahatang/);
});
test('enrichAnswer adds layout and confidence to knowledge answers only', () => {
  const a = enrichAnswer({ text: 'What is photosynthesis?', reply: PLAIN, references: [], general: true, intent: { type: 'definition' } });
  assert.match(a.reply, /## Example/); assert.equal(a.confidence.level, 'general');
  const chat = enrichAnswer({ text: 'hi', reply: PLAIN, references: [], status: 'Conversational response' });
  assert.equal(chat.reply, PLAIN); assert.equal(chat.confidence, undefined);
  const cat = enrichAnswer({ text: 'find books', reply: PLAIN, references: [], intent: { type: 'catalog' } });
  assert.equal(cat.confidence, undefined);
});
test('the browser layout turns the new sections into numbered cards', () => {
  const html = globalThis.ScholiAnswer.render(restructureReply(PLAIN));
  assert.equal((html.match(/class="gk-card"/g) || []).length, 4);
  assert.match(html, /gk-summary/);
});
