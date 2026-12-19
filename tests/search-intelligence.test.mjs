import test from 'node:test';
import assert from 'node:assert/strict';
import {expandArticle} from '../lib/research/open-passages.mjs';
import {crawlTopic} from '../lib/research/open-concept.mjs';
import {advance,indexedMetadata} from '../lib/research/collection.mjs';
import {indexRecords,together} from '../lib/research/discovery.mjs';
import {resolveDoi,published} from '../lib/research/bibliography.mjs';
import {normalizeDoi} from '../lib/research/normalize.mjs';
import {doiLookup} from '../lib/tools.mjs';
import {federate,breaker} from '../lib/search/federated.mjs';
import {selectEvidence} from '../lib/pipeline/answer.mjs';
import {dedupeSources} from '../lib/references.mjs';
import {searchPhilippinePapers} from '../lib/research/filipiniana.mjs';
import handler,{__test} from '../api/metadata.mjs';

const text='Reading comprehension develops as students connect prior knowledge to the new ideas in a written passage.';
const article={title:'Reading comprehension',pmcid:'PMC123',doi:'10.1234/test',isOpenAccess:true,text:'abstract'};
const xml='<article><front><article-id pub-id-type="pmcid">PMC123</article-id><article-id pub-id-type="doi">10.1234/test</article-id><license xlink:href="https://creativecommons.org/licenses/by/4.0/"></license></front><body><p>'+text+'</p><p>Unrelated paragraph.</p></body><back><p>References</p></back></article>';
const serve=body=>new Response(body,{headers:{'content-type':'application/xml'}});
test('full text requires matching identities, explicit reusable rights and relevant body text',async()=>{
 const r=await expandArticle(article,['reading'],async()=>serve(xml));
 assert.equal(r.evidenceLevel,'full_text');assert.equal(r.text,text);
 for(const bad of [xml.replace('by/','by-nc/'),xml.replace('PMC123','PMC124'),xml.replace('/test','/other'),xml.replace('Reading','Writing')]){
   assert.equal(await expandArticle(article,['reading'],async()=>serve(bad)),article);
 }
 const withdrawn=await expandArticle(article,['reading'],async()=>serve(xml.replace('article>','article article-type="retraction">')));
 assert.equal(withdrawn.retracted,true);
 let calls=0;
 await expandArticle({...article,pmcid:'https://evil.invalid'},[],async()=>calls++);
 assert.equal(calls,0);
});
test('NCBI fallback uses numeric IDs only and preserves abstracts on outage',async()=>{
 const result=await expandArticle(article,['reading'],async u=>{
   if(u.includes('ebi.ac.uk'))return new Response('',{status:503});
   assert.equal(new URL(u).hostname,'eutils.ncbi.nlm.nih.gov');
   return serve(xml.replace(' xlink:href="https://creativecommons.org/licenses/by/4.0/">','><ali:license_ref>https://creativecommons.org/licenses/by/4.0/</ali:license_ref>'));
 });
 assert.equal(result.text,text);
 assert.equal(await expandArticle(article,['reading'],async()=>{throw Error()}),article);
});
test('OpenConcept keeps ERIC and licensed Europe PMC results when Wikimedia is unavailable',async()=>{
 const fetchImpl=async u=>{
   if(u.includes('ies.ed.gov'))return Response.json({response:{docs:[{id:'ED123',title:'Reading education',description:text,author:['Jane Doe']}]}});
   if(u.includes('fullTextXML'))return serve(xml);
   if(u.includes('ebi.ac.uk'))return Response.json({resultList:{result:[{...article,abstractText:text,isOpenAccess:'Y',authorList:{author:[{lastName:'Santos'}]}}]}});
   return new Response('',{status:503});
 };
 const r=await crawlTopic('reading education',['reading'],{academic:true,maxPages:2,fetchImpl});
 assert.deepEqual(r.records.map(x=>x.provider),['ERIC','Europe PMC']);
 assert.equal(r.records[1].evidenceLevel,'full_text');
});
test('index favors direct results while expanding related Filipino concepts',async()=>{
 const search=indexRecords([{title:'Seismic waves'},{title:'Lindol'},{title:'Cooking'}]);
 assert.deepEqual(search('lindol').map(r=>r.title),['Lindol','Seismic waves']);
 const hits=await indexedMetadata('education');
 assert.ok(hits.length&&hits.every(r=>r.snapshot&&!r.abstract&&r.doi));
});
test('rolling checkpoints retain distinct DOIs and resume on the same batch after an outage',async()=>{
 const load=async()=>({ok:true,records:[article,article],done:false});
 const state=await advance({},load);
 assert.equal(state.records.length,1);assert.equal(state.pages['ph:literacy'],2);
 assert.equal(state.records[0].text,undefined);
 await assert.rejects(advance(state,async()=>{throw Error('offline')}));
 assert.equal(state.cursor,1);
 const next=await advance({...state,cursor:24},async o=>{assert.equal(o.page,2);return load();});
 assert.equal(next.pages['ph:literacy'],3);
});
test('scheduled metadata updates require the cron secret',async()=>{
 const res={setHeader(){},end(){}};
 await handler({method:'GET',query:{refresh:'1'},headers:{}},res);
 assert.equal(res.statusCode,403);
});
test('concurrent lookups share work, isolate results and never cache a failure',async()=>{
 let calls=0;
 const load=async()=>{calls++;return {items:[]};};
 const [a,b]=await Promise.all([together(fetch,'key',load),together(fetch,'key',load)]);
 a.items.push(1);assert.equal(calls,1);assert.deepEqual(b.items,[]);
 await assert.rejects(together(fetch,'key',async()=>{throw Error('offline')}));
 await together(fetch,'key',load);assert.equal(calls,2);
});
test('federation starts unique providers concurrently and interleaves independent databases',async()=>{
 breaker.reset();
 const calls=[];
 const result=await federate(['openalex','crossref','openalex'],'reading',{fetchImpl:async u=>{
   calls.push(u);
   if(u.includes('openalex')){
    await new Promise(r=>setTimeout(r,15));
    return Response.json({results:[{title:'First result'},{title:'Second result'}]});
   }
   return Response.json({message:{items:[{title:['Other result']}]}});
 }});
 assert.equal(calls.length,2);
 assert.deepEqual(result.docs.map(r=>r.title),['First result','Other result','Second result']);
});
test('Filipiniana also searches repositories for PH-affiliated works',async()=>{
 const urls=[];
 await searchPhilippinePapers('reading',{fetchImpl:async u=>{urls.push(new URL(u));return Response.json({results:[]});}});
 assert.ok(urls.some(u=>/locations.source.type:repository,authorships.institutions.country_code:PH/.test(u.searchParams.get('filter'))));
});
test('DOI resolution does not follow publisher redirects or accept a mismatched Crossref title record',async t=>{
 assert.equal(normalizeDoi('doi:10.1234/X(1).'),'10.1234/x(1)');
 assert.equal(await resolveDoi('10.1234/test',async(u,o)=>{
   assert.equal(o.redirect,'manual');return new Response(null,{status:302,headers:{location:'https://example.org/'}});
 }),'resolved');
 assert.equal(await resolveDoi('10.1234/test',async()=>new Response(null,{status:410})),'broken');
 assert.equal(await resolveDoi('10.1234/test',async()=>new Response(null,{status:429})),'unconfirmed');
 t.mock.method(globalThis,'fetch',async()=>Response.json({message:{title:['Unrelated work'],DOI:'10.1234/wrong'}}));
 await assert.rejects(doiLookup({doi:article.doi}),/mismatched/);
});
test('bibliography preserves precision, normalizes names and excludes withdrawn duplicates',()=>{
 assert.deepEqual(published({publication_date:'2023-02-29',publication_year:2023}),{year:2023,publicationDate:'2023'});
 const r=__test.normalizeCrossref({DOI:article.doi,title:['Study'],author:[{family:' De  Leon ',given:'Maria'},{family:'De Leon',given:'Maria'}],publisher:'  UP   Press  ','published-online':{'date-parts':[[2024,2,29]]}});
 assert.equal(r.publisher,'UP Press');assert.equal(r.publicationDate,'2024-02-29');assert.equal(r.authors.length,1);
 assert.equal(__test.dedupe([r,{...r,retracted:true}]).length,0);
 assert.equal(__test.dedupe([r,{...r,doi:'10.1234/other'}]).length,2);
});
test('ranking rewards current evidence and excludes broken links and retracted duplicates',()=>{
 const r={...article,url:'https://example.org/',type:'article',text,year:2010,id:'S1'};
 assert.equal(dedupeSources([r,{...r,retracted:true}]).length,0);
 const ranked=selectEvidence([r,{...r,id:'S2',year:new Date().getFullYear()},{...r,id:'S3',linkStatus:'broken'}],'reading comprehension');
 assert.deepEqual(ranked.map(x=>x.id),['S2','S1']);
});

test('cron runs once per day with configured storage and never stores abstracts',async t=>{
 const previous=process.env;
 t.after(()=>{process.env=previous;});
 process.env={...previous,CRON_SECRET:'fixture',SCHOLI_METADATA_REFRESH:'1',UPSTASH_REDIS_REST_URL:'https://redis.example.org',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 let saved=null,loads=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   if(new URL(url).hostname==='api.openalex.org'){
     loads++;
     return Response.json({results:[{title:'Education and learning',doi:article.doi,publication_year:2023,is_retracted:false,open_access:{is_oa:true},abstract_inverted_index:{private:[1]}}]});
   }
   const [op,key,value]=JSON.parse(options.body);
   if(op==='GET')return Response.json({result:saved});
   if(!key.endsWith(':lock'))saved=value;
   return Response.json({result:'OK'});
 });
 const req={method:'GET',query:{refresh:'1'},headers:{authorization:'Bearer fixture'}};
 const res={setHeader(){},end(data){this.data=JSON.parse(data);}};
 await handler(req,res);assert.equal(res.data.records,1);
 await handler(req,res);assert.equal(res.data.updated,false);
 assert.equal(loads,1);assert.doesNotMatch(saved,/abstract|private/);
 delete process.env.UPSTASH_REDIS_REST_TOKEN;
 await handler(req,res);assert.equal(res.data.enabled,false);
});

test('metadata discovery uses the bundled index during provider downtime',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('offline');});
 const res={setHeader(){},end(data){this.data=JSON.parse(data);}};
 await handler({method:'POST',headers:{},body:{query:'education'}},res);
 assert.equal(res.statusCode,200);
 assert.ok(res.data.records.length&&res.data.records.every(r=>r.snapshot&&!r.abstract));
});
