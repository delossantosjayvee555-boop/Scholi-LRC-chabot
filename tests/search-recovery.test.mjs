import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion, searchPlan} from '../lib/pipeline/answer.mjs';
import {retrieve} from '../lib/references.mjs';
import {ask} from '../lib/pilot/ask.mjs';

const page = {id:'S1',type:'educational',provider:'USGS',title:'The science of earthquakes',authors:[{name:'U.S. Geological Survey'}],url:'https://www.usgs.gov/programs/earthquake-hazards/science-earthquakes',text:'An earthquake is the shaking that occurs when rocks suddenly slip along a fault. Earthquakes release energy that travels through the Earth as seismic waves.'};
const sources=async()=>({sources:[page],failed:[]});
const opts={useClassroom:false,retrieveFn:sources,generalKnowledge:true};
test('causal questions search the subject while keeping scholarly query terms',()=>{
 const plan=searchPlan('What causes earthquakes?');
 assert.deepEqual(plan.topics,['earthquakes']);
 assert.equal(plan.scholar,'causes earthquakes');
});
test('source recovery works for singular/plural variants even if AI rejects the request',async()=>{
 let calls=0;
 const r=await answerQuestion({text:'What causes earthquakes?'},{...opts,ai:async()=>{calls++;throw Object.assign(Error('provider error'),{status:503});}});
 assert.equal(calls,1);
 assert.match(r.reply,/rocks suddenly slip/);
 assert.equal(r.references.length,1);
 assert.equal(r.references[0].id,'S1');
 assert.ok(r.claims.every(c=>page.text.includes(c.quote)));
});
test('malformed synthesis and no AI both retain relevant source excerpts',async()=>{
 for(const ai of [undefined,async()=>'{"claims": [']){
  const r=await answerQuestion({text:'What causes earthquakes?'},{...opts,ai});
  assert.equal(r.references.length,1);assert.match(r.reply,/seismic waves/);
 }
});
test('related abstracts are clearly distinguished from a verified answer',async()=>{
 const record={...page,type:'article',provider:'Crossref',title:'Earthquakes and wastewater injection',text:'Earthquakes in the studied region occurred near wastewater injection sites.'};
 const r=await answerQuestion({text:'What causes earthquakes?'},{...opts,retrieveFn:async()=>({sources:[record],failed:[]})});
 assert.match(r.status,/related research, not a synthesis/);
 assert.match(r.reply,/not a complete answer/);
});
test('irrelevant material and sensitive requests do not receive fabricated citations',async()=>{
 const r=await answerQuestion({text:'What causes earthquakes?'},{...opts,retrieveFn:async()=>({sources:[{...page,title:'Earthquake insurance',text:'Insurance coverage is different for each policy and jurisdiction.'}],failed:[]})});
 assert.deepEqual(r.references,[]);
 const s=await answerQuestion({text:'What is a medical diagnosis for earthquakes?'},{...opts});
 assert.deepEqual(s.references,[]);
});
test('one Wikipedia request returns text and revision together',async()=>{
 const saved=globalThis.fetch;let requests=0;
 globalThis.fetch=async input=>{
  const u=new URL(input);
  if(u.hostname==='en.wikipedia.org'){
   requests++;
   assert.equal(u.searchParams.get('generator'),'search');
   assert.equal(u.searchParams.get('gsrsearch'),'earthquakes');
   assert.equal(u.searchParams.get('exintro'),'1');
   return Response.json({query:{pages:[{title:'Earthquake',extract:page.text,revisions:[{revid:123,timestamp:'2025-01-01T00:00:00Z'}]}]}});
  }
  return new Response('',{status:503});
 };
 try{
  const r=await retrieve({topics:['earthquakes'],scholar:'causes earthquakes'},['causes','earthquakes']);
  assert.equal(requests,1);
  assert.ok(r.sources.some(s=>s.type==='wikipedia'&&s.url.endsWith('oldid=123')&&s.text.includes('fault')));
 }finally{globalThis.fetch=saved;}
});
test('real ask handler returns useful source-linked content when AI is unconfigured',async()=>{
 const saved=globalThis.fetch;
 const keys=['OPENCHEAP_API_KEY','OPENAI_API_KEY','OPENAI_MODEL'];
 const values=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);
 globalThis.fetch=async input=>{
  const u=new URL(input);
  if(u.hostname==='en.wikipedia.org')return Response.json({query:{pages:[{title:'Earthquake',extract:page.text,revisions:[{revid:123,timestamp:'2025-01-01T00:00:00Z'}]}]}});
  return new Response('',{status:503});
 };
 try{
  const r=await ask(new Request('https://scholi.example/api/ask',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:'What causes earthquakes?'}]})}),()=>{throw Error('unexpected legacy route');});
  assert.equal(r.status,200);const j=await r.json();
  assert.match(j.reply,/rocks suddenly slip/);assert.equal(j.references.length,1);
 }finally{globalThis.fetch=saved;keys.forEach((k,i)=>{if(values[i]===undefined)delete process.env[k];else process.env[k]=values[i];});}
});
test('provider HTTP failure is displayed, but raw provider details are not leaked',async()=>{
 const r=await answerQuestion({text:'What causes earthquakes?'},{...opts,ai:async()=>{throw Object.assign(Error('internal provider detail and private key'),{status:402});}});
 assert.match(r.status,/AI synthesis unavailable \(provider HTTP 402\)/);
 assert.doesNotMatch(JSON.stringify(r),/private key|internal provider detail/);
 assert.equal(r.references.length,1);
});
