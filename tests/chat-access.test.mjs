import test from 'node:test';
import assert from 'node:assert/strict';
import {POST} from '../api/gateway.mjs';
import {account,guardChat} from '../lib/chat-access.mjs';
import {chatHeaders} from './chat-fixture.mjs';
const req=(path,body={},headers={})=>new Request('https://example.test/api/'+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('chat, research and legacy chat require a verified session',async()=>{
 for(const path of ['ask','deep-research','chat','gateway?__p=ask','gateway?__p=chat'])assert.equal((await POST(req(path))).status,401,path);
});
test('account consent, cross-site protection and owner restriction',async t=>{
 const headers=chatHeaders(t);
 assert.equal((await account(req('chat/account',{action:'send',email:'reader@example.org'}))).status,400);
 assert.equal((await account(req('chat/account',{action:'report'},headers))).status,403);
 assert.equal((await guardChat(req('ask',{},{...headers,origin:'https://other.test'}))).status,403);
 assert.equal(await guardChat(req('ask',{},headers)),null);
 const res=await account(req('chat/account',{action:'logout'},headers));
 assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Lax; Max-Age=0/);
});
test('verification sets an opaque cookie, usage excludes messages, logout revokes it',async t=>{
 process.env.UPSTASH_REDIS_REST_URL='https://redis.invalid';
 process.env.UPSTASH_REDIS_REST_TOKEN='fixture';
 let session;
 const email='reader@example.org';
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url==='https://scholinexus.com/api/platform'){
   const {action}=JSON.parse(options.body);
   return Response.json(action==='verifyIndividual'?{ok:true,token:'personal_'+'e'.repeat(64)}:{ok:true});
  }
  assert.equal(url,'https://redis.invalid/multi-exec');
  assert.doesNotMatch(options.body,/private question/);
  return Response.json(JSON.parse(options.body).map(([cmd,key,v])=>{
   if(cmd==='SET')session=[key,v];
   if(cmd==='DEL'&&key===session[0])session=null;
   return {result:cmd==='GET'?(session?.[0]===key?session[1]:null):1};
  }));
 });
 const result=await account(req('chat/account',{action:'verify',email,accepted:true,code:'123456'}));
 assert.equal(result.status,200);
 const cookie=result.headers.get('set-cookie').split(';')[0];
 assert.match(cookie,/^__Host-scholi-chat=[a-f0-9]{64}$/);
 const prompt=req('ask',{text:'private question'},{cookie});
 assert.equal(await guardChat(prompt),null);
 await account(req('chat/account',{action:'logout'},{cookie}));
 assert.equal((await guardChat(prompt)).status,401);
});
test('owner link alone grants nothing and owner chat never debits individual usage',async t=>{
 const headers={'x-scholi-view':'owner'};
 assert.equal((await guardChat(req('ask',{},headers))).status,401);
 let valid=true;
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  assert.equal(url,'https://scholinexus.com/api/platform');
  const b=JSON.parse(o.body);
  assert.equal(b.action,'checkOwnerPass');
  return Response.json({ok:valid,valid,ttl:60,session:'b'.repeat(64)});
 });
 const r=await account(req('chat/account',{action:'launch',pass:'a'.repeat(64)},headers));
 headers.cookie=r.headers.get('set-cookie').split(';')[0];
 assert.equal(await guardChat(req('ask',{},headers)),null);
 valid=false;
 assert.equal((await guardChat(req('ask',{},headers))).status,401);
});
