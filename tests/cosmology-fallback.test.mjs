import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,searchPlan} from '../lib/pipeline/answer.mjs';
const question='what is universe before bigbang theory happened?';
test('homepage exact reported query gets sourced local explanation without network or paid AI',async()=>{
 const r=await answerQuestion({text:question},{autoLocal:true,ai:async()=>assert.fail('AI invoked'),retrieveFn:async()=>assert.fail('network invoked')});
 assert.match(r.reply,/Scientists do not yet know/);assert.equal(r.references.length,2);assert.ok(r.references.every(x=>x.url.startsWith('https://science.nasa.gov/')));
 assert.match(r.status,/Curated educational/);assert.ok(r.suggestions.some(x=>/inflation/i.test(x)));
});
test('same question works without auto local when provider returns 402',async()=>{
 const r=await answerQuestion({text:question},{retrieveFn:async()=>({sources:[{id:'S1',type:'educational',title:'Big Bang theory',text:'The Big Bang theory describes the expansion of the early universe.',url:'https://example.org/cosmos'}]}),ai:async()=>{throw Object.assign(Error('payment'),{status:402})}});
 assert.match(r.reply,/Scientists do not yet know/);
});
test('temporal search isolates the event and retains full scholarly keywords',()=>{
 const p=searchPlan('What happened before the Philippine Revolution occurred?');
 assert.deepEqual(p.topics,['philippine revolution']);assert.match(p.scholar,/before/);
});
test('temporal excerpts do not pass off an unrelated event description as the answer',async()=>{
 const r=await answerQuestion({text:'What happened before the French Revolution?'},{useClassroom:false,retrieveFn:async()=>({sources:[{id:'S1',type:'educational',title:'French Revolution',text:'The French Revolution transformed French political institutions during the late eighteenth century.',url:'https://example.org/history'}]})});
 assert.equal(r.references.length,0);
});
