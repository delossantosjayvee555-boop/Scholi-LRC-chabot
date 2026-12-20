import test from 'node:test';
import assert from 'node:assert/strict';
import {account,guardChat} from '../lib/chat-access.mjs';
const email='reader@example.org',password='correct-password-123';
const R=(body,cookie='')=>new Request('https://example.test/api/chat/account',{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie},...(body?{body:JSON.stringify(body)}:{})});
test('one-time registration, password login, school re-entry and logout retain a single account and never store credentials',async t=>{
 const old=process.env;process.env={...old,SCHOLI_CHAT_PASSWORD_AUTH:'on',SCHOLI_PHASE9_PLATFORM:'on',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture',SCHOLI_PLATFORM_ORIGIN:'https://platform.test'};
 t.after(()=>process.env=old);
 const records=new Map(),actions=[];
 let join=0,registered=false,expired=false,sent=0;
 const token='personal_'+'e'.repeat(64);
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url==='https://platform.test/api/platform'){
   const b=JSON.parse(o.body);actions.push(b.action);
   switch(b.action){
    case 'sendChatRegistration':sent++;return Response.json({ok:true,sent:true});
    case 'verifyChatRegistration':assert.equal(b.code,'123456');assert.equal(b.password,password);registered=true;return Response.json({ok:true,token});
    case 'loginChatPassword':assert.equal(b.code,undefined);return registered&&b.password===password?Response.json({ok:true,token}):Response.json({ok:false,error:'Invalid credentials'},{status:401});
    case 'chatJoin':join++;assert.equal(b.invite,'signed-link');return Response.json({ok:true,school:'demo-school'});
    case 'chatEntitlement':return Response.json({ok:true,entitlement:b.school&&!expired?{plan:'campus',label:'Campus',features:['chat','deep_research'],dailyLimit:150,tenant:'demo-school'}:{plan:'free',label:'Free',features:['chat','search','read_aloud'],dailyLimit:30,expired:!!b.school}});
    case 'logout':return Response.json({ok:true});
   }
   throw Error('Unexpected platform action');
  }
  assert.equal(url,'https://redis.invalid/multi-exec');assert.doesNotMatch(o.body,/correct-password|123456|signed-link/);
  return Response.json(JSON.parse(o.body).map(([cmd,k,...args])=>{
   let result=1;
   if(cmd==='HGET')result=records.get(k+':'+args[0])??null;
   if(cmd==='HMGET')result=args.map(a=>records.get(k+':'+a)??null);
   if(cmd==='HSET')for(let i=0;i<args.length;i+=2)records.set(k+':'+args[i],args[i+1]);
   if(cmd==='SET')records.set(k,args[0]);
   if(cmd==='GET')result=records.get(k)??null;
   if(cmd==='TTL')result=3600;
   if(cmd==='DEL')records.delete(k);
   return {result};
  }));
 });
 assert.deepEqual(await (await account(R())).json(),{email:null,passwordAuth:true,schoolAccess:true});
 assert.equal((await account(R({action:'verify',email,code:'123456',accepted:true}))).status,400);
 assert.equal((await account(R({action:'registerSend',email}))).status,400);
 assert.equal((await account(R({action:'registerSend',email,accepted:true}))).status,200);
 assert.equal((await account(R({action:'registerVerify',email,accepted:true,code:'123456',password:'short'}))).status,400);
 const registeredResponse=await account(R({action:'registerVerify',email,accepted:true,code:'123456',password,invite:'signed-link'}));
 assert.equal(registeredResponse.status,200);
 const first=registeredResponse.headers.get('set-cookie').split(';')[0];
 assert.equal((await (await account(R(null,first))).json()).tenant,'demo-school');
 await account(R({action:'logout'},first));assert.equal((await guardChat(R(null,first))).status,401);
 assert.equal((await account(R({action:'loginPassword',email,password:'wrong'}))).status,401);
 const login=await account(R({action:'loginPassword',email,password,school:true}));assert.equal(login.status,200);
 const next=login.headers.get('set-cookie').split(';')[0];assert.notEqual(next,first);
 assert.equal((await (await account(R(null,next))).json()).tenant,'demo-school');
 assert.equal(join,1);assert.equal(sent,1);
 expired=true;assert.equal((await (await account(R(null,next))).json()).limit,30);
 await account(R({action:'logout'},next));
 const personal=await account(R({action:'loginPassword',email,password}));assert.equal(personal.status,200);
 const cookie=personal.headers.get('set-cookie').split(';')[0];assert.equal((await (await account(R(null,cookie))).json()).plan,'free');
 assert.equal(actions.filter(a=>a==='sendChatRegistration').length,1);
});
