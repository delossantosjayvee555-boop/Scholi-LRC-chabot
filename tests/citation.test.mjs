import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { __test } from '../api/academic.mjs';
const html = readFileSync(new URL('../public/academic.html', import.meta.url), 'utf8');
const src = html.split('/*CIT-START*/')[1].split('/*CIT-END*/')[0];
const parse = new Function(src + '; return parseCitationText;')();

test('plain-text citation with "and" authors, labelled volume/issue/pages and DOI', () => {
  const p = parse('John Smith and Maria Cruz. 2022. The effects of parental involvement on student academic performance. Journal of Educational Research, Volume 15, Issue 2, pages 45-60. https://doi.org/10.1234/example');
  assert.deepEqual(p.authors, [{ family: 'Smith', given: 'John' }, { family: 'Cruz', given: 'Maria' }]);
  assert.equal(p.year, '2022'); assert.equal(p.journal, 'Journal of Educational Research');
  assert.equal(p.volume, '15'); assert.equal(p.issue, '2'); assert.equal(p.pages, '45\u201360'); assert.equal(p.doi, '10.1234/example');
  assert.equal(p.title, 'The effects of parental involvement on student academic performance');
});
test('already-APA style author list and 15(2) volume/issue', () => {
  const p = parse('Smith, J., Cruz, M., & Reyes, A. B. (2021). Reading habits. Philippine Journal of Education, 8(1), 1-15.');
  assert.equal(p.authors.length, 3); assert.deepEqual(p.authors[2], { family: 'Reyes', given: 'A. B.' });
  assert.equal(p.volume, '8'); assert.equal(p.issue, '1'); assert.equal(p.pages, '1\u201315');
});
test('end-to-end: parsed citation formats to APA 7 with italic journal+volume and en dash', () => {
  const p = parse('John Smith and Maria Cruz. 2022. The effects of parental involvement on student academic performance. Journal of Educational Research, Volume 15, Issue 2, pages 45-60. https://doi.org/10.1234/example');
  assert.equal(__test.apaReference(p), 'Smith, J., & Cruz, M. (2022). The effects of parental involvement on student academic performance. *Journal of Educational Research, 15*(2), 45\u201360. https://doi.org/10.1234/example');
});
test('text without a year does not crash and keeps the text as title', () => {
  const p = parse('just some words'); assert.equal(p.title, 'just some words'); assert.equal(p.year, '');
});
