import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDocument,findPassages,MAX_BYTES,MAX_CHARS,MAX_PAGES} from '../public/scholi-document-core.mjs';
import {noteGroups,relations,studyCards} from '../public/study-practice.mjs';
import {createReader} from '../public/study-reader.mjs';

test('late pages and text beyond the old limits remain searchable',async()=>{
 assert.equal(MAX_BYTES,20*1024*1024);
 assert.equal(MAX_PAGES,300);
 const doc=makeDocument(Array.from({length:275},(_,i)=>({page:i+1,text:i===274?'The methodology used interviews.':'background '.repeat(100)})));
 assert.equal(findPassages(doc,'methods')[0].locator,'Page 275');
 const reader=createReader();
 const result=await reader.read(new File(['a'.repeat(6*1024*1024)],'large.txt'));
 assert.equal(result.parts[0].text.length,MAX_CHARS);
 assert.ok(result.truncated);
 await assert.rejects(reader.read({size:MAX_BYTES+1}),/exceeds/);
 reader.close();
});
test('context ranking prefers phrases and keeps independent documents separate',()=>{
 const a=makeDocument([{text:'School settings and other effects of attendance.\n\nSchool attendance and learning.'}]);
 const b=makeDocument([{text:'Outcomes include higher reading scores.'}]);
 assert.equal(findPassages(a,'school attendance')[0].locator,'Paragraph 2');
 assert.equal(findPassages(b,'findings')[0].text,b.passages[0].text);
 assert.deepEqual(findPassages(a,'findings'),[]);
 assert.deepEqual(findPassages(b,'attendance'),[]);
});
test('practice and relationships retain evidence from multiple sources',()=>{
 const rows=[{s:'Photosynthesis requires sunlight for plant growth.',at:'p. 3',d:{name:'first'}},
  {s:'Findings showed an increase in oxygen production.',at:'p. 7',d:{name:'second'}}];
 assert.equal(noteGroups(rows).get('Findings')[0].at,'p. 7');
 assert.match(relations(rows)[0].label,/Photosynthesis → requires → sunlight/);
 const cards=studyCards([[rows[0]],[rows[1]]],2,s=>s.toLowerCase().match(/[a-z]+/g));
 assert.deepEqual(cards.map(x=>x.d.name),['first','second']);
 assert.ok(cards.every(x=>x.q.includes('_____')&&!x.q.toLowerCase().includes(x.w)));
});
