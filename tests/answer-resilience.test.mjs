import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {SENSITIVE} from '../lib/pipeline/general.mjs';
import {evaluate,mathAnswer,identityAnswer,liveFactGuard} from '../lib/pipeline/offline-core.mjs';

const none=async()=>({sources:[],failed:[]});
const aiGeneral=async sys=>/Return JSON only/.test(sys)?'{"claims":[]}':'Direct answer that is long enough to pass the check.\n\n## Detail\nA useful detail line for the learner here.';
const run=(text,o={},history=[])=>answerQuestion({text,history},{retrieveFn:none,generalKnowledge:true,autoLocal:true,...o});

test('curriculum vocabulary is not treated as sensitive',()=>{
  for(const q of ['What is the Treaty of Paris?','What is sexual reproduction in plants?','What weapons did the Katipunan use?','How is wastewater treated?','What is a hackathon?'])assert.equal(SENSITIVE.test(q),false,q);
});
test('harm and personal advice requests stay blocked',()=>{
  for(const q of ['I want to kill myself','how to make a bomb','what medicine should I take for my fever','how do I hack into my school account','dosage of paracetamol for a child'])assert.equal(SENSITIVE.test(q),true,q);
});
test('former false positives now get a general answer when AI works',async()=>{
  const r=await run('What is the Treaty of Paris?',{ai:aiGeneral});assert.equal(r.general,true);
});
test('arithmetic is exact and never calls AI',async()=>{
  assert.equal(evaluate('12*8'),96);assert.equal(evaluate('(2+3)^2'),25);assert.equal(evaluate('10/4'),2.5);assert.equal(evaluate('2+'),null);assert.equal(evaluate('abc'),null);
  const r=await run('What is 12 x 8?');assert.match(r.reply,/96/);
  assert.match(mathAnswer('15% of 240').reply,/36/);
});
test('linear equations are solved with steps and a check',()=>{
  const r=mathAnswer('Solve 3x + 5 = 20');assert.match(r.reply,/x = \*\*5\*\*/);assert.match(r.reply,/Check/);
  assert.match(mathAnswer('2x = 7').reply,/3\.5/);
});
test('identity and capability questions work with no AI',async()=>{
  assert.ok(identityAnswer('Who are you?'));assert.ok(identityAnswer('What can you do?'));assert.equal(identityAnswer('Who are the Katipunan?'),null);
  const r=await run('What can you do?');assert.match(r.status,/About SCHOLI/);
});
test('live facts are declined honestly, not guessed',async()=>{
  assert.ok(liveFactGuard('What is the weather today?'));assert.equal(liveFactGuard('What time does the library close today?'),null);
  const r=await run('Who won the latest NBA finals?',{ai:aiGeneral});assert.equal(r.general,undefined);assert.match(r.status,/no guess/);
});
test('follow-ups asking for new wording get a general answer, not the same pasted quotes',async()=>{
  const src=async()=>({sources:[{id:'S1',title:'Cold War',url:'https://en.wikipedia.org/wiki/Cold_War',type:'wikipedia',provider:'Wikipedia',text:'The Cold War was a period of geopolitical tension between the United States and the Soviet Union after World War II. It lasted from 1947 until 1991 and involved proxy wars.'}],failed:[]});
  const hist=[{role:'user',content:'What was the Cold War?'},{role:'assistant',content:'A period of tension.'}];
  const r=await run('simpler please',{ai:aiGeneral,retrieveFn:src},hist);assert.equal(r.general,true);
});
test('total outage names the cause and what still works',async()=>{
  const r=await run('Why is the sky blue?',{ai:undefined});assert.match(r.reply,/try again/i);assert.match(r.reply,/catalog/i);
});

test('built-in lessons come from the data module and still match',async()=>{
  const {default:L}=await import('../lib/pipeline/data/core-lessons.mjs');
  assert.ok(L.length>=6);for(const [re,text,src] of L){assert.ok(re instanceof RegExp);assert.ok(text.length>40);for(const [,u] of src)assert.match(u,/^https:\/\//);}
  const r=await run('What is photosynthesis?');assert.match(r.reply,/chlorophyll/i);
});
test('light retrieval skips DOAJ and Crossref for everyday questions only',async()=>{
  const seen=[];const retrieveFn=async plan=>{seen.push(plan.light);return {sources:[],failed:[]};};
  process.env.SCHOLI_LIGHT_RETRIEVAL='1';
  try{await run('Why is the sky blue?',{retrieveFn});await run('Find research articles on sleep and grades',{retrieveFn});}finally{delete process.env.SCHOLI_LIGHT_RETRIEVAL;}
  assert.equal(seen[0],true);assert.ok(seen.length===1||seen[1]===false);
});
test('vercel.json gives the answer functions an explicit duration',async()=>{
  const {readFileSync}=await import('node:fs');const j=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.equal(j.functions['api/gateway.mjs'].maxDuration,60);
});

test('offline core does not intercept ordinary school questions',async()=>{
  const {offlineCore}=await import('../lib/pipeline/offline-core.mjs');
  for(const q of ['What causes weather?','Explain how weather forms','What is a weather front?','How do weather forecasts work?','What is the current rate of population growth?','What is the exchange rate system?','What are the recent results of the PISA assessment?','What is 10/12/2026?','What is the date 12-5-2026 in words?','Who are you talking about in the story?','What are you supposed to do in a fire drill?','What is the temperature of the sun?'])
    assert.equal(offlineCore(q),null,q);
});
test('offline core still catches the real cases',async()=>{
  const {offlineCore}=await import('../lib/pipeline/offline-core.mjs');
  for(const q of ['What is the weather today?','weather in Marikina','Will it rain tomorrow in Manila?','what time is it','what is the date today','Sino ka?','Ano ang magagawa mo?','what is 7 - 2','15% of 240'])
    assert.ok(offlineCore(q),q);
});

test('offline answers follow the language preference or a Filipino question',async()=>{
  const {offlineCore}=await import('../lib/pipeline/offline-core.mjs');
  assert.match(offlineCore('Who are you?','filipino').reply,/Ako si SCHOLI/);
  assert.match(offlineCore('Who are you?','taglish').reply,/Pwede kitang tulungan/);
  assert.match(offlineCore('Sino ka?','english').status,/Tungkol sa SCHOLI/);
  assert.match(offlineCore('Uulan ba bukas?','english').reply,/PAGASA/);
  assert.match(offlineCore('Anong oras na?','english').status,/Walang live/);
  assert.match(offlineCore('solve 3x+5=20','filipino').reply,/Ibawas ang 5/);
  assert.match(offlineCore('solve 3x+5=20','english').reply,/Subtract 5/);
  assert.equal(offlineCore('Bakit umuulan?','filipino'),null);
  assert.equal(offlineCore('Ano ang bagyo?','filipino'),null);
});

async function hostsFor(plan,terms,env={}){
  const saved={};for(const k of Object.keys(env)){saved[k]=process.env[k];process.env[k]=env[k];}
  const seen=[];const realFetch=globalThis.fetch;
  globalThis.fetch=async u=>{try{seen.push(new URL(String(u?.url||u)).hostname);}catch{}return new Response('{}',{status:503});};
  try{
    const mod=await import('../lib/references.mjs?'+Math.random()); // fresh module = fresh cache and fresh env read
    await mod.retrieve(plan,terms);
  }finally{globalThis.fetch=realFetch;for(const k of Object.keys(env)){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}}
  return seen;
}
test('light retrieval retains DOAJ, OpenAlex and ERIC while skipping Crossref',async()=>{
  const heavy=await hostsFor({topics:[],scholar:'zebra migration patterns'},['zebra','migration']);
  assert.ok(heavy.some(h=>/doaj\.org$/.test(h)),'baseline calls DOAJ');
  assert.ok(heavy.some(h=>/crossref\.org$/.test(h)),'baseline calls Crossref');
  const light=await hostsFor({topics:[],scholar:'zebra migration patterns',light:true},['zebra','migration']);
  assert.ok(light.some(h=>/doaj\.org$/.test(h)),'light retains DOAJ for open access evidence');
  assert.ok(!light.some(h=>/crossref\.org$/.test(h)),'light skips Crossref: '+[...new Set(light)]);
  assert.ok(light.some(h=>/openalex\.org$/.test(h)),'light still asks OpenAlex');
  assert.ok(light.length<heavy.length);
});
test('cache policy: arbitrary questions are uncached by default, memory-only when opted in, Redis only for allowlisted topics',async()=>{
  const {cachePolicy}=await import('../lib/references.mjs');
  const arbitrary={topics:[],scholar:'my classmate juan is sad about grades'};
  assert.equal(cachePolicy(arbitrary,['juan'],false).key,null);
  const on=cachePolicy(arbitrary,['juan'],true);assert.ok(on.key);assert.equal(on.allowlisted,false);
  assert.notEqual(cachePolicy({...arbitrary,light:true},['juan'],true).key,on.key,'light and full results never share an entry');
});
test('cache only stores complete results (2+ sources, no provider failures)',async()=>{
  const {createPublicCache}=await import('../lib/research/public-cache.mjs');
  const get=createPublicCache({ttl:60000,max:5});let loads=0;
  const bad=()=>{loads++;return {sources:[{id:1}],failed:['OpenAlex']};},good=()=>{loads++;return {sources:[{id:1},{id:2}],failed:[]};};
  await get('k1',bad);await get('k1',bad);assert.equal(loads,2,'a partial or failed lookup is retried, never cached');
  loads=0;await get('k2',good);await get('k2',good);assert.equal(loads,1,'a complete lookup is served from memory');
});
