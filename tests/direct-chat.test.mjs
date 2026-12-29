import test from 'node:test';
import assert from 'node:assert/strict';
import {ask} from '../lib/pilot/ask.mjs';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {plan} from '../lib/model-plan.mjs';
import {GENERAL_PROMPT} from '../lib/pipeline/general.mjs';
import {asksForLiterature} from '../lib/pipeline/answer-policy.mjs';

const opts={autoLocal:true,tutorMode:true,generalKnowledge:true};
test('first message via the homepage handler is direct in both transports',async()=>{
 for(const accept of ['application/json','application/x-ndjson']){
  const r=await ask(new Request('https://chat.scholinexus.com/api/ask',{method:'POST',headers:{accept,'content-type':'application/json',origin:'https://chat.scholinexus.com'},body:JSON.stringify({messages:[{role:'user',content:'the father of economics'}]})}));
  assert.equal(r.status,200);
  const raw=JSON.parse((await r.text()).trim().split('\n').at(-1));
  const result=raw.answer||raw;
  assert.match(result.reply,/^Adam Smith/);
  assert.doesNotMatch(result.reply,/RRL|studies|related literature/i);
  assert.equal(result.suggestions.length,3);
 }
});
test('ordinary factual queries use one tutor request with no retrieval',async()=>{
 let calls=0,searches=0;
 const result=await answerQuestion({text:'Who discovered penicillin?'},{...opts,ai:async(s,q,o)=>{
  calls++;assert.equal(o.task,'tutor');return 'Alexander Fleming discovered penicillin in 1928.';
 },retrieveFn:async()=>{searches++;return {sources:[]}}});
 assert.equal(calls,1);assert.equal(searches,0);assert.ok(result.suggestions.length);
 assert.match(result.reply,/Fleming/);
});
test('explicit RRL is supplementary, and ordinary requests do not fetch studies',async()=>{
 let requests=0;
 const config={...opts,discoverResearchFn:async()=>{requests++;return {records:[]}},retrieveFn:async plan=>{assert.equal(plan.includeScholarship,true);return {sources:[]}}};
 const result=await answerQuestion({text:'Who is the father of economics with RRL?'},config);
 assert.match(result.reply,/^Adam Smith[\s\S]+## Supplementary RRL/);
 assert.equal(requests,1);
 await answerQuestion({text:'What is economics?'},config);
 assert.equal(requests,1);
 assert.equal(asksForLiterature('What is RRL?'),false);
 assert.equal(asksForLiterature('Explain gravity without RRL'),false);
 assert.equal(asksForLiterature('Find related studies on reading'),true);
});
test('OpenCheap tier uses current question, with structured output preserved',()=>{
 const classify=(content,system=GENERAL_PROMPT({}),task='tutor')=>plan(system,[{role:'user',content}],{task},{OPENCHEAP_REQUEST_USD:'0.003'})[0].tier;
 assert.equal(classify('Recent conversation: literature review\nLatest question: Who invented the telephone?'),'routine');
 assert.equal(classify('Explain photosynthesis'),'academic');
 assert.equal(classify('Solve the equation'),'reasoning');
 assert.equal(classify('What is gravity?','Write JSON','research'),'structured');
});
test('a follow-up can request RRL explicitly and a new question does not inherit that mode',async()=>{
 const history=[{role:'user',content:'the father of economics'},{role:'assistant',content:'Adam Smith is commonly called the father of modern economics.'}];
 const searches=[];
 const config={...opts,discoverResearchFn:async query=>{searches.push(query);return {records:[]}}};
 await answerQuestion({text:'Add RRL',history},config);
 assert.deepEqual(searches,['adam smith']);
 await answerQuestion({text:'Add RRL',history:[{role:'user',content:'my private information'}]},config);
 const next=await answerQuestion({text:'Who is the father of economics without RRL?',history:[...history,{role:'user',content:'Add RRL'}]},config);
 assert.match(next.reply,/^Adam Smith/);assert.equal(searches.length,1);
});

import {contextualMessages} from '../lib/pipeline/followup-context.mjs';
import {prepare} from '../lib/pipeline/answer.mjs';
test('ordinary multi-turn questions retain the person across the sliding history window',async()=>{
 const history=[{role:'user',content:'the father of economics'},{role:'assistant',content:'Adam Smith was a Scottish economist.'}];
 for(const text of ['When was he born?','What did he write?','Why?','Tell me more','What about his works?','What is his greatest contribution?']){
  const messages=contextualMessages([...history,{role:'user',content:text}],'',text);
  let input='',searches=0;
  const result=await answerQuestion({text,history:messages.slice(0,-1)},{...opts,ai:async(s,q)=>{input=q;return 'A contextual response.'},retrieveFn:async()=>{searches++;return {sources:[]}}});
  assert.equal(searches,0);assert.match(input,/Adam Smith/);assert.ok(input.endsWith(text));
  assert.equal(result.resolved.topic,'the father of economics');
  history.push({role:'user',content:text},{role:'assistant',content:result.reply});
 }
 assert.equal(prepare({text:'What is photosynthesis?',history}).resolved.resolved,false);
 assert.equal(contextualMessages([{role:'user',content:'What did she write?'}],'Jane Austen','What did she write?')[0].content,'Jane Austen');
});
test('regular questions can retrieve indexed scholarship again',async()=>{
 let scholarship=false;
 await answerQuestion({text:'What is economics?'},{...opts,retrieveFn:async p=>{scholarship=p.includeScholarship;return {sources:[]}}});
 assert.ok(scholarship);
});
