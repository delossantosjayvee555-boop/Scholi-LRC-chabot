import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from '../lib/model-plan.mjs';
import {openCheapChat,nvidiaVision} from '../lib/ai.mjs';
const messages=content=>[{role:'user',content}];
const pick=(q,env={})=>plan('',messages(q),{},env)[0]?.model;
test('intent, grade, premium opt-in, documents and budget',()=>{
 assert.equal(pick('hello'),'llama-3.1-8b');
 assert.equal(pick('grade 4 solve fractions'),'deepseek-v4.1-flash');
 assert.equal(pick('solve equations'),'gpt-oss-120b');
 assert.equal(pick('solve equations',{OPENCHEAP_PRO_REVIEWED:'on'}),'deepseek-v4-pro');
 assert.equal(pick('formal proof'),'gpt-oss-120b');
 assert.equal(pick('x'.repeat(17000)),'kimi-k2.5');
 assert.equal(pick('literature review'),'deepseek-v4.1-flash');
 assert.equal(pick('literature review',{OPENCHEAP_PREMIUM:'on',OPENCHEAP_REQUEST_USD:'.02'}),'claude-sonnet-5');
 assert.equal(pick('hello',{OPENCHEAP_ROUTINE_MODEL:'unknown'}),'deepseek-v4.1-flash');
 for(const value of ['-1','0','NaN','Infinity'])assert.equal(pick('hello',{OPENCHEAP_REQUEST_USD:value}),undefined);
});
process.env.SCHOLI_ROUTING_PROFILE='multi';
process.env.OPENCHEAP_API_KEY='fixture';
for(const status of [404,429,503,402,401,'timeout'])test('fallback '+status,async t=>{
 const ids=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
  assert.equal(url,'https://api.opencheap.si/v1/chat/completions');
  const b=JSON.parse(opt.body);
  ids.push(b.model);
  assert.equal(b.provider.allow_price_fallover,false);
  if(ids.length===1){
   if(status==='timeout')throw new DOMException('timeout','TimeoutError');
   return new Response('hidden',{status});
  }
  return Response.json({choices:[{message:{content:'ok'}}]});
 });
 const answer=openCheapChat('',messages('hello'));
 if([401,402].includes(status)){await assert.rejects(answer,/Gateway request failed/);assert.equal(ids.length,1)}
 else{assert.equal(await answer,'ok');assert.deepEqual(ids,['llama-3.1-8b','deepseek-v4.1-flash'])}
});
test('inline vision only',async t=>{
 process.env.OPENCHEAP_VISION='on';
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
  assert.equal(JSON.parse(opt.body).model,'gemini-2.5-flash-lite');
  return Response.json({choices:[{message:{content:'red'}}]});
 });
 await assert.rejects(nvidiaVision('','','https://invalid.example'));
 assert.equal(await nvidiaVision('','','data:image/png;base64,AAAA'),'red');
});
