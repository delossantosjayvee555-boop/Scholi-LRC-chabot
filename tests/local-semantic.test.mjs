import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/scholi-semantic.js';
const {discover}=globalThis.ScholiSemantic;
const records=[{id:'a',title:'Reading comprehension among Grade 6 learners',venue:'Education Journal'},{id:'b',title:'Reading literacy and education',venue:'School Journal'},{id:'c',title:'Climate change in agriculture',venue:'Science'},{id:'d',title:'Global warming',venue:'Science'}];
test('controlled bilingual phrase matching preserves every residual term',()=>{
 assert.equal(discover(records,'pag-unawa sa binasa').matches[0].record.id,'a');
 assert.equal(discover(records,'pag-unawa sa binasa Grade 6').matches[0].record.id,'a');
 assert.equal(discover(records,'pag-unawa sa binasa unrelated').matches.length,0);
 assert.equal(discover(records,'reading comprehension and climate change').matches.length,0);
});
test('related concepts never count as equivalent or evidence',()=>{
 const r=discover(records,'pagbabago ng klima');
 assert.deepEqual(r.matches.map(x=>x.record.id),['c']);
 assert.ok(r.relationships.some(x=>x.to==='Global warming'));
 assert.equal(discover(records,'global warming').matches[0].record.id,'d');
});
test('empty and unknown queries do not surface arbitrary matches',()=>{
 assert.equal(discover(records,'the and').matches.length,0);
 assert.equal(discover(records,'unknown').matches.length,0);
});
