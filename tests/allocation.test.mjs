import test from 'node:test';
import assert from 'node:assert/strict';
import {weights,policy,report,reserve} from '../lib/allocation.mjs';
import {plan} from '../lib/model-plan.mjs';
import {openCheapChat} from '../lib/ai.mjs';
test('Manila boundaries and targets',()=>{
 assert.equal(policy(Date.parse('2026-02-28T16:00Z')).month,'2026-03');
 assert.equal(Object.values(weights).reduce((a,b)=>a+b),100);
});
test('unauthenticated report never reads storage',async()=>{
 assert.equal((await report(new Request('https://example.org'))).status,403);
});
test('meter failure prevents paid inference',async t=>{
 Object.assign(process.env,{SCHOLI_ALLOCATION:'on',SCHOLI_ROUTING_PROFILE:'multi',OPENCHEAP_API_KEY:'fixture',UPSTASH_REDIS_REST_URL:'https://meter.example'});
 const f=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}));
 await assert.rejects(openCheapChat('',[{role:'user',content:'hi'}]),{status:402});
 assert.equal(f.mock.calls.length,1);
 assert.equal(f.mock.calls[0].arguments[0],'https://meter.example');
});
test('hold excludes text and settlement contains only cost',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{calls.push(opt.body);return Response.json({result:1})});
 const hold=await reserve(plan('',[{role:'user',content:'private student text'}]));
 await hold.settle(.000001);
 assert.equal(calls.length,2);
 assert.ok(!calls.join('').includes('private student'));
});
test('invalid amounts leave the reservation intact and missing holds are flagged',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async(_,opts)=>Response.json({result:JSON.parse(opts.body)[1].includes('HDEL')?0:1}));
 const hold=await reserve(plan('',[{role:'user',content:'hello'}]));
 for(const n of [-1,Infinity,NaN,'2'])await assert.rejects(hold.settle(n),/Invalid settlement/);
 assert.equal(mock.mock.calls.length,1);
 await assert.rejects(hold.settle(.000001),/Missing reservation/);
});
