import test from 'node:test';import assert from 'node:assert/strict';
import {featureForRoute,authorizeRoute} from '../lib/feature-routes.mjs';
import {freeOnly} from '../lib/free-api-policy.mjs';
import {guardChat,account} from '../lib/chat-access.mjs';
import {createHash} from 'node:crypto';
const email='reader@example.org',key='nexus:chat:v1:session:'+createHash('sha256').update('a'.repeat(64)).digest('hex');
const cookie='__Host-scholi-chat='+'a'.repeat(64);
const R=(p,method='GET',body)=>new Request('https://example.test'+p,{method,headers:{cookie,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
test('documented and sensitive routes have explicit access mappings',()=>{
 assert.equal(featureForRoute('/api/deep-research','POST').feature,'deep_research');
 assert.equal(featureForRoute('/api/tools','POST','matrix').feature,'literature_matrix');
 assert.equal(featureForRoute('/api/read/account/start','POST').feature,'read_studio');
 assert.equal(featureForRoute('/api/catalog/search','GET').ssamOnly,true);
 assert.equal(featureForRoute('/api/metadata','POST','save').ssamOnly,true);
 assert.equal(featureForRoute('/api/teacher/microsoft','POST').feature,'teams');
});
test('Phase 9 verifies live entitlement, enforces 30 questions, rejects cross-school data, and revokes on logout',async t=>{
 const old=process.env;process.env={...old,SCHOLI_PHASE9_PLATFORM:'on',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 t.after(()=>process.env=old);
 let entitlement={plan:'free',label:'Free',features:['chat','search','read_aloud'],dailyLimit:30,expired:false},live=true,limitArg,logout=false;
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url==='https://scholinexus.com/api/platform'){
   assert.equal(o.headers.authorization,'Bearer personal_'+'e'.repeat(64));
   const action=JSON.parse(o.body).action;if(action==='logout'){logout=true;return Response.json({ok:true})}
   return Response.json({ok:true,entitlement});
  }
  assert.equal(url,'https://redis.invalid/multi-exec');
  return Response.json(JSON.parse(o.body).map(c=>{
   const [cmd,k]=c;let result=1;
   if(cmd==='GET')result=live?(k===key?email:k===key+':platform'?JSON.stringify({token:'personal_'+'e'.repeat(64),school:''}):null):null;
   if(cmd==='HMGET')result=['0','',null,'0'];
   if(cmd==='TTL')result=100;
   if(cmd==='EVAL'){limitArg=c[6];result=1;}
   if(cmd==='DEL'&&k===key)live=false;
   return {result};
  }));
 });
 assert.equal(freeOnly(),true);
 assert.equal((await (await account(R('/api/chat/account'))).json()).limit,30);
 assert.equal(await guardChat(R('/api/ask','POST',{})),null);
 // EVAL command: cap follows the Manila-day argument.
 assert.equal(limitArg,30);
 assert.equal((await authorizeRoute(R('/api/deep-research','POST',{}))).status,403);
 assert.equal((await authorizeRoute(R('/api/not-reviewed'))).status,403);
 entitlement={plan:'campus',label:'Campus',features:['chat','library_catalog','deep_research'],dailyLimit:150,tenant:'other-school'};
 assert.equal((await authorizeRoute(R('/api/catalog/search'))).status,403);
 assert.equal(await authorizeRoute(R('/api/deep-research','POST',{})),null);
 entitlement={plan:'free',label:'Free',features:['chat','search','read_aloud'],dailyLimit:30,expired:true};
 assert.equal((await authorizeRoute(R('/api/deep-research','POST',{}))).status,403);
 await account(R('/api/chat/account','POST',{action:'logout'}));assert.equal(logout,true);
 assert.equal((await guardChat(R('/api/ask','POST',{}))).status,401);
});
