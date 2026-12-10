import test from 'node:test';
import assert from 'node:assert/strict';
import {contextualFollowUp,contextualMessages} from '../lib/pipeline/followup-context.mjs';
import {resolveFollowUp} from '../lib/pipeline/intent.mjs';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import '../public/scholi-home-retrieval.js';
const history=[{role:'user',content:'Photosynthesis'}];
test('contextual requests retain topic; new named subjects do not',()=>{
 for(const q of ['Why?','Examples?','Give me the references','Show me a concept map','What are its limitations?','How does it work?','Bakit ito mahalaga?']){
  assert.ok(contextualFollowUp(q),q);assert.equal(resolveFollowUp(q,history).topic,'Photosynthesis',q);
 }
 for(const q of ['What is gravity?','Give me examples of fractions','Explain the water cycle'])assert.equal(contextualFollowUp(q),false,q);
 assert.deepEqual(contextualMessages([{role:'user',content:'Why?'}],'Photosynthesis','Why?'),[...history,{role:'user',content:'Why?'}]);
});
test('reviewed lesson examples and references can be answered without paid AI or live lookup',async()=>{
 for(const q of ['Give me an example','Give me the references','Show me a concept map']){
  const topic=q==='Give me an example'?'Explain fractions':'Photosynthesis';
  const r=await answerQuestion({text:q,history:[{role:'user',content:topic}]},{autoLocal:true,retrieveFn:async()=>{throw Error('unexpected retrieval')}});
  assert.ok(r.references.length,q);assert.match(r.reply,q==='Give me an example'?/fraction/i:/photosynthesis/i);assert.equal(r.resolved.topic,topic);
 }
});
test('offline followups label reviewed background instead of pretending to verify a new answer',async()=>{
 const engine=globalThis.ScholiHomeRetrieval.create({lesson:q=>q==='Photosynthesis'?{reply:'Reviewed background',references:[{}],lessonTitle:q}:null,search:async()=>({})});
 const p={mode:'normal',original:'Why?',query:'Why?',contextTopic:'Photosynthesis'};
 assert.equal(await engine.localResult(p),null);
 assert.match((await engine.localResult(p,{online:false})).reply,/cannot verify this specific follow-up/);
});

test('image follow-ups retain the reviewed topic without leaking stale conversation',()=>{
 const messages=[{role:'user',content:'Unrelated earlier query'},{role:'assistant',content:'Earlier answer'},{role:'user',content:'Show me a photo of it'}];
 for(const q of ['Show me a photo of it','Give me images of this','Create a chart of it']){
  assert.ok(contextualFollowUp(q),q);
  assert.equal(resolveFollowUp(q,history).topic,'Photosynthesis',q);
 }
 assert.deepEqual(contextualMessages(messages,'Photosynthesis','Show me a photo of it'),[...history,messages.at(-1)]);
 assert.deepEqual(contextualMessages([...messages,{role:'user',content:'Explain gravity'}],'Photosynthesis','Explain gravity'),[{role:'user',content:'Explain gravity'}]);
 assert.equal(contextualFollowUp('Show me images of volcanoes'),false);
});
