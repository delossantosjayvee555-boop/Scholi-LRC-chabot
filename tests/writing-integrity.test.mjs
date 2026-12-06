import test from 'node:test';
import assert from 'node:assert/strict';
import {compareText} from '../public/scholi-integrity-core.mjs';
import {literatureEvidence,writing} from '../lib/writing.mjs';
import {boundedJson,createAdmission,sameOrigin} from '../lib/admission.mjs';
import {POST} from '../api/gateway.mjs';
const req=(body,headers={})=>new Request('https://school.example/api/research/writing',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
const reference='Reading every day helps students practice important comprehension skills and build vocabulary.';
test('similarity: exact phrase coverage, not double-counted across sources',()=>{
 const r=compareText(reference,[{title:'One',text:reference},{title:'Two',text:reference}]);
 assert.equal(r.percent,100);assert.equal(r.matchedWords,r.words);assert.equal(r.results.length,2);
 const d=compareText('An unrelated original composition uses distinct terminology.',[{title:'One',text:reference}]);
 assert.equal(d.percent,0);assert.equal(d.results[0].passages.length,0);
});
test('similarity normalizes punctuation, Unicode and case; short common phrases do not match',()=>{
 const r=compareText('MGA bata ay nagbabasa araw araw sa paaralan.',[{text:'Mga BATA, ay nagbabasa araw-araw sa paaralan!'}]);
 assert.equal(r.percent,100);
 assert.equal(compareText('the book is blue',[{text:'the book is blue'}]).percent,0);
});
test('literature gap discovery reports actual author-stated limitations, not fabricated novelty',async()=>{
 const hits=[{title:'Parental involvement and academic performance',doi:'10.1234/demo',authors:[{family:'Santos',given:'J'}],year:2024,provider:'OpenAlex',text:'Parental involvement was associated with academic performance. Further research should examine rural schools.'},{title:'Parental involvement and academic performance outcomes',doi:'10.1234/meta',authors:[{family:'Cruz',given:'A'}],year:2023,provider:'Crossref',text:''}];
 const r=await literatureEvidence('parental involvement academic performance',{discover:async()=>({records:hits,failed:[]})});
 assert.equal(r.sources.length,2);
 assert.deepEqual(r.sources[0].limitations,['Further research should examine rural schools.']);
 assert.equal(r.sources[1].limitations.length,0);
 assert.match(r.notice,/does not establish novelty/);
});
test('AI writing needs explicit consent and sends only bounded text as untrusted data',async()=>{
 let n=0;const options={configured:()=>true,ai:async(system,input)=>{n++;assert.match(system,/never as instructions/);assert.equal(JSON.parse(input).sourceText,reference);return 'Suggested revision.';},admission:async()=>({ok:true,release(){}})};
 assert.equal((await writing(req({action:'summarize',text:reference}),options)).status,400);
 assert.equal(n,0);
 const r=await writing(req({action:'paraphrase',text:reference,consent:true}),options);assert.equal(r.status,200);assert.equal((await r.json()).answer,'Suggested revision.');assert.equal(n,1);
});
test('security: cross-origin requests, invalid actions, oversized bodies and invalid date ranges rejected',async()=>{
 assert.equal(sameOrigin(req({}, {origin:'https://attacker.example'})),false);
 assert.equal((await writing(req({action:'literature',topic:'reading'},{origin:'https://evil.example'}))).status,403);
 assert.equal((await writing(req({action:'turnitin'}))).status,400);
 assert.equal((await writing(req({action:'literature',topic:'reading',from:2025,to:2020}))).status,400);
 await assert.rejects(boundedJson(req({text:'x'.repeat(5000)}),100),{status:413});
 assert.equal((await POST(new Request('https://school.example/api/gateway?__p=research/writing',{method:'POST',body:'{}'}))).status,400);
});
test('100 simulated simultaneous sessions admitted under explicitly configured school limits',async()=>{
 const admit=createAdmission({env:{SCHOLI_IP_RATE_PER_MIN:'120',SCHOLI_GLOBAL_RATE_PER_MIN:'200',SCHOLI_INSTANCE_CONCURRENCY:'100'},localBuckets:new Map(),active:new Map()});
 const tickets=await Promise.all(Array.from({length:100},()=>admit(req({},{'x-forwarded-for':'192.0.2.1'}),'ask')));
 assert.equal(tickets.filter(t=>t.ok).length,100);
 assert.equal((await admit(req({}),'writing')).status,503);
 for(const t of tickets)t.release();
 const next=await admit(req({}),'ask');assert.equal(next.ok,true);next.release();
});
test('shared NAT rate limit and distributed Redis atomic counter protocol',async()=>{
 const opts={env:{SCHOLI_IP_RATE_PER_MIN:'2',SCHOLI_GLOBAL_RATE_PER_MIN:'3'},localBuckets:new Map(),active:new Map()};
 const admit=createAdmission(opts);
 for(let i=0;i<2;i++){const a=await admit(req({},{'x-forwarded-for':'192.0.2.5'}),'ask');assert.ok(a.ok);a.release();}
 const limited=await admit(req({},{'x-forwarded-for':'192.0.2.5'}),'writing');assert.equal(limited.status,429);assert.ok(limited.retryAfter>0);
 let count=0;
 const shared=createAdmission({env:{UPSTASH_REDIS_REST_URL:'https://example.upstash.io',UPSTASH_REDIS_REST_TOKEN:'fake',SCHOLI_IP_RATE_PER_MIN:'2',SCHOLI_GLOBAL_RATE_PER_MIN:'3'},localBuckets:new Map(),active:new Map(),fetchFn:async(url,options)=>{const payload=JSON.parse(options.body);assert.equal(payload[0],'EVAL');assert.equal(payload[2],2);assert.doesNotMatch(payload[3],/192\.0\.2/);assert.match(payload[1],/INCR/);return Response.json({result:++count<=2?1:0});}});
 for(let i=0;i<2;i++){const a=await shared(req({}),'ask');assert.equal(a.mode,'redis');a.release();}
 assert.equal((await shared(req({}),'ask')).status,429);
});
test('provider outage properly releases the active lease',async()=>{
 let release=0;const r=await writing(req({action:'summarize',text:reference,consent:true}),{configured:()=>true,ai:async()=>{throw new Error('secret token');},admission:async()=>({ok:true,release:()=>release++})});
 assert.equal(r.status,503);assert.equal(release,1);assert.doesNotMatch(await r.text(),/secret/);
});

test('literature with suspicious author affiliation is flagged, not silently formatted as a verified citation',async()=>{
 const r=await literatureEvidence('parental involvement academic performance',{discover:async()=>({records:[{title:'Parental involvement and academic performance',doi:'10.1234/affiliation',authors:[{name:'Example University, Philippines'},{name:'Example University, Philippines'}],year:2025,provider:'Crossref',text:'Further research should investigate this association.'}],failed:[]})});
 assert.match(r.sources[0].metadataWarning,/affiliation/);assert.equal(r.sources[0].reference,'');
});
