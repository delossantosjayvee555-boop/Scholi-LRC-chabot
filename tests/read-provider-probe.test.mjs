import test from 'node:test';import assert from 'node:assert/strict';import {probe,PROBES} from '../scripts/probe-read-providers.mjs';
const res=(body,status=200)=>async()=>new Response(JSON.stringify(body),{status});
test('HTTP 200 with the wrong payload is not verified',async()=>{
  assert.equal((await probe('jikan',PROBES.jikan,res({data:{mal_id:2}}))).identityVerified,false);
  assert.equal((await probe('jikan',PROBES.jikan,res({data:{mal_id:1}}))).identityVerified,true);
});
test('non-2xx and network failure report the cause',async()=>{
  assert.equal((await probe('mangadex',PROBES.mangadex,res({result:'ok',data:[{type:'manga'}]},503))).identityVerified,false);
  const r=await probe('x',PROBES.jikan,async()=>{throw Object.assign(new TypeError('fetch failed'),{cause:{code:'ECONNREFUSED'}});});
  assert.deepEqual([r.reachable,r.cause],[false,'ECONNREFUSED']);
});
