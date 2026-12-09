/** Deterministic local-only benchmarks. No HTTP, AI, credentials or external provider requests. */
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {cpus,platform,arch} from 'node:os';
import {selectEvidence} from '../lib/pipeline/answer.mjs';
import {bm25Scores} from '../lib/research/hybrid-ranking.mjs';
import {createPublicCache} from '../lib/research/public-cache.mjs';
import {createDistributedCache} from '../lib/research/distributed-cache.mjs';
import {createProviderRunner} from '../lib/research/provider-resilience.mjs';
import '../public/scholi-metadata-library.js';
import '../public/scholi-semantic.js';
const {ScholiMetadataLibrary:local,ScholiSemantic:semantic}=globalThis;
const ms=v=>Math.round(v*1000)/1000;
const stats=values=>{const sorted=[...values].sort((a,b)=>a-b),p=x=>ms(sorted[Math.max(0,Math.ceil(x*sorted.length)-1)]||0);return {samples:sorted.length,meanMs:ms(sorted.reduce((a,b)=>a+b,0)/sorted.length),p50Ms:p(.5),p95Ms:p(.95),maxMs:p(1)};};
const timed=(fn,n)=>{const times=[];for(let i=0;i<n;i++){const start=performance.now();fn(i);times.push(performance.now()-start);}return stats(times);};
const topics=['reading literacy','climate change','biodiversity','agriculture','education','philippine history'];
const records=n=>Array.from({length:n},(_,i)=>({id:'S'+i,title:topics[i%topics.length]+' synthetic record '+i,venue:'Synthetic Journal',authors:[{name:'Fixture Author'}],year:2024,provider:'OpenAlex',url:'https://example.org/fixture/'+i,doi:'10.1234/fixture'+i,savedAt:i,type:'article',isOpenAccess:true,text:topics[i%topics.length]+' synthetic evidence for algorithm testing only.'}));
const report={environment:{node:process.version,platform:platform(),architecture:arch(),logicalCpus:cpus().length},scope:'Synthetic data; in-process simulation; no external calls; not a live capacity test',local:[],ranking:[],concurrency:[],quality:{},resilience:{}};
for(const count of [16,100,300]){
 const data=records(count),exact=local.createIndex(),sem=semantic.createIndex();
 const indexing=timed(()=>{exact.update(data);sem.update(data);},1);
 const update=timed(i=>{const changed=[...data];changed[0]={...data[0],title:'reading literacy update '+i};exact.update(changed);sem.update(changed);},30);
 const keyword=timed(i=>assert.ok(exact.search(topics[i%topics.length]).length),100);
 const concept=timed(()=>assert.ok(sem.discover('pagbabago ng klima').matches.length),100);
 report.local.push({records:count,indexing,incrementalUpdate:update,exact:keyword,semantic:concept});
}
// Raw scoring stress only: the production local library remains capped at 300;
// online retrieval normally supplies a small candidate set, not 100k works.
for(const count of [1000,10000,100000]){
 const data=records(count);const ranking=timed(()=>{const scores=bm25Scores(data,['reading','literacy']);assert.equal(scores.length,count);assert.ok(scores[0]>scores[1]);},count===100000?3:5);
 report.ranking.push({syntheticCandidates:count,bm25:ranking,heapUsedMB:ms(process.memoryUsage().heapUsed/1e6)});
}
for(const count of [40,1000,10000]){
 const data=records(count);const evidence=timed(()=>{const found=selectEvidence(data,'reading literacy');assert.ok(found.length<=9);assert.ok(found.every(r=>r.title.includes('reading literacy')));},count===10000?3:10);
 report.ranking.push({syntheticCandidates:count,evidenceSelection:evidence});
}
const fixture=records(24),queries=topics.map(q=>({q,ids:new Set(fixture.filter(r=>r.title.startsWith(q)).map(r=>r.id))}));
let tp=0,total=0,relevant=0;
for(const {q,ids} of queries){const found=selectEvidence(fixture,q);tp+=found.filter(r=>ids.has(r.id)).length;total+=found.length;relevant+=ids.size;}
report.quality={queries:queries.length,precision:tp/total,recall:tp/relevant,returned:total,relevant,syntheticOnly:true};
// Fake Redis implements only the commands used by the existing cache. No network.
for(const users of [50,100,250,500]){
 const kv=new Map();let operations=0,loads=0;const fake=async(_url,opt)=>{operations++;const [cmd,k,v,...rest]=JSON.parse(opt.body);let result=null;if(cmd==='GET')result=kv.get(k)??null;else if(cmd==='SET'){if(!rest.includes('NX')||!kv.has(k)){kv.set(k,v);result='OK';}}else if(cmd==='EVAL'){if(kv.get(rest[0])===rest[1]){kv.delete(rest[0]);result=1;}}return Response.json({result});};
 const env={UPSTASH_REDIS_REST_URL:'https://cache.example.test',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 const instances=Array.from({length:10},()=>{const l=createPublicCache(),s=createDistributedCache({env,fetchFn:fake});return ()=>l('public-topic',()=>s('public-topic',async()=>{loads++;await new Promise(r=>setTimeout(r,25));return {sources:records(6),failed:[]};}));});
 const start=performance.now(),latencies=[];await Promise.all(Array.from({length:users},async(_,i)=>{const t=performance.now();const r=await instances[i%10]();assert.equal(r.sources.length,6);latencies.push(performance.now()-t);}));
 assert.equal(loads,1);report.concurrency.push({users,simulatedInstances:10,completed:latencies.length,providerLoads:loads,cacheOperations:operations,wallMs:ms(performance.now()-start),latency:stats(latencies)});
}
let now=0,calls=0;const run=createProviderRunner({clock:()=>now,cooldown:100});
 for(let i=0;i<3;i++)await run('fixture',async()=>{calls++;throw Error('outage');},50);
 await run('fixture',async()=>{calls++;return ['unexpected'];},50);assert.equal(calls,3);
 now=101;const recovered=await run('fixture',async()=>['recovered'],50);assert.equal(recovered.values[0],'recovered');
 const slow=await run('slow',()=>new Promise(()=>{}),15);assert.equal(slow.failed,'slow');report.resilience={outageCallsBeforeBreaker:3,blockedCalls:1,recovery:true,timeoutDetected:true};
console.log(JSON.stringify(report,null,2));
