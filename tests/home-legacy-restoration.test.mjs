import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare} from '../lib/pipeline/answer.mjs';
import {ask} from '../lib/pilot/ask.mjs';
import {deep} from '../lib/pilot/deep.mjs';
import {internalChat as legacy} from '../api/[...path].mjs';
import {readFileSync} from 'node:fs';
const request=(text,noAI=false,audience='learner')=>new Request('https://test.example/api/ask',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:text}],noAI,audience})});
test('original welcome starters and advanced search resolve to the institutional route, not scholarly search',()=>{
 for(const q of ['Can you recommend a funny book?','Gusto ko ng libro tungkol sa hayop','How do I reserve a library section?',"Show me the teachers' professional reading list",'What are the collection plan priorities?','What is the late fine?','Can I donate books?','Tell me a joke','search: dinosaur AND (science OR story)','search help','search: research articles','barcode GS-12345']){
  assert.ok(['catalog','library_info'].includes(prepare({text:q}).intent.type),q);
 }
 for(const q of ['Explain Boolean operators','Explain photosynthesis AND respiration','Find research papers on photosynthesis AND climate','Find open access studies on libraries','What is an ISBN?']){
  assert.ok(!['catalog','library_info'].includes(prepare({text:q}).intent.type),q);
 }
});
test('real homepage routes advanced search and Filipino book search through the original handler',async()=>{
 const a=await ask(request('search help'),legacy);assert.equal(a.status,200);assert.match((await a.json()).reply,/Boolean|search/i);
 const b=await ask(request('Gusto ko ng libro tungkol sa hayop'),legacy);assert.equal(b.status,200);const j=await b.json();assert.ok(j.books?.total>0);assert.match(j.reply,/catalog/i);
 const c=await ask(request('How do I reserve a library section?',false,'teacher'),legacy);assert.equal(c.status,200);assert.match((await c.json()).reply,/reserve|reservation/i);
});
test('no paid AI with configured provider uses the original deterministic search path',async()=>{
 const old=process.env.OPENCHEAP_API_KEY;process.env.OPENCHEAP_API_KEY='not-a-real-key';
 try{
  const r=await ask(request('What is the late fine?',true),async req=>{
   const body=await req.json();assert.equal(body.messages.length,1);assert.equal(body.messages[0].content,'search: late fine');return Response.json({reply:'Authorized local lookup'});
  });assert.equal(r.status,200);
  const f=await deep(new Request('https://test.example/api/deep-research',{method:'POST',body:JSON.stringify({query:'effect of sleep on grades',mode:'framework',noAI:true})}));
  assert.equal(f.status,200);assert.ok((await f.json()).framework.nodes.length>=3);
 }finally{if(old===undefined)delete process.env.OPENCHEAP_API_KEY;else process.env.OPENCHEAP_API_KEY=old;}
});
test('homepage reconnects toolkit links and export without requiring paid AI',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/options.online && window.ScholiCompanion/);
 assert.match(html,/mode: kind, noAI: \$\("no-ai"\).checked/);
 const response=readFileSync(new URL('../public/scholi-response.js',import.meta.url),'utf8');assert.match(response,/X.toDocxBytes/);assert.match(response,/X.toBibtex/);
});

test('explicit no-paid-AI deep research excludes paid web and model adapters',async()=>{
 const keys=['OPENCHEAP_API_KEY','PERPLEXITY_API_KEY','FIRECRAWL_API_KEY','APIFY_TOKEN'];
 const before=Object.fromEntries(keys.map(k=>[k,process.env[k]]));const real=globalThis.fetch,calls=[];
 try{
  keys.forEach(k=>process.env[k]='fixture-key');
  globalThis.fetch=async u=>{const url=new URL(u);calls.push(url.hostname);if(url.hostname==='en.wikipedia.org')return Response.json({query:{pages:[{title:'Earthquake',extract:'Earthquakes occur when accumulated stress causes rocks to slip along faults.',revisions:[{revid:123,timestamp:'2025-01-01T00:00:00Z'}]}]}});return new Response('',{status:503});};
  const res=await deep(new Request('https://test.example/api/deep-research',{method:'POST',body:JSON.stringify({query:'What causes earthquakes?',noAI:true})}));
  assert.equal(res.status,200);const j=await res.json();assert.match(j.status,/source digest/);assert.ok(calls.includes('en.wikipedia.org'));
  assert.ok(calls.every(h=>!/(opencheap|openai|perplexity|firecrawl|apify)/i.test(h)));
 }finally{globalThis.fetch=real;for(const k of keys)if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}
});

test('restored local classroom visual details travel with answer exports',async()=>{
 await import('../public/scholi-response.js');
 const text=globalThis.ScholiResponse.copyText({reply:'Lesson',classroomDiagram:{kind:'classroom-diagram',alt:'Photosynthesis: sunlight, water, oxygen',notice:'Not to scale',source_url:'https://example.org/lesson',image_data:'private-binary'}});
 assert.match(text,/Photosynthesis: sunlight, water, oxygen/);
 assert.match(text,/Not to scale/);
 assert.match(text,/https:\/\/example.org\/lesson/);
 assert.doesNotMatch(text,/private-binary/);
});
