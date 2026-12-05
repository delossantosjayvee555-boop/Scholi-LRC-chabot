import test from 'node:test';
import assert from 'node:assert/strict';
await import('../public/scholi-answer.js');
const A = globalThis.ScholiAnswer;
const SAMPLE = 'General knowledge: Photosynthesis is how plants make food from sunlight.\n\n## Overview\n- Happens in the **chloroplasts**\n- Needs light, water and carbon dioxide\n\n## Inputs and Outputs\n| Input | Output |\n|---|---|\n| Water | Oxygen |\n\n## How It Works\n1. Leaves absorb light\n2. Sugar is made\n\n> **Key takeaway:** Plants turn light into food.\n\nWould you like me to find books about plants?';
test('general knowledge answers use the card layout', () => {
  assert.ok(A.wants(SAMPLE));
  const h = A.render(SAMPLE);
  assert.match(h, /class="gk-badge"/); assert.match(h, /class="gk-summary">Photosynthesis is how plants/);
  assert.equal((h.match(/class="gk-card"/g) || []).length, 3);
  assert.match(h, /<h3 class="gk-title">Overview<\/h3>/); assert.match(h, /<li>Happens in the <strong>chloroplasts<\/strong><\/li>/);
  assert.match(h, /class="gk-table"/); assert.match(h, /<ol>/);
  assert.match(h, /class="gk-take"><span>Key takeaway<\/span><p>Plants turn light into food\.<\/p>/);
  assert.match(h, /class="gk-follow"><p>Would you like me to find books/);
  assert.ok(!h.includes('General knowledge:'));
});
test('ordinary library replies keep the old layout', () => {
  assert.ok(!A.wants('The library is open Monday to Friday, 7:00 AM to 4:30 PM.'));
  assert.ok(!A.wants('- one\n- two'));
});
test('bold-only lines work as category headings', () => {
  const h = A.render('General knowledge: Rain is water falling from clouds.\n\n**Overview**\n- Part of the water cycle');
  assert.match(h, /<h3 class="gk-title">Overview<\/h3>/);
});
test('HTML and unsafe links are not executed', () => {
  const h = A.render('General knowledge: <img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](https://x.test/"onmouseover="y)\n\n## T\n- <script>alert(1)</script>');
  assert.ok(!h.includes('<img')); assert.ok(!h.includes('<script')); assert.ok(!h.includes('href="javascript')); assert.ok(!/"onmouseover="/.test(h));
});
test('links and emails are linked once', () => {
  const h = A.render('## Contact\n- Email gslibrary@ssam.edu.ph or visit https://example.org/page.');
  assert.equal((h.match(/<a /g) || []).length, 2); assert.match(h, /href="mailto:gslibrary@ssam\.edu\.ph"/);
});
