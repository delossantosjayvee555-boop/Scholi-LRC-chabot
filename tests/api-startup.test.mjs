import test from 'node:test';import assert from 'node:assert/strict';import {readdirSync,readFileSync} from 'node:fs';
// Guards against the two 17 Dec 2026 regressions: a missing named export crashed every route,
// and files uploaded into the wrong folder left features unreachable.
test('every API function links and initialises (missing exports and paths fail here)',async()=>{
  for(const f of readdirSync(new URL('../api/',import.meta.url)).filter(f=>f.endsWith('.mjs')&&!f.includes('.test.')))
    await assert.doesNotReject(import(new URL('../api/'+f,import.meta.url)),f);
});
test('shared gateway answers the Read Studio account and School-mode routes',async()=>{
  const gateway=await import('../api/gateway.mjs');
  for(const [method,path] of [['POST','read/school-unlock'],['POST','read/account/start'],['POST','read/account/verify'],['PUT','read/sync']]){
    const r=await gateway[method](new Request('https://x.test/api/gateway?__p='+path,{method,headers:{'content-type':'application/json'},body:'{}'}));
    assert.notEqual(r.status,404,path);
  }
});
test('unreviewed YouTube results are only fetched when a person asks for them',()=>{
  const s=readFileSync(new URL('../public/scholi-videos.js',import.meta.url),'utf8');
  assert.ok(!s.includes('await more.onclick'));assert.ok(s.includes('more.onclick ='));
});
