import {chatHeaders} from './chat-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,prepare} from '../lib/pipeline/answer.mjs';
import {CURRICULUM} from '../lib/pipeline/curriculum.mjs';
import {practiceFor} from '../lib/pipeline/practice.mjs';
import {researchRequest,rankResearch,answerResearch} from '../lib/pipeline/research.mjs';
import {discoverScholarly} from '../lib/references.mjs';
import {buildVisuals} from '../lib/pipeline/visuals.mjs';
import {aiText,providerOrder} from '../lib/ai-text.mjs';
import {checkClaims} from '../lib/pipeline/answer.mjs';

test('twelve source-based lessons respond without AI, with examples and practice',async()=>{
 assert.equal(Object.keys(CURRICULUM).length,12);
 for(const [id,c] of Object.entries(CURRICULUM)){
  const q='Explain '+c.aliases[0];
  const a=await answerQuestion({text:q},{retrieveFn:async()=>({sources:[]}),ai:()=>{throw Error('No AI required')}});
  assert.match(a.reply,/Example:/,id);assert.equal(a.references[0].url,c.source.url);assert.equal(a.practice.questions.length,3,id);
  const next=await answerQuestion({text:'Explain that in simpler terms.',history:[{role:'user',content:q}]});
  assert.equal(next.references[0].url,c.source.url);assert.ok(next.reply.length<a.reply.length,id);
 }
});
test('practice supports 18 topics; every answer has valid index and explanation',()=>{
 const queries=['photosynthesis','water cycle','solar system','plant cell','human evolution','dewey',...Object.values(CURRICULUM).map(c=>c.aliases[0])];
 for(const q of queries){
  const r=practiceFor('Quiz me on '+q);assert.ok(r.explicit&&r.practice,q);
  assert.equal(r.practice.questions.length,3);
  for(const item of r.practice.questions){assert.equal(item.options.length,3);assert.ok(item.options[item.correct]);assert.ok(item.explanation.length>10);}
 }
 assert.equal(practiceFor('Quiz me on unknown topic').practice,null);
});
test('practice requests and named curriculum topics do not hijack library or previous chat',async()=>{
 const hist=[{role:'user',content:'What are library hours?'}];
 const a=await answerQuestion({text:'Quiz me on fractions',history:hist});
 assert.equal(a.intent.type,'practice');assert.equal(a.practice.topic,'Fractions');assert.equal(a.visual.needed,false);
 assert.equal(prepare({text:'What is a research article?'}).intent.type,'definition');
 assert.equal(prepare({text:'What time is the library open?'}).intent.type,'library_info');
 const b=await answerQuestion({text:'Explain decimals',history:hist});assert.match(b.reply,/0\.35/);
});
test('new fractions and food chain diagrams use original templates',async()=>{
 for(const q of ['Explain fractions and show me a labeled diagram','Explain the food chain and show me a picture']){
  const v=await buildVisuals({text:q,fetchImpl:async()=>{throw Error('Should use original template')},generationStatusFn:async()=>({available:false})});
  assert.equal(v.diagram.kind,'classroom-diagram');assert.ok(v.diagram.image_data);
 }
});
const author=[{family:'Reyes',given:'A.'}];
const rec=(title,doi,year,text='',provider='Crossref')=>({title,doi,year,authors:author,provider,type:'article',journal:'Test Journal',text,url:'https://doi.org/'+doi});
const plan=researchRequest('Find research articles about parental involvement and academic performance from 2020 to 2025');
test('research topic extraction preserves academic performance and filters date range, relevance, duplicate DOI',()=>{
 assert.equal(plan.query,'parental involvement academic performance');assert.equal(plan.from,2020);assert.equal(plan.to,2025);
 const results=rankResearch([rec('Parental involvement and academic performance','10.1234/one',2022),rec('Parental involvement and academic performance','10.1234/one',2022,'Parents participate in school activities.','OpenAlex'),rec('Parental involvement and academic performance','10.1234/old',2019),rec('Dinosaurs and fossils','10.1234/bad',2022)],plan);
 assert.equal(results.length,1);assert.match(results[0].provider,/Crossref/);assert.ok(results[0].text);
});
test('research discovery works without AI and never treats metadata as evidence',async()=>{
 const r=await answerResearch({...plan,synthesis:true},{discover:async()=>({records:[rec('Parental involvement and academic performance','10.1234/one',2022)],failed:['OpenAlex']}),ai:()=>{throw Error('Must not call AI for metadata only')}});
 assert.equal(r.research.length,1);assert.equal(r.research[0].evidence,'Metadata only');assert.equal(r.references.length,0);assert.match(r.reply,/not enough accessible abstract evidence/);assert.match(r.reply,/OpenAlex/);
});
test('RRL only returns supported abstract claims; invalid references and invented numbers rejected',async()=>{
 const text='Parental involvement was associated with academic performance in the sample.';
 const r=await answerResearch({...plan,synthesis:true},{discover:async()=>({records:[rec('Parental involvement and academic performance','10.1234/one',2022,text)],failed:[]}),checkClaims,ai:async()=>JSON.stringify({claims:[{text,source:'R1',quote:text},{text:'Parental involvement caused a 100 percent increase.',source:'R1',quote:text},{text:'Fake study',source:'R2',quote:text}]})});
 assert.equal(r.references.length,1);assert.match(r.reply,/associated with academic performance/);assert.doesNotMatch(r.reply,/100 percent|Fake study/);
});
test('scholarly discovery queries independent providers and tolerates outage',async()=>{
 const real=globalThis.fetch;const calls=[];globalThis.fetch=async(url)=>{const u=new URL(url);calls.push(u);if(u.hostname==='api.openalex.org')return new Response('unavailable',{status:403});
 return Response.json({message:{items:[{title:['Parental involvement and academic performance'],DOI:'10.1234/one',author:[{family:'Reyes',given:'Ana'}],published:{'date-parts':[[2022]]},type:'journal-article'}]}});};
 try{const r=await discoverScholarly(plan.query,plan);assert.equal(r.records.length,1);assert.deepEqual(r.failed,['OpenAlex']);assert.ok(calls[0].searchParams.get('filter').includes('2020-01-01'));}finally{globalThis.fetch=real;}
});
test('OpenAI fallback remains opt-in and uses a bounded Responses API request',async()=>{
 const keys=['OPENCHEAP_API_KEY','OPENAI_API_KEY','OPENAI_MODEL','SCHOLI_AI_FALLBACK','SCHOLI_AI_PRIMARY'];const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));const real=globalThis.fetch;
 try{
  process.env.OPENCHEAP_API_KEY='cheap-test';process.env.OPENAI_API_KEY='openai-test';process.env.OPENAI_MODEL='configured-model';delete process.env.SCHOLI_AI_PRIMARY;delete process.env.SCHOLI_AI_FALLBACK;
  assert.deepEqual(providerOrder(),['opencheap']);const calls=[];
  globalThis.fetch=async(u,o)=>{calls.push({url:String(u),body:JSON.parse(o.body)});if(String(u).includes('opencheap'))return new Response('quota',{status:429});return Response.json({output:[{content:[{type:'output_text',text:'alternative answer'}]}]});};
  await assert.rejects(aiText('test','test',{maxTokens:100,timeout:2000}));assert.equal(calls.length,1);
  process.env.SCHOLI_AI_FALLBACK='on';
  assert.equal(await aiText('test','test',{maxTokens:100,timeout:2000}),'alternative answer');assert.equal(calls.at(-1).body.store,false);assert.equal(calls.at(-1).body.model,'configured-model');assert.equal(calls.at(-1).url,'https://api.openai.com/v1/responses');
  process.env.SCHOLI_AI_PRIMARY='openai';assert.deepEqual(providerOrder(),['openai','opencheap']);
  globalThis.fetch=async(u)=>{assert.ok(String(u).includes('api.openai.com'));return Response.json({output:[{content:[{type:'refusal',refusal:'Not appropriate'}]}]});};
  await assert.rejects(aiText('test','test',{maxTokens:100,timeout:2000}));
 }finally{globalThis.fetch=real;for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
});
test('gateway returns practice payload without collecting score or learner identity',async(t)=>{
 const {POST}=await import('../api/gateway.mjs');
 const r=await POST(new Request('https://example.test/api/gateway?__p=ask',{method:'POST',headers:chatHeaders(t),body:JSON.stringify({messages:[{role:'user',content:'Quiz me on fractions'}]})}));
 assert.equal(r.status,200);const j=await r.json();assert.equal(j.practice.questions.length,3);assert.equal(j.intent,'practice');assert.equal(j.score,undefined);
});

test('provider readiness status exposes configuration only, no credentials',async()=>{
 const {GET}=await import('../api/gateway.mjs');
 const r=await GET(new Request('https://example.test/api/gateway?__p=ask'));
 const j=await r.json();assert.equal(j.version,'4.9.0');assert.equal(j.providerVerified,false);assert.equal(typeof j.openAIConfigured,'boolean');assert.ok(Array.isArray(j.providers));assert.deepEqual(Object.keys(j).sort(),['ok','openAIConfigured','providerVerified','providers','version'].sort());
});

test('suspicious affiliation-as-author record is discoverable but excluded from citations and synthesis',async()=>{
 const text='Parental involvement was associated with academic performance in the sample.';
 const bad={...rec('Parental involvement and academic performance','10.1234/bad',2022,text),authors:[{name:'Southern de Oro Philippines College, Cagayan de Oro City, Philippines'},{family:'Escol',given:'E.M.'}]};
 const r=await answerResearch({...plan,synthesis:true},{discover:async()=>({records:[bad],failed:[]}),checkClaims,ai:()=>{throw Error('do not use ambiguous author record')}});
 assert.equal(r.research.length,1);assert.match(r.research[0].metadataWarning,/affiliation/);assert.equal(r.research[0].reference,undefined);assert.equal(r.research[0].doi,bad.doi);assert.equal(r.references.length,0);
});
test('single-source synthesis rejects multi-study claims even if quoted terms overlap',async()=>{
 const text='Parental involvement was associated with academic performance in the sample.';
 const r=await answerResearch({...plan,synthesis:true},{discover:async()=>({records:[rec('Parental involvement and academic performance','10.1234/one',2022,text)],failed:[]}),checkClaims,ai:async()=>JSON.stringify({claims:[{text:'In two separate studies, parental involvement was associated with academic performance.',source:'R1',quote:text}]})});
 assert.equal(r.references.length,0);assert.match(r.reply,/No sufficiently supported synthesis/);
});

test('exact classroom questions preserve attribution without paid or remote calls',async()=>{
 let calls=0;
 const remote=async()=>{calls++;throw Error('Unexpected remote call')};
 for(const text of ['Why do we have seasons?','What is the difference between weather and climate?','Help me understand fractions with an example']){
  const r=await answerQuestion({text},{ai:remote,retrieveFn:remote,autoLocal:true,generalKnowledge:true,tutorMode:true});
  assert.ok(r.references[0].url.startsWith('https://'),text);
 }
 assert.equal(calls,0);
});
