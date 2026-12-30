import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {contextualMessages,sessionWindow} from '../lib/pipeline/followup-context.mjs';
import {prepare} from '../lib/pipeline/answer.mjs';
import {plan} from '../lib/model-plan.mjs';
import {weights,qwen} from '../lib/allocation.mjs';
import {openCheapChat} from '../lib/ai.mjs';
const user=content=>({role:'user',content}),reply=content=>({role:'assistant',content});
const follow='Recent conversation:\n'+('user: Why?\nassistant: More information.\n').repeat(4)+'\nLatest question: Explain it';
test('bounded model history retains the subject and three recent follow-ups',()=>{
 const ctx={};runInNewContext(readFileSync('public/scholi-followup-context.js','utf8'),ctx);
 let h=[user('the father of economics'),reply('Adam Smith')];
 for(let n=0;n<100;n++){
  const t=[...h,user('Why?'),reply('Answer '+n+' '+ 'x'.repeat(1180))];
  h=sessionWindow(t);
  assert.ok(h.length<=16);
  assert.equal(JSON.stringify(ctx.ScholiFollowupContext.sessionWindow(t)),JSON.stringify(h));
 }
 const text='Tell me more';
 const input=[...h,user(text)];
 const out=contextualMessages(input,'',text);
 assert.equal(JSON.stringify(ctx.ScholiFollowupContext.contextualMessages(input,'',text)),JSON.stringify(out));
 assert.equal(out.length,9);
 assert.equal(out.at(-1).content,text);
 const p=prepare({text,history:out.slice(0,-1)});
 assert.equal(p.resolved.topic,'the father of economics');
 assert.match(p.history[1].content,/Adam Smith/);
 assert.match(p.history.at(-2).content,/Why/);
 assert.match(p.history.at(-1).content,/Answer 99/);
 assert.deepEqual(contextualMessages(input,'Water cycle',text),[user('Water cycle'),user(text)]);
 const next=contextualMessages([...h,user('What is gravity?'),reply('Gravity'),user('Why?')],'','Why?');
 assert.equal(next.length,3);
 assert.equal(sessionWindow([]).length,0);
});
test('Qwen fallback respects the cost cap, model type and opt outs',()=>{
 const routes=(content,env={},task='tutor')=>plan('school tutor',[user(content)],{task},env);
 assert.ok(!routes('What is gravity?').some(r=>r.model===qwen));
 assert.equal(routes(follow)[1].model,qwen);
 assert.ok(!routes(follow,{OPENCHEAP_QWEN:'off'}).some(r=>r.model===qwen));
 assert.equal(routes(follow,{SCHOLI_AI_FALLBACK:'off'}).length,1);
 assert.equal(routes(follow,{OPENCHEAP_REQUEST_USD:'0'}).length,0);
 assert.ok(!routes(follow,{},'vision').some(r=>r.model===qwen));
 const long=routes('A'.repeat(16300),{OPENCHEAP_REQUEST_USD:'.01'});
 assert.equal(long[0].model,'kimi-k2.5');assert.equal(long[1].model,qwen);
 assert.ok(long[0].reserve+long[1].reserve<=.01);
 assert.equal(Object.values(weights).reduce((a,b)=>a+b),100);
});
test('simulated OpenCheap retry preserves the exact input and sends the price guard',async t=>{
 const env={SCHOLI_ROUTING_PROFILE:'multi',OPENCHEAP_API_KEY:'fixture',SCHOLI_ALLOCATION:'off',SCHOLI_FREE_API_ONLY:'off'};
 const before={...process.env};
 t.after(()=>{for(const k of Object.keys(env))if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]});
 Object.assign(process.env,env);
 const calls=[];
 t.mock.method(global,'fetch',async(url,opts)=>{
  assert.equal(url,'https://api.opencheap.si/v1/chat/completions');
  calls.push(JSON.parse(opts.body));
  return calls.length===1?new Response(null,{status:503}):Response.json({choices:[{message:{content:'Answer'}}]});
 });
 assert.equal(await openCheapChat('tutor',[user(follow)],{task:'tutor'}),'Answer');
 assert.equal(calls[1].model,qwen);
 assert.deepEqual(calls[0].messages,calls[1].messages);
 assert.equal(calls[1].provider.allow_price_fallover,false);
 assert.equal(calls[1].provider.max_price.input,.063);
 process.env.SCHOLI_FREE_API_ONLY='on';
 await assert.rejects(openCheapChat('tutor',[user(follow)],{task:'tutor'}),/disabled/i);
 assert.equal(calls.length,2);
});
