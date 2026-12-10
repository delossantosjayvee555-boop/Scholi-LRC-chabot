/** Local synthetic routing benchmark only: no browser, network, provider or AI calls. */
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import '../public/scholi-home-retrieval.js';
import '../public/scholi-metadata-library.js';
import '../public/scholi-semantic.js';
const records=Array.from({length:300},(_,i)=>({id:'fixture'+i,title:i%2?'Reading comprehension':'Climate change',venue:'Fixture Journal',authors:[],provider:'OpenAlex',url:'https://example.org/'+i,savedAt:i}));
const exact=globalThis.ScholiMetadataLibrary.createIndex(),semantic=globalThis.ScholiSemantic.createIndex();exact.update(records);semantic.update(records);
let lookups=0;const engine=globalThis.ScholiHomeRetrieval.create({lesson:()=>null,search:async(mode,q)=>{lookups++;return mode==='exact'?{records:exact.search(q)}:semantic.discover(q);}});
const plan=globalThis.ScholiHomeRetrieval.plan,times=[];
for(let i=0;i<200;i++){const t=performance.now();const r=await engine.localResult(plan('Find research papers on pag-unawa sa binasa'));assert.equal(r.savedMetadata.length,6);assert.equal(r.references.length,0);times.push(performance.now()-t);}
const before=lookups;for(let i=0;i<200;i++)assert.equal(await engine.localResult(plan('Do you have books about climate change?')),null);assert.equal(lookups,before);
times.sort((a,b)=>a-b);console.log(JSON.stringify({records:300,localQueries:200,p50Ms:times[99],p95Ms:times[189],ordinaryQueries:200,ordinaryLocalLookups:lookups-before,networkRequests:0,scope:'synthetic in-process; excludes worker, storage, rendering and network latency'},null,2));
