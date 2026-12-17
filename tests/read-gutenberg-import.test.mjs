import test from 'node:test';import assert from 'node:assert/strict';import {importRows,parseCSV} from '../scripts/import-gutenberg-catalog.mjs';
test('CSV quotes and newlines',()=>assert.deepEqual(parseCSV('a,b\n"x,y","z\nq"'),[['a','b'],['x,y','z\nq']]));
test('metadata import deduplicates, skips non-text media and keeps unreviewed titles unrated',()=>{
  const csv='Text#,Type,Title,Authors,Language,Subjects\n1,Text,Example,Author,en,Fiction\n2,Text,Example,Author,en,Fiction\n3,Sound,Audio,Author,en,Fiction';
  const works=importRows(csv);
  assert.equal(works.length,1);assert.equal(works[0].sourceId,'1');
  assert.equal(works[0].rating,'unrated');assert.equal(works[0].access,'official-link');
  assert.deepEqual(importRows(csv).map(w=>w.id),works.map(w=>w.id),'import is deterministic');
});
test('unterminated CSV fields and missing columns are rejected',()=>{assert.throws(()=>parseCSV('a,"b'));assert.throws(()=>importRows('Text#,Title\n1,x'),/Missing column/);});
