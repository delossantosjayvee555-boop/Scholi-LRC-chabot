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
  assert.match(h, /<h3 class="gk-title" role="heading" aria-level="2">Overview<\/h3>/); assert.match(h, /<li>Happens in the <strong>chloroplasts<\/strong><\/li>/);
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
  assert.match(h, /<h3 class="gk-title" role="heading" aria-level="2">Overview<\/h3>/);
});
test('HTML and unsafe links are not executed', () => {
  const h = A.render('General knowledge: <img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](https://x.test/"onmouseover="y)\n\n## T\n- <script>alert(1)</script>');
  assert.ok(!h.includes('<img')); assert.ok(!h.includes('<script')); assert.ok(!h.includes('href="javascript')); assert.ok(!/"onmouseover="/.test(h));
});
test('links and emails are linked once', () => {
  const h = A.render('## Contact\n- Email gslibrary@ssam.edu.ph or visit https://example.org/page.');
  assert.equal((h.match(/<a /g) || []).length, 2); assert.match(h, /href="mailto:gslibrary@ssam\.edu\.ph"/);
});
test('each answer type gets its own label and theme', () => {
  const t = (label, cls) => { const h = A.render(label + ' Short answer.\n\n## One\n- a'); assert.ok(A.wants(label + ' x')); assert.match(h, new RegExp('class="gk ' + cls + '"')); };
  t('Library guide:', 'gk-guide'); t('Policy:', 'gk-policy'); t('Reading list:', 'gk-list'); t('Book picks:', 'gk-picks'); t('General knowledge:', 'gk-general');
  assert.match(A.render('Policy: Books are borrowed for a week.\n\n## Rules\n- a'), /gk-badge"><i><\/i>Policy</);
});
test('Filipino labels work and a label needs a colon', () => {
  assert.match(A.render('Patakaran: Hiram ng aklat.\n\n## Mga tuntunin\n- isa'), /gk-badge"><i><\/i>Patakaran</);
  assert.ok(!A.wants('Policy on donations is simple.'));
  assert.ok(!A.wants('Ang aklatan ay bukas Lunes hanggang Biyernes.'));
});
test('book picks keep bold titles and source lines', () => {
  const h = A.render('Book picks: Here are titles listed in our collection.\n\n## Animals\n- **Wild Cats** - big cats for curious readers\n\nSource: Acquisition list');
  assert.match(h, /<li><strong>Wild Cats<\/strong> - big cats/); assert.match(h, /<span class="src">Source: Acquisition list<\/span>/);
});
test('a closing question after the last list sits below the cards', () => {
  const h = A.render('Library guide: Borrow with your ID.\n\n## Steps\n1. Pick a book\n2. Visit the desk\n\nWould you like to reserve a book?');
  assert.match(h, /<\/section><div class="gk-follow"><p>Would you like to reserve a book\?<\/p>/);
});
