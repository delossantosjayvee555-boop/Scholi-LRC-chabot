import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,prepare} from '../lib/pipeline/answer.mjs';
import {supportRequest,explanationTopic} from '../lib/pipeline/curated-response.mjs';
import {researchRequest} from '../lib/pipeline/research.mjs';
import {ask} from '../lib/pilot/ask.mjs';

const wiki=(id,title,text)=>({id,type:'wikipedia',provider:'Wikipedia',title,url:'https://en.wikipedia.org/w/index.php?title='+title.replace(/ /g,'_')+'&oldid=1',date:{year:2026,month:1,day:1},text});
const art=(id,title,year,text,au)=>({id,type:'article',provider:'OpenAlex',title,authors:[{family:au,given:'A.'}],year,journal:'J',doi:'10.1/'+id,url:'https://doi.org/10.1/'+id,oaUrl:'https://x.org/'+id,isOpenAccess:true,text});
const DB=[
 wiki('S1','Volcano',"A volcano is an opening in a planet's crust that allows hot lava, ash and gases to escape. Volcanoes are commonly classified into several types, including shield volcanoes, stratovolcanoes, cinder cones and calderas."),
 wiki('S2','Greenhouse effect',"The greenhouse effect occurs when greenhouse gases in the atmosphere trap heat radiated from Earth's surface. The greenhouse effect warms the planet by absorbing infrared radiation. Carbon dioxide and methane are important greenhouse gases that increase the greenhouse effect."),
 art('A1','Greenhouse effect and climate awareness among students',2021,'This study examined greenhouse effect awareness among students in Quezon City. Students with higher greenhouse effect knowledge showed stronger climate action. However, the sample was limited to two schools.','Dela Cruz'),
 art('A2','Teaching the greenhouse effect in junior high school',2020,'We investigated how teaching the greenhouse effect affects understanding among junior high students. Greenhouse effect knowledge improved after inquiry lessons. Access to materials was a key factor.','Garcia'),
 wiki('S3','Online learning','Online learning offers flexibility and wider access to education. However, online learning can create isolation and distraction among students. Reliable internet access is a challenge for many online learners.'),
];
const retrieveFn=async()=>({sources:DB.map(s=>({...s})),failed:[]});
const run=(text,extra={},history=[])=>answerQuestion({text,history},{retrieveFn,autoLocal:true,generalKnowledge:true,...extra});

test('questionnaire and interview requests are built from templates, never routed to the catalog, and never retrieve',async()=>{
  let called=0;
  for(const [q,re] of [['Make a questionnaire about library services for Grade 5 pupils',/Questionnaire on library services/],['Give me interview questions for a librarian applicant',/job-interview guide/],['Gawa ka ng questionnaire tungkol sa pagbabasa',/Talatanungan/],['Make a rubric for an essay',/Analytic rubric/]]){
    const r=await answerQuestion({text:q,history:[]},{retrieveFn:async()=>{called++;return {sources:[],failed:[]};},autoLocal:true});
    assert.match(r.reply,re,q);assert.equal(r.shapeName,'instrument');assert.match(r.status,/templates, not retrieved facts/);assert.notEqual(r.intent.type,'catalog');assert.notEqual(r.intent.type,'library_info');
  }
  assert.equal(called,0);
});
test('research-method questions are answered from the curated guide with real references and a literature synthesis',async()=>{
  const r=await run('What are the types of interviews in qualitative research?');
  assert.match(r.reply,/semi-structured/);assert.match(r.reply,/Synthesis of the literature/);assert.ok(r.references.length>=3);assert.match(r.status,/verify each DOI/);assert.equal(r.references[0].kind,'curated');
  assert.match((await run("Explain slovin's formula")).reply,/\*\*300\*\*/);
});
test('a follow-up asking for examples after a method answer stays on the same method topic',async()=>{
  const r=await run('Give me examples',{},[{role:'user',content:'What is a Likert scale?'},{role:'assistant',content:'A Likert scale is...'}]);
  assert.match(r.reply,/## Examples/);assert.match(r.reply,/I enjoy reading books/);
});
test('without AI, a list question is composed from retrieved passages and every shown sentence is in a source',async()=>{
  const r=await run('List the types of volcanoes');
  assert.match(r.reply,/Shield volcanoes/);assert.match(r.status,/List from retrieved sources/);
  for(const c of r.claims)assert.ok(DB.find(s=>s.id===c.source).text.includes(c.quote));
});
test('pros and cons, yes/no and opinion questions answer in their own form without AI',async()=>{
  assert.match((await run('Pros and cons of online learning')).reply,/## Advantages/);
  const yn=await run('Is online learning effective?');assert.equal(yn.noVerdict,true);
  assert.match((await run('What do you think about online learning?')).reply,/reasonable people disagree/);
});
test('"with RRL" and "with supporting studies" add a supplementary RRL with a synthesis and APA references, and are not mistaken for bare research requests',async()=>{
  for(const q of ['Elaborate on the greenhouse effect with RRL','Explain the greenhouse effect with supporting studies and a table','What is the greenhouse effect? Support with studies.']){
    assert.equal(researchRequest(q),null,q);assert.ok(supportRequest.test(q),q);
    const r=await run(q);
    assert.match(r.reply,/Supplementary RRL|Supporting evidence and related literature|Research findings/,q);
    assert.ok(r.references.some(x=>x.url?.includes('doi.org')||x.runs),q);
  }
  assert.equal(explanationTopic('What are the effects of sleep deprivation on students? Support with studies.'),'What are the effects of sleep deprivation on students?');
});
test('a scenario question returns a framework and keeps safety wording',async()=>{
  const r=await run('Suppose a student is being bullied, what should the teacher do?');
  assert.match(r.reply,/responsible adult/);assert.match(r.reply,/not professional advice/);
});
test('when retrieval finds nothing usable, the open-concept crawl is tried and its result is labelled',async()=>{
  const thin=async()=>({sources:[wiki('S1','Volcano','A volcano erupts.')],failed:[]});
  let asked=null;
  const crawlFn=async(subject,terms,opts)=>{asked={subject,opts};return {records:[wiki('X','Volcano',"A volcano is an opening in a planet's crust that allows hot lava to escape. Volcanoes are commonly classified into several types, including shield volcanoes, stratovolcanoes, cinder cones and calderas.")].map(r=>({...r,deep:true})),failed:[]};};
  const r=await answerQuestion({text:'List the types of volcanoes',history:[]},{retrieveFn:thin,crawlFn,autoLocal:true});
  assert.ok(asked&&asked.opts.extraQueries.length>=1);assert.match(r.reply,/Stratovolcanoes/);assert.match(r.status,/open-concept crawl/);
  const noCrawl=await answerQuestion({text:'List the types of volcanoes',history:[]},{retrieveFn:thin,autoLocal:true});assert.doesNotMatch(noCrawl.status,/crawl/);
});
test('a failing crawl never breaks the answer',async()=>{
  const thin=async()=>({sources:[wiki('S1','Volcano','A volcano erupts.')],failed:[]});
  const r=await answerQuestion({text:'List the types of volcanoes',history:[]},{retrieveFn:thin,crawlFn:async()=>{throw new Error('down');},autoLocal:true});
  assert.ok(r.reply.length>10);
});
test('the model prompt receives the shape instruction and a general-knowledge prompt carries it too',async()=>{
  let seen='';
  await answerQuestion({text:'List the types of volcanoes',history:[]},{retrieveFn,autoLocal:false,ai:async(system)=>{seen=system;return '{"claims":[]}';}});
  assert.match(seen,/LIST/);
  let general='';
  await answerQuestion({text:'Pros and cons of zzzz topic',history:[]},{retrieveFn:async()=>({sources:[],failed:[]}),generalKnowledge:true,ai:async(system)=>{general=system;return '## Advantages\nSome general text about the topic that is long enough to be accepted.\n\n## Disadvantages\nMore general text about the topic that is long enough too.';}});
  assert.match(general,/PROS AND CONS/);
});
test('the ask handler reports the answer shape and works end to end with the crawler wired in',async()=>{
  const keys=['OPENCHEAP_API_KEY','OPENAI_API_KEY','OPENAI_MODEL','ANTHROPIC_API_KEY','BOTPRESS_CHAT_URL'];const saved=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);
  try{
    const r=await ask(new Request('https://scholi.example/api/ask',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:'Make a questionnaire about reading habits of Grade 6 students'}]})}),()=>{throw Error('legacy');});
    const j=await r.json();assert.equal(r.status,200);assert.equal(j.shape,'instrument');assert.match(j.reply,/Part II/);assert.ok(j.references.length>=3);
  }finally{keys.forEach((k,i)=>{if(saved[i]===undefined)delete process.env[k];else process.env[k]=saved[i];});}
});
test('prepare exposes shape without changing the existing intent for ordinary questions',()=>{
  const p=prepare({text:'What is photosynthesis?'});assert.equal(p.intent.type,'definition');assert.equal(p.shape.shape,'definition');
  assert.equal(prepare({text:'Do you have Harry Potter?'}).intent.type,'catalog');
  assert.equal(prepare({text:'What time does the library open?'}).intent.type,'library_info');
});
