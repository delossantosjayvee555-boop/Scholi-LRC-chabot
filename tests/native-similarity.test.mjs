import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeSimilarity} from '../lib/native-similarity.mjs';
import {GET} from '../api/gateway.mjs';

const route = 'https://school.example/api/research/native-similarity';
const env = {SCHOLI_SIMILARITY_WORKER_URL:'https://worker.example', SCHOLI_SIMILARITY_WORKER_TOKEN:'test-only'};
const sample = 'One two three four five six';
const post = (body, origin = 'https://school.example') => new Request(route,{method:'POST',headers:{origin},body:JSON.stringify(body)});

test('native status is available through the Vercel gateway',async()=>{
 const r = await GET(new Request('https://school.example/api/gateway?__p=research/native-similarity'));
 assert.equal(typeof (await r.json()).enabled,'boolean');
});
test('unconfigured and cross-origin calls do not forward content',async()=>{
 assert.equal((await nativeSimilarity(post({}),{env:{}})).status,503);
 assert.equal((await nativeSimilarity(post({},'https://elsewhere.example'),{env})).status,403);
 assert.equal((await nativeSimilarity(post({draft:sample,sources:[]}),{env})).status,400);
});
test('forwards only comparison texts with server credentials and propagates failure',async()=>{
 const payload = {draft:sample,sources:[sample]};
 const send = async(url, options)=>{
  assert.equal(url.href,'https://worker.example/compare');
  assert.equal(options.headers.authorization,'Bearer test-only');
  assert.deepEqual(JSON.parse(options.body),payload);
  return Response.json({ok:true,sources:[{id:0,jaccard:1,matches:[]}]});
 };
 const result = await nativeSimilarity(post({...payload,unrelated:'private'}),{env,send});
 assert.equal((await result.json()).sources[0].jaccard,1);
 const failed = await nativeSimilarity(post(payload),{env,send:async()=>new Response(null,{status:500})});
 assert.equal(failed.status,503);
});
