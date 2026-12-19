import {chatHeaders} from './chat-fixture.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {toStructured,scrub} from '../lib/pipeline/general.mjs';
import {deepResearch,buildFramework,heuristicFramework,sanitizeFramework} from '../lib/pipeline/deep-research.mjs';
import * as gateway from '../api/gateway.mjs';
const none=async()=>({sources:[],failed:[]});
const gk=async(sys)=>/general knowledge/.test(sys)?'Bees turn nectar into honey. See https://fake.example (Smith, 2020)\n\n## How it works\nWorkers collect nectar [1].':'{"claims":[]}';

test('unverifiable questions get a labelled general-knowledge answer when enabled',async()=>{
 const r=await answerQuestion({text:'why do bees make honey',history:[]},{ai:gk,retrieveFn:none,generalKnowledge:true});
 assert.equal(r.general,true);assert.match(r.reply,/^General knowledge:/);assert.match(r.status,/not checked against retrieved sources/);
 assert.doesNotMatch(r.reply,/https?:|Smith|\[1\]/);assert.deepEqual(r.references,[]);
});
test('default behaviour (flag off) is unchanged',async()=>{
 const r=await answerQuestion({text:'why do bees make honey',history:[]},{ai:gk,retrieveFn:none});
 assert.equal(r.status,'Insufficient supporting evidence');
});
test('sensitive topics never use the general-knowledge tier',async()=>{
 const r=await answerQuestion({text:'what is the lethal dose of a drug',history:[]},{ai:gk,retrieveFn:none,generalKnowledge:true});
 assert.notEqual(r.general,true);
});
test('scrub removes links, author-year and bracket citations',()=>{
 assert.equal(scrub('A https://x.y/z B (Lee et al., 2019) C [2]').replace(/\s+/g,' '),'A B C');
 assert.equal(toStructured('short'),null);
});
const retrieveFn=async()=>({sources:[{id:'S1',title:'Photosynthesis',type:'educational',provider:'OpenStax',url:'https://openstax.org/p',text:'Photosynthesis is the process by which plants use light energy to make sugars from carbon dioxide and water. Chlorophyll in chloroplasts absorbs light energy. Oxygen is released as a byproduct of photosynthesis in plants.'}],failed:[]});
test('deep research combines library and web sources and drops unknown citations',async()=>{
 const web={x:async()=>[{title:'Web page',url:'https://example.org/a',snippet:'Plants make food using sunlight.',provider:'Firecrawl'},{title:'Bad',url:'http://insecure.example',snippet:'x',provider:'Firecrawl'}]};
 const ai=async()=>JSON.stringify({overview:'Plants make food from light.',sections:[{title:'Process',body:'Light drives sugar production.',cite:['S1','W1','S9']}],viewpoints:['Details vary by plant.'],next_steps:['Read the OpenStax chapter.']});
 const r=await deepResearch('photosynthesis in plants',{ai,retrieveFn,web});
 assert.match(r.reply,/^Deep research:/);assert.match(r.reply,/\[S1\] \[W1\]/);assert.doesNotMatch(r.reply,/S9/);
 assert.ok(r.sources.find(s=>s.id==='S1'&&s.verified)&&r.sources.find(s=>s.id==='W1'&&!s.verified));
});
test('deep research falls back to a digest without AI and reports no-source cases',async()=>{
 const r=await deepResearch('photosynthesis in plants',{retrieveFn,web:{}});
 assert.match(r.status,/source digest/);
 const e=await deepResearch('zzzz qqqq',{retrieveFn:none,web:{}});
 assert.deepEqual(e.sources,[]);
 await assert.rejects(()=>deepResearch('a',{retrieveFn,web:{}}),/topic/);
});
test('framework: heuristic, AI and sanitising',async()=>{
 const h=heuristicFramework('Effect of reading habits on comprehension among grade 6 learners');
 assert.deepEqual(h.nodes.slice(0,2).map(n=>n.type),['independent','dependent']);assert.ok(h.edges.length>=3);
 const ai=async()=>JSON.stringify({title:'T',nodes:[{id:'1',label:'<b>Sleep</b>',type:'independent'},{id:'2',label:'Grades',type:'dependent'},{id:'3',label:'Stress',type:'weird'}],edges:[{from:'1',to:'2',label:'predicts'},{from:'1',to:'1'},{from:'1',to:'99'}]});
 const f=await buildFramework('sleep and grades',{ai});
 assert.equal(f.nodes[0].label,'Sleep');assert.equal(f.nodes[2].type,'concept');assert.equal(f.edges.length,1);
 assert.equal(sanitizeFramework({nodes:Array.from({length:30},(_,i)=>({label:'n'+i}))}).nodes.length,14);
});
test('gateway serves /api/deep-research and reports providers without secrets',async(t)=>{
 process.env.PERPLEXITY_API_KEY='secret-key';
 const r=await gateway.GET(new Request('https://x.test/api/gateway?__p=deep-research'));
 const j=await r.json();assert.equal(j.providers.perplexity,true);assert.doesNotMatch(JSON.stringify(j),/secret-key/);
 delete process.env.PERPLEXITY_API_KEY;
 const p=await gateway.POST(new Request('https://x.test/api/gateway?__p=deep-research',{method:'POST',headers:chatHeaders(t),body:JSON.stringify({mode:'framework',query:'effect of sleep on grades'})}));
 assert.equal(p.status,200);assert.ok((await p.json()).framework.nodes.length>=3);
});

import {readFileSync} from 'node:fs';
test('index.html has unique ids for the dialog and admin date, the deep-research hook and the owl logo',()=>{
 const h=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.equal((h.match(/id="rd"/g)||[]).length,1);assert.match(h,/id="rdate"/);
 assert.match(h,/\/api\/deep-research/);assert.match(h,/owl-glasses/);
 for(const f of ['framework.html','scholi-pro.css'])assert.ok(readFileSync(new URL('../public/'+f,import.meta.url),'utf8').length>500);
});
