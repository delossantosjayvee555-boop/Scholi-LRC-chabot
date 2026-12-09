import test from 'node:test';
import assert from 'node:assert/strict';
import {harvestMetadata} from '../lib/research/metadata-harvest.mjs';
import {filipiniana} from '../lib/research/rtk-api.mjs';
import '../public/scholi-metadata-library.js';
import '../public/scholi-metadata-harvest.js';
const work={id:'https://openalex.org/W1',title:'Reading literacy',doi:'https://doi.org/10.1234/abc',publication_year:2024,open_access:{is_oa:true,oa_url:'https://example.org/p'},is_retracted:false,authorships:[],primary_location:{},abstract_inverted_index:{private:[0]}};
test('only one bounded provider request, no abstracts, rejected retractions and closed access',async()=>{
 let calls=0;const r=await harvestMetadata({topic:'literacy',scope:'ph',page:1},{fetchImpl:async url=>{calls++;const u=new URL(url);assert.equal(u.hostname,'api.openalex.org');assert.equal(u.searchParams.get('per_page'),'15');assert.match(u.searchParams.get('filter'),/country_code:PH/);return Response.json({results:[work,{...work,is_retracted:true},{...work,open_access:{is_oa:false}},{...work,is_retracted:undefined}]});}});
 assert.equal(calls,1);assert.equal(r.records.length,1);assert.equal(r.records[0].abstract,undefined);assert.equal(r.done,true);
 await assert.rejects(harvestMetadata({topic:'private',scope:'ph',page:1}),/Invalid/);
 await assert.rejects(harvestMetadata({topic:'literacy',scope:'global',page:11}),/Invalid/);
});
test('existing route admits harvest and preserves regular browse route',async()=>{
 let released=0;const admission=async()=>({ok:true,release(){released++}});
 const r=await filipiniana(new Request('https://example.org/api/research/filipiniana?harvest=1&topic=literacy&scope=ph&page=2'),{admission,harvest:async o=>({ok:true,...o})});
 assert.equal((await r.json()).page,2);assert.equal(released,1);
});
test('checkpoint persists, failure does not advance, cooldown and reset work',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const library=globalThis.ScholiMetadataLibrary.createStore(storage);let now=0,fail=false;
 const fetchFn=async path=>{const q=new URL(path,'https://example.org').searchParams;return fail?new Response('',{status:503}):Response.json({ok:true,topic:q.get('topic'),scope:q.get('scope'),page:Number(q.get('page')),records:[{title:'Reading literacy',provider:'OpenAlex',url:'https://example.org/p',doi:'10.1234/abc'}],done:false});};
 const create=()=>globalThis.ScholiMetadataHarvest.createHarvester({storage,library,fetchFn,clock:()=>now});
 const h=create();assert.equal((await h.next('literacy','ph')).page,2);await assert.rejects(h.next('literacy','ph'),/wait/);now=6000;fail=true;await assert.rejects(h.next('literacy','ph'),/unavailable/);assert.equal(create().progress('literacy','ph').page,2);now=12000;fail=false;assert.equal((await h.next('literacy','ph')).count,1);h.reset();assert.equal(h.progress('literacy','ph').page,1);
});
