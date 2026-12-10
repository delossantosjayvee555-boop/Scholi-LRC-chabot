import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {composeLocal,questionFacets} from '../lib/pipeline/local-composer.mjs';
const source=(text,title='Urban flooding')=>({id:'S1',title,text,type:'educational',provider:'Example institution',url:'https://example.org/lesson'});
const fixtures=[
 ['Why does urban flooding occur?','Urban flooding occurs because heavy rainfall overwhelms drainage systems.','cause'],
 ['How does urban flooding develop?','Urban flooding develops when rainfall exceeds the capacity of drainage systems.','mechanism'],
 ['Where does urban flooding occur?','Urban flooding occurs in low-lying areas with limited drainage capacity.','place'],
 ['When did urban flooding occur?','Urban flooding affected the district in September 2020 after heavy rainfall.','time'],
 ['Who developed urban flooding models?','Researchers at the university developed urban flooding models for regional planning.','person'],
 ['How can we reduce urban flooding?','Urban flooding can be reduced by maintaining drainage channels and improving water retention.','action'],
 ['What is urban flooding?','Urban flooding is the accumulation of water in built-up areas.','definition']
];
for(const [q,t,f] of fixtures)test('local '+f+' evidence is attributed',()=>{
 const r=composeLocal({text:q,resolved:{text:q},intent:{type:'explanation'}},[source(t)],{topics:['urban flooding'],scholar:'urban flooding'});
 assert.ok(r,q);assert.equal(r.claims[0].quote,t);assert.equal(r.references.length,1);assert.match(r.status,/Local evidence/);
});
test('multi-part question reports missing evidence instead of fabricating an answer',()=>{
 const q='Why does urban flooding occur and how can we reduce it?';
 assert.deepEqual(questionFacets(q),['cause','action']);
 const r=composeLocal({text:q,resolved:{text:q}},[source(fixtures[0][1])],{topics:['urban flooding'],scholar:'urban flooding'});
 assert.match(r.reply,/Evidence gaps/);assert.match(r.reply,/evidence-based options/i);
});
test('irrelevant metadata or unsuitable reference cannot become citations',()=>{
 const p={text:'Why does urban flooding occur?',resolved:{}};
 assert.equal(composeLocal(p,[source('The history of music is studied by researchers around the world.')],{topics:['urban flooding']}),null);
 assert.equal(composeLocal(p,[{...source(fixtures[0][1]),type:'scholarly'}],{topics:['urban flooding']}),null);
});
test('homepage pipeline composes external passages after payment failure',async()=>{
 const r=await answerQuestion({text:'Why does urban flooding occur?'},{autoLocal:true,useClassroom:false,retrieveFn:async()=>({sources:[source(fixtures[0][1])]}),ai:async()=>{throw Object.assign(Error('payment'),{status:402})}});
 assert.match(r.status,/Local evidence composition/);assert.match(r.status,/402/);assert.equal(r.references.length,1);
});
test('homepage no-provider mode composes multiple evidence categories',async()=>{
 const q='Why does urban flooding occur and how can we reduce it?';
 const r=await answerQuestion({text:q},{autoLocal:true,useClassroom:false,retrieveFn:async()=>({sources:[source(fixtures[0][1]+' '+fixtures[5][1])],failed:[]})});
 assert.match(r.status,/Local evidence composition/);assert.match(r.reply,/Applying the evidence/);
 assert.equal(r.localCoverage.covered,2);assert.equal(r.references.length,1);
});
test('sufficient evidence bypasses a configured paid model',async()=>{
 const r=await answerQuestion({text:'Why does urban flooding occur?'},{autoLocal:true,useClassroom:false,retrieveFn:async()=>({sources:[source(fixtures[0][1]+' Urban flooding is caused by impermeable surfaces that prevent rainfall from entering the soil.')]}),ai:async()=>assert.fail('paid model must not be called')});
 assert.match(r.status,/Local evidence composition/);assert.equal(r.claims.length,2);
});
test('quantity question uses the exact source measurement',()=>{
 const q='How many residents experienced urban flooding?';
 const r=composeLocal({text:q,resolved:{}},[source('Urban flooding affected 120 residents in the surveyed district.')],{topics:['urban flooding']});
 assert.match(r.reply,/120 residents/);assert.equal(r.localCoverage.covered,1);
});
