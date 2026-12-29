import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedScene,photo} from '../lib/images/photo.mjs';
import '../public/scholi-visuals.js';
test('photo intent stays separate from diagrams and questions',()=>{
 for(const q of ['/photo cat','Generate a photorealistic image of cat','Create a photo of cat']){
  assert.deepEqual(globalThis.ScholiVisuals.requested(q),{photo:true,subject:'cat'});
 }
 assert.equal(globalThis.ScholiVisuals.requested('Generate an image of the water cycle'),'the water cycle');
 assert.equal(globalThis.ScholiVisuals.requested('What is photorealism?'),null);
});
test('filter invalid prompts and unsuccessful provider output',async()=>{
 process.env.OPENCHEAP_API_KEY='test';
 for(const scene of ['','nude person','https://example.com','a'.repeat(601)]) assert.equal(allowedScene(scene),false);
 const request=(finishReason,base64)=>async(url,opts)=>{
  assert.match(JSON.parse(opts.body).prompt,/lake/);
  assert.equal(url,'https://api.opencheap.si/v1/images/generations');
  assert.equal(JSON.parse(opts.body).model,'nano-banana-2.1');
  return Response.json({data:[{finishReason,b64_json:base64}]});
 };
 const data='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
 assert.equal((await photo('lake',request('SUCCESS',data))).mime,'image/png');
 await assert.rejects(photo('lake',request('FILTERED',data)));
 await assert.rejects(photo('lake',request('SUCCESS','bad')));
});

test('never retry a rejected or unfunded job',async()=>{
 process.env.OPENCHEAP_API_KEY='test';
 let calls=0;
 await assert.rejects(photo('lake',async()=>{calls++;return Response.json({error:{code:'top_up_required'}},{status:402})}),{credit:true});
 assert.equal(calls,1);
});
