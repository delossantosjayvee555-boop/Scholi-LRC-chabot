import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,answerQuestion} from '../lib/pipeline/answer.mjs';
import {GENERAL_PROMPT} from '../lib/pipeline/general.mjs';
import {wantsEnrichment} from '../lib/pipeline/enrich.mjs';
const history=[{role:'user',content:'What is photosynthesis?'},{role:'assistant',content:'How plants make food.'}];
test('explanations ask for supporting details and WH answers',()=>{
  const p=prepare({text:'Explain how volcanoes erupt'});
  assert.equal(wantsEnrichment(p),true);
  assert.match(GENERAL_PROMPT(p),/Supporting details[\s\S]*WH questions answered/);
});
test('short or fixed-format requests stay as asked',()=>{
  for(const text of ['Briefly, what is gravity?','Give 3 examples of mammals','True or false: the Sun is a planet'])
    assert.doesNotMatch(GENERAL_PROMPT(prepare({text})),/## Supporting details/,text);
});
test('elliptical follow-ups keep the topic',()=>{
  for(const text of ['where?','and at night?','what about in cacti?','saan ito nangyayari?','give me the WH questions'])
    assert.equal(prepare({text,history}).resolved.topic,'What is photosynthesis',text);
});
test('a new subject is not treated as a follow-up',()=>{
  for(const text of ['What is a black hole?','how about respiration'])
    assert.equal(!!prepare({text,history}).resolved.resolved,false,text);
});

import {buildPrompt} from '../lib/study-chat.mjs';
test('study answers add labelled general knowledge; question sets stay document-only',()=>{
  const body={question:'why?',passages:[{id:1,file:'a',at:'p. 1',text:'Plants need light.'}]};
  assert.match(buildPrompt(body).system,/## General knowledge[\s\S]*## WH questions answered/);
  assert.match(buildPrompt({...body,task:'questions'}).system,/Use ONLY the numbered passages/);
});
test('study enrichment preserves redaction and anonymous source labels',()=>{
 const {input}=buildPrompt({question:'Explain 1234567',history:[{content:'reader@example.org'}],passages:[{file:'private.pdf',text:'Plants need light. test@example.com'}]});
 assert.doesNotMatch(input,/1234567|@|private\.pdf/);
 assert.match(input,/Plants need light/);
});
test('short follow-ups send the original topic to the adaptive tutor once',async()=>{
 for(const text of ['where?','and at night?','saan ito nangyayari?']){
  const calls=[];
  await answerQuestion({text,history},{autoLocal:true,generalKnowledge:true,tutorMode:true,
   ai:async(system,input,options)=>{calls.push([options.task,/photosynthesis/i.test(input),input.includes(text)]);return 'Photosynthesis happens in chloroplasts.'},
   retrieveFn:async()=>({sources:[]})});
  assert.deepEqual(calls,[['tutor',true,true]],text);
 }
});
