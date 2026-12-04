import test from 'node:test';
import assert from 'node:assert/strict';
await import('../public/scholi-render.js');
const R = globalThis.ScholiRender;
test('sections, lists and tables are formatted', () => {
  const h = R.markdown('## Key ideas\n- **Rain** falls\n\n| A | B |\n|---|---|\n| 1 | 2 |');
  assert.match(h, /<h3>Key ideas<\/h3>/); assert.match(h, /<li><strong>Rain<\/strong> falls<\/li>/); assert.match(h, /<td>2<\/td>/);
});
test('HTML and script links are not executed', () => {
  const h = R.markdown('<img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](https://x.test/"onmouseover="y)');
  assert.ok(!h.includes('<img')); assert.ok(!h.includes('href="javascript')); assert.ok(!h.includes('"onmouseover='));
});
test('indexing tolerates missing fields', () => assert.match(R.indexing({ possible_ddc: '551.48' }, 'n'), /class="on"><b>500/));
