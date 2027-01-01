import test from 'node:test';
import assert from 'node:assert/strict';
import {ask} from '../lib/pilot/ask.mjs';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {tutoringQuestion} from '../lib/pipeline/answer-policy.mjs';
import {plan} from '../lib/model-plan.mjs';
import {GENERAL_PROMPT} from '../lib/pipeline/general.mjs';
const options={answerFirst:true,autoLocal:true,tutorMode:true,generalKnowledge:true};
const direct='The explanation goes here with a concrete example.';
test('direct tutoring keeps supporting literature separate across question shapes',async()=>{
 for(const [text,tier] of [
  ['How does a refrigerator work? Support it with RRL and citations.','academic'],
  ['What are the types of energy with cited references?','academic'],
  ['What is the relationship between sleep and memory with RRL?','reasoning'],
  ['Similarities between whales and dolphins','reasoning'],
  ['Who invented the telephone?','routine'],['Why does it rain?','routine'],
  ['When did World War II end?','routine'],['Where is Manila?','routine'],
  ['What is photosynthesis? Include some RRL and APA references.','academic']
 ]){
  let calls=0,lookups=0;
  const result=await answerQuestion({text},{...options,retrieveFn:async()=>{lookups++;return {sources:[]}},
   ai:async(system,input,opts)=>{
    calls++;
    assert.equal(opts.task,'tutor');
    assert.doesNotMatch(input,/rrl|references/i);
    assert.equal(plan(system,[{role:'user',content:input}],opts,{OPENCHEAP_REQUEST_USD:'.1'})[0].tier,tier);
    return direct;
   }});
  assert.ok(result.general&&result.reply.includes(direct),text);
  assert.equal(calls,1);assert.equal(lookups,0);
 }
});
test('standalone research stays distinct from an explanation and its support',async()=>{
 for(const text of ['Add RRL','Write a literature review on sleep','Find studies on sleep','Give me references on sleep'])assert.equal(tutoringQuestion(text),null);
 assert.equal(tutoringQuestion('What are primary and secondary sources?'),'What are primary and secondary sources?');
 assert.match(GENERAL_PROMPT({text:'What is the relationship between X and Y?'}),/association/);
 let searches=0;
 await answerQuestion({text:'Find research papers on memory'},{...options,discoverResearchFn:async()=>{searches++;return {records:[]}}});
 assert.equal(searches,1);
});
test('homepage calls the configured OpenCheap tutor for an explanation with citations',async t=>{
 const prior=process.env;t.after(()=>{process.env=prior});
 process.env={...prior,SCHOLI_ROUTING_PROFILE:'multi',SCHOLI_AI_ORDER:'opencheap',OPENCHEAP_API_KEY:'fixture',OPENCHEAP_ACADEMIC_MODEL:'deepseek-v4.1-flash'};
 const requests=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  requests.push([String(url),JSON.parse(opts.body)]);
  return Response.json({choices:[{message:{content:direct}}]});
 });
 const r=await ask(new Request('https://chat.scholinexus.com/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:'How does photosynthesis work with RRL and references?'}]})}));
 const data=await r.json();
 assert.equal(requests.length,1);
 assert.match(requests[0][0],/opencheap/);
 assert.equal(requests[0][1].model,'deepseek-v4.1-flash');
 assert.ok(data.general&&data.reply.includes(direct));
 assert.equal(data.evidenceTopic,'How does photosynthesis work');
});
test('common formats and polite citation suffixes do not take over the query',()=>{
 for(const suffix of ['? With RRL and citations please',' with RRL and APA 7th edition references?','? Cite your sources.',' with references in APA format?',' with some RRL cited references to back it up']){
   assert.equal(tutoringQuestion('How does rain form'+suffix),'How does rain form');
 }
 assert.equal(tutoringQuestion('Give me 5 types of volcanoes'),'Give me 5 types of volcanoes');
});
test('a tutor failure preserves the reviewed answer without retrying as a review',async()=>{
 let calls=0;
 const r=await answerQuestion({text:'Who is the father of economics with RRL and citations?'},{...options,ai:async()=>{calls++;throw Error('offline')}});
 assert.equal(calls,1);
 assert.match(r.reply,/^Adam Smith/);
 assert.ok(r.references.length);
});
