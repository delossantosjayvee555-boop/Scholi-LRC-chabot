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
