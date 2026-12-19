import test from 'node:test';
import assert from 'node:assert/strict';
import {serve} from '../api/individual.mjs';
test('individual service rejects unauthenticated and unrecognized operations',async()=>{
 for(const route of ['chat','book','research','vision','catalog','admin']){
  const req=new Request('https://example.org/api/individual',{method:'POST',headers:{'x-scholi-endpoint':route,'content-type':'application/json'},body:JSON.stringify({question:'test'})});
  const res=await serve(req);
  assert.equal(res.status,['admin','catalog'].includes(route)?404:401);
 }
});
import middleware from '../middleware.js';
test('a school promotion never restores school files on the public hostname',()=>{
 for(const path of ['/','/api/chat/account','/catalog.html','/api/catalog/search?q=history']){
  assert.equal(middleware(new Request('https://scholi-nexus.vercel.app'+path)),undefined);
  const r=middleware(new Request('https://chat.scholinexus.com'+path));
  assert.equal(r.headers.get('x-middleware-rewrite'),'https://scholi-individual-chat.vercel.app'+path);
 }
});
