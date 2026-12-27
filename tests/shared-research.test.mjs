import test from 'node:test';
import assert from 'node:assert/strict';
import {citations,books,openLinks} from '../lib/research/shared.mjs';
import {federate} from '../lib/search/federated.mjs';
import {study} from '../lib/study.mjs';

test('citation selection filters withdrawn, duplicate and unsafe records',()=>{
 const row={title:'Climate education',doi:'10.1234/ABC',authors:[{family:'Reyes',given:'Ana'}],year:2024};
 const out=citations([row,{...row,doi:'https://doi.org/10.1234/abc',isOpenAccess:true,oaUrl:'https://example.org/open'},{...row,doi:null,url:'https://example.org/'},{title:'Unavailable',url:'javascript:alert(1)'},{...row,doi:'10.1234/withdrawn',retracted:true},{...row,doi:'10.1234/withdrawn'}],'climate');
 assert.equal(out.length,1);
 assert.equal(out[0].oaUrl,'https://example.org/open');
 assert.deepEqual(out[0].authors,['Reyes, A.']);
});
test('book indexes isolate credentials and tolerate partial outage',async()=>{
 const calls=[];
 const rows=await books('reading',{env:{GOOGLE_BOOKS_API_KEY:'fixture',SCHOLI_GOOGLE_BOOKS_APPROVED:'1'},fetchImpl:async(url,init)=>{
  calls.push([new URL(url).hostname,url.includes('fixture'),init.redirect]);
  if(url.includes('archive.org'))throw Error();
  return Response.json({docs:[{title:'Reading',key:'/works/123'}],items:[]});
 }});
 assert.equal(rows.length,1);
 assert.deepEqual(calls.filter(x=>x[1]),[['www.googleapis.com',true,'error']]);
});
test('PubMed authenticates both calls without forwarding its key to other indexes',async()=>{
 const calls=[];
 await federate(['pubmed','semanticscholar'], 'health',{env:{NCBI_API_KEY:'fixture',SEMANTIC_SCHOLAR_API_KEY:'dummy',SCHOLI_SEMANTIC_SCHOLAR_APPROVED:'1'},fetchImpl:async(url,init)=>{
  calls.push([new URL(url).hostname,url.includes('fixture'),init.redirect]);
  return Response.json({esearchresult:{idlist:['123']},result:{},data:[]});
 }});
 assert.equal(calls.length,3);
 for(const [host,key,redirect] of calls){assert.equal(key,host==='eutils.ncbi.nlm.nih.gov');assert.equal(redirect,'error')}
});
test('Unpaywall enrichment caps requests and leaves closed papers alone',async()=>{
 let calls=0;
 const rows=await openLinks([1,2,3].map(i=>({doi:'10.1234/'+i})),{email:'library@example.org',fetchImpl:async()=>Response.json({is_oa:++calls===1,best_oa_location:{url:'https://example.org/free'}})});
 assert.equal(calls,2);assert.equal(rows.filter(x=>x.oaUrl).length,1);
});
test('Studio rejects missing consent and identifiers, never transmits passages or prompts AI',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async url=>{
  calls.push(String(url));
  return Response.json({message:{items:[{title:['Plant biology'],DOI:'10.1234/bio'}]},docs:[],results:[],data:[]});
 });
 const submit=body=>study(new Request('https://test.local/api/study',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({task:'research',passages:'PRIVATE',question:'plants',...body})}),{gate:async()=>({ok:true}),ai:()=>assert.fail()});
 assert.equal((await submit({})).status,400);
 assert.equal((await submit({consent:true,question:'test@example.org'})).status,400);
 assert.equal(calls.length,0);
 const res=await submit({consent:true});
 assert.equal(res.status,200);
 assert.ok((await res.json()).records.some(r=>r.doi==='10.1234/bio'));
 assert.ok(calls.length&&!calls.some(url=>url.includes('PRIVATE')));
});

test('signed synthetic Studio session searches through the gateway without leaking private inputs',async t=>{
 const {POST}=await import('../api/gateway.mjs');
 const {chatHeaders}=await import('./chat-fixture.mjs');
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(String(url)==='https://redis.invalid')return Response.json({result:1});
  calls.push([String(url),init?.headers]);
  return Response.json({message:{items:[{title:['Plant growth'],DOI:'10.1234/plant'}]},docs:[],results:[],data:[]});
 });
 const headers=chatHeaders(t);
 const submit=(auth,origin='https://school.test')=>POST(new Request('https://school.test/api/gateway?__p=study',{
  method:'POST',headers:{...auth,origin,'content-type':'application/json'},
  body:JSON.stringify({task:'research',consent:true,question:'plant growth',passages:'PRIVATE_DOCUMENT',history:['PRIVATE_HISTORY']})
 }));
 assert.equal((await submit({})).status,401);
 assert.equal((await submit(headers,'https://other.test')).status,403);
 assert.equal(calls.length,0);
 const response=await submit(headers);
 assert.equal(response.status,200);
 assert.ok((await response.json()).records.some(r=>r.doi==='10.1234/plant'));
 assert.ok(calls.length>0);
 assert.doesNotMatch(JSON.stringify(calls),/PRIVATE_|scholi-chat|reader@example/);
});
test('keys alone do not authorize commercial use of restricted indexes',async()=>{
 const env={CORE_API_KEY:'fixture',SEMANTIC_SCHOLAR_API_KEY:'fixture',GOOGLE_BOOKS_API_KEY:'fixture'};
 const hosts=[];
 const fetchImpl=async url=>{
   hosts.push(new URL(url).hostname);
   return Response.json({docs:[],response:{docs:[]}});
 };
 const result=await federate(['core','semanticscholar'],'plants',{fetchImpl,env});
 assert.equal(result.skipped.length,2);
 await books('plants',{env,fetchImpl});
 assert.deepEqual(hosts.sort(),['archive.org','openlibrary.org']);
});
