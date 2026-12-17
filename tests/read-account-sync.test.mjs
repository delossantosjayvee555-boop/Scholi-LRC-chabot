import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {PGlite} from '@electric-sql/pglite';
import {createReadApi,readRoute} from '../lib/read/api.mjs';import {sanitizeState} from '../lib/read/account.mjs';
const UID='11111111-2222-4333-8444-555555555555',TOKEN='t'.repeat(40);
function mock(){
  const log=[];let stored=null;
  const fetchFn=async(url,init={})=>{url=new URL(url);const h=init.headers||{};log.push({path:url.pathname,method:init.method||'GET',h,body:init.body});
    if(url.pathname==='/auth/v1/otp')return Response.json({});
    if(url.pathname==='/auth/v1/verify'){const b=JSON.parse(init.body);return b.token==='123456'?Response.json({access_token:TOKEN,expires_in:3600}):Response.json({},{status:400});}
    if(url.pathname==='/auth/v1/user')return h.authorization==='Bearer '+TOKEN?Response.json({id:UID}):Response.json({},{status:401});
    if(url.pathname==='/rest/v1/user_state'){if((init.method||'GET')==='GET')return Response.json(stored?[stored]:[]);stored=JSON.parse(init.body);return new Response(null,{status:201});}
    return new Response('?',{status:404});};
  const o=createReadApi({aiText:async()=>'',admit:async()=>({ok:true}),busyResponse:()=>new Response('busy',{status:429}),sameOrigin:()=>true,
    boundedJson:async r=>{try{return JSON.parse(await r.text());}catch{throw Object.assign(new Error('Invalid JSON'),{status:400});}},fetchFn,env:{ADMIN_PIN:'p',SUPABASE_URL:'https://x.supabase.co',SUPABASE_ANON_KEY:'anon'},gate:async()=>({ok:true})});
  return {route:readRoute(o),log};
}
const R=(path,method,body,headers={})=>new Request('https://x.test'+path,{method,headers:{'content-type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
test('OTP sign-in then sync round trip uses only the reader token and the scholi_read schema',async()=>{
  const {route,log}=mock();
  assert.equal((await route(R('/api/read/account/start','POST',{email:'a@b.com'}))).status,200);
  assert.equal((await route(R('/api/read/account/start','POST',{email:'nope'}))).status,400);
  assert.equal((await route(R('/api/read/account/verify','POST',{email:'a@b.com',code:'000000'}))).status,401);
  const v=await (await route(R('/api/read/account/verify','POST',{email:'a@b.com',code:'123456'}))).json();assert.equal(v.token,TOKEN);
  const auth={authorization:'Bearer '+TOKEN};
  assert.equal((await route(R('/api/read/sync','GET',null))).status,401);
  assert.equal((await route(R('/api/read/sync','GET',null,{authorization:'Bearer '+'x'.repeat(40)}))).status,401);
  const state={progress:{'a:1':{chapter:2,page:3,ratio:.5,at:5}},bookmarks:[{id:'b1',work:'a:1',chapter:0,page:1}],shelf:{},track:{},prefs:{school:false}};
  assert.equal((await route(R('/api/read/sync','PUT',{state},auth))).status,200);
  const put=log.find(x=>x.method==='POST'&&x.path==='/rest/v1/user_state');
  assert.equal(put.h['content-profile'],'scholi_read');assert.equal(put.h.authorization,'Bearer '+TOKEN);assert.equal(JSON.parse(put.body).user_id,UID);
  assert.ok(!('prefs' in JSON.parse(put.body).state),'School mode and other prefs are never synced');
  const got=await (await route(R('/api/read/sync','GET',null,auth))).json();assert.deepEqual(got.state.progress,state.progress);
  assert.ok(log.every(x=>!/service/i.test(JSON.stringify(x.h))),'service-role key never used');
});
test('sanitizeState rejects malformed and oversized data',()=>{
  assert.equal(sanitizeState(null),null);assert.equal(sanitizeState([]),null);assert.equal(sanitizeState({bookmarks:{}}),null);assert.equal(sanitizeState({progress:[]}),null);
  assert.equal(sanitizeState({bookmarks:[{note:'x'.repeat(300000)}]}),null);assert.deepEqual(sanitizeState({progress:{},evil:1}),{progress:{}});
});
test('migration 003 applies on Postgres and enforces one row per user',async()=>{
  const db=new PGlite();await db.exec("create schema auth; create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;");
  for(const f of ['001_scholi_read','002_reader_user_data','003_reader_user_state'])await db.exec(readFileSync(new URL('../supabase/migrations/'+f+'.sql',import.meta.url),'utf8'));
  await db.exec("insert into scholi_read.user_state(state) values('{\"a\":1}')");
  await assert.rejects(db.exec("insert into scholi_read.user_state(state) values('{\"a\":2}')"));
  await assert.rejects(db.exec("insert into scholi_read.user_state(state) values('[1]')"));
  assert.equal((await db.query('select count(*)::int n from scholi_read.user_state')).rows[0].n,1);
});
