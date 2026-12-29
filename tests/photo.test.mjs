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
 process.env.NVIDIA_API_KEY='test';
 for(const scene of ['','nude person','https://example.com','a'.repeat(601)]) assert.equal(allowedScene(scene),false);
 const request=(finishReason,base64)=>async(url,opts)=>{
  assert.match(JSON.parse(opts.body).prompt,/lake/);
  return Response.json({artifacts:[{finishReason,base64}]});
 };
 const data='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
 assert.equal((await photo('lake',request('SUCCESS',data))).mime,'image/png');
 await assert.rejects(photo('lake',request('FILTERED',data)));
 await assert.rejects(photo('lake',request('SUCCESS','bad')));
});
