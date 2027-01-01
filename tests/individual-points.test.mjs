import test from 'node:test';
import assert from 'node:assert/strict';
import {account,guardChat} from '../lib/chat-access.mjs';
import {resolveEntitlement} from '../lib/entitlements.mjs';
import {authorizeRoute} from '../lib/feature-routes.mjs';

test('personal limits, live plan changes and checkout are account-bound',async t=>{
 const old=process.env;
 process.env={...old,SCHOLI_INDIVIDUAL_PLANS:'on',SCHOLI_CHAT_PASSWORD_AUTH:'on',SCHOLI_PHASE9_PLATFORM:'off',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 t.after(()=>process.env=old);
 let plan='free',school='',amount=29900,mode='test',debit=[],orders=[],result=1;
 const req=(body={},path='/api/chat/account')=>new Request('https://chat.scholinexus.com'+path,{method:'POST',headers:{cookie:'__Host-scholi-chat='+'a'.repeat(64),'content-type':'application/json'},body:JSON.stringify(body)});
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(String(url).startsWith('https://script.google.com/'))return Response.json({open:true});
  const b=JSON.parse(o.body);
  if(url==='https://redis.invalid/multi-exec')return Response.json(b.map(c=>{
   if(c[0]==='GET')return {result:c[1].endsWith(':platform')?JSON.stringify({token:'personal_'+'e'.repeat(64),school}):'reader@example.org'};
   if(c[0]==='EVAL'){debit.push([c[6],c[10]]);return {result}}
   return {result:['0','',null,'0',null,'0']};
  }));
  if(b.action==='chatEntitlement')return Response.json({ok:true,entitlement:resolveEntitlement({plan})});
  if(b.action==='schools')return Response.json({schools:[{account_kind:'individual',enabled:true,slug:'p-verified'}]});
  if(b.action==='billing')return Response.json({enabled:true,mode,plans:{plus_month:{amount_minor:amount}}});
  orders.push(b);return Response.json({checkoutUrl:'https://script.google.com/macros/s/ABCDEFGHIJKLMNOPQRSTUVW/exec#ticket=abc.'+'a'.repeat(64)+''});
 });
 assert.equal(await guardChat(req()),null);
 assert.equal((await guardChat(req(),'deep_research')).status,403);
 result=-1;
 const denied=await guardChat(req());
 assert.equal(denied.status,429);assert.equal(denied.headers.get('x-scholi-quota'),'upgrade');
 const buy=()=>account(req({action:'individualCheckout',school:'untrusted',expectedAmount:29900}));
 assert.equal((await buy()).status,503);
 mode='live';amount=39900;
 assert.equal((await buy()).status,503);
 amount=29900;assert.equal((await buy()).status,200);
 plan='individual';result=1;
 assert.equal((await buy()).status,409);
 assert.equal(await guardChat(req(),'deep_research'),null);
 assert.equal(await authorizeRoute(req({action:'matrix'},'/api/tools')),null);
 assert.deepEqual(debit,[[30,3],[30,3],[100,15],[100,6]]);
 school='school-a';assert.equal((await buy()).status,403);
 assert.deepEqual(orders,[{action:'checkout',school:'p-verified',product:'plus_month',expectedAmount:29900,provider:'qrph'}]);
});
