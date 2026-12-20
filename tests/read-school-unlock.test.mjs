import test from 'node:test';import assert from 'node:assert/strict';
import {issueUnlock,verifyUnlock,UNLOCK_HEADER} from '../lib/read/school-unlock.mjs';
import {createReadApi,readRoute} from '../lib/read/api.mjs';
const PIN='4821-test';
test('unlock tokens: valid, expired, wrong PIN, tampered, malformed',()=>{
  const t=issueUnlock(PIN,1e12);assert.ok(verifyUnlock(t.token,PIN,1e12+1000));
  assert.equal(verifyUnlock(t.token,PIN,t.expiresAt),false);
  assert.equal(verifyUnlock(t.token,'other',1e12+1000),false);
  assert.equal(verifyUnlock(t.token.replace(/.$/,c=>c==='0'?'1':'0'),PIN,1e12+1000),false);
  assert.equal(verifyUnlock(t.token+'.extra',PIN,1e12+1000),false);
  for(const bad of ['',null,undefined,'x','1.2','9999999999999.'+'0'.repeat(64)])assert.equal(verifyUnlock(bad,PIN,1e12),false);
  assert.equal(issueUnlock('',1),null);assert.equal(verifyUnlock(t.token,'',1e12),false);
});
function api(calls,gateOk=true){
  const fetchFn=async url=>{calls.push(String(url));return new Response(JSON.stringify({result:'ok',data:[]}),{status:200});};
  const o=createReadApi({aiText:async()=>'',admit:async()=>({ok:true}),busyResponse:()=>new Response('busy',{status:429}),sameOrigin:()=>true,boundedJson:async()=>({}),fetchFn,env:{ADMIN_PIN:PIN},
    gate:async(req,pin)=>gateOk&&req.headers['x-admin-pin']===pin?{ok:true}:{ok:false,status:401,error:'Wrong PIN'}});
  return readRoute(o);
}
const req=(path,headers={},method='GET')=>new Request('https://x.test'+path,{method,headers});
test('catalog: schoolMode=false is ignored without a valid unlock token and cached publicly only when safe',async()=>{
  const calls=[],route=api(calls);
  const a=await route(req('/api/read/catalog?source=mangadex&schoolMode=false'));
  assert.equal(a.status,200);assert.match(a.headers.get('cache-control'),/public/);assert.ok(!/erotica|pornographic/.test(calls[0]),calls[0]);
  const forged=await route(req('/api/read/catalog?source=mangadex&schoolMode=false',{[UNLOCK_HEADER]:'9999999999999.'+'a'.repeat(64)}));
  assert.match(forged.headers.get('cache-control'),/public/);assert.ok(!/erotica|pornographic/.test(calls[1]));
  const ok=await route(req('/api/read/catalog?source=mangadex&schoolMode=false',{[UNLOCK_HEADER]:issueUnlock(PIN).token}));
  assert.match(ok.headers.get('cache-control'),/no-store/);assert.ok(/erotica|pornographic|contentRating/.test(calls[2]),calls[2]);
});
test('school-unlock endpoint: needs POST and the PIN; never leaks the PIN',async()=>{
  const route=api([]);
  assert.equal((await route(req('/api/read/school-unlock'))).status,405);
  assert.equal((await route(req('/api/read/school-unlock',{'x-admin-pin':'nope'},'POST'))).status,401);
  const r=await route(req('/api/read/school-unlock',{'x-admin-pin':PIN},'POST'));const j=await r.json();
  assert.equal(r.status,200);assert.ok(verifyUnlock(j.token,PIN));assert.ok(!JSON.stringify(j).includes(PIN));
});

