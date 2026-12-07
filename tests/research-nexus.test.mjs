import test from 'node:test';import assert from 'node:assert/strict';
import {REGISTRY,summary,bySource} from '../lib/research/registry.mjs';
import {normalizeDoi,canonicalRecord,mergeRecords} from '../lib/research/normalize.mjs';
import {assertSafeUrl,isPrivateHost,redirectIsSafe} from '../lib/security/safe-url.mjs';
import {analyzeSimilarity} from '../public/scholi-integrity-core.mjs';
const SRC='Reading comprehension develops when learners practice retrieval, discuss ideas with peers, and connect new vocabulary to prior knowledge across many different subjects every single school year.';
const OTHER='Typhoon preparedness in coastal municipalities depends on early warning systems, evacuation drills, community volunteers, and reliable communication between barangay officials and national agencies during emergencies.';
test('registry: unique ids, honest statuses, nothing claims live verification',()=>{
 assert.equal(new Set(REGISTRY.map(s=>s.id)).size,REGISTRY.length);assert.ok(REGISTRY.every(s=>s.verifiedLive===false&&s.url.startsWith('https://')));
 assert.ok(REGISTRY.filter(s=>s.adapter!=='implemented').every(s=>!s.enabled&&s.disabledReason));assert.equal(bySource('herdin').adapter,'link-only');assert.ok(summary().total>=55);
});
test('DOI normalisation handles prefix, case, trailing punctuation and rejects junk',()=>{
 assert.equal(normalizeDoi('https://doi.org/10.1000/ABC.123.'),'10.1000/abc.123');assert.equal(normalizeDoi('doi:10.1000/xyz)'),'10.1000/xyz');assert.equal(normalizeDoi('not a doi'),null);
});
test('merge keeps provenance, merges by DOI and by title/author/year, never merges preprint with published',()=>{
 const a=canonicalRecord({title:'Reading Habits of Learners',authors:['Santos, M.'],year:2021,doi:'10.1/A',resourceType:'article'},'crossref'),
  b=canonicalRecord({title:'Reading habits of learners',authors:['Santos, M.'],year:2021,doi:'https://doi.org/10.1/a',abstract:'x',accessStatus:'gold',resourceType:'article'},'openalex'),
  c=canonicalRecord({title:'Reading habits of learners',authors:['Santos, M.'],year:2021,resourceType:'preprint'},'osf');
 const m=mergeRecords([a,b,c]);assert.equal(m.length,2);const art=m.find(x=>x.resourceType==='article');assert.equal(art.provenance.length,2);assert.equal(art.accessStatus,'open');assert.equal(art.evidenceLevel,'abstract');assert.equal(m.find(x=>x.resourceType==='preprint').peerReviewed,false);
});
test('canonical record never invents facts',()=>{const r=canonicalRecord({title:'X'},'s');assert.equal(r.doi,null);assert.equal(r.year,null);assert.equal(r.peerReviewed,'unknown');assert.equal(r.accessStatus,'unknown');assert.equal(r.evidenceLevel,'metadata');});
test('SSRF guard blocks private, loopback, metadata, credentials, http and off-allowlist hosts',()=>{
 const o={allowHosts:['api.crossref.org']};assert.ok(assertSafeUrl('https://api.crossref.org/works',o));
 for(const u of ['http://api.crossref.org/x','https://127.0.0.1/','https://169.254.169.254/latest/meta-data','https://10.0.0.5/','https://localhost/','https://[::1]/','https://user:pw@api.crossref.org/','https://evil.example/','https://api.crossref.org.evil.example/','https://2130706433/'])assert.throws(()=>assertSafeUrl(u,o),u);
 assert.ok(isPrivateHost('192.168.1.1')&&!isPrivateHost('8.8.8.8'));assert.equal(redirectIsSafe('https://api.crossref.org/a','https://169.254.169.254/',o),false);assert.equal(redirectIsSafe('https://api.crossref.org/a','/b',o),true);
});
test('similarity: exact copy is found with high confidence and unrelated text is not',()=>{
 const r=analyzeSimilarity('My own opening. '+SRC+' My own ending about something else entirely.',[{id:'s1',title:'S1',text:SRC}]);assert.equal(r.status,'ok');assert.ok(r.exactPercent>40);assert.ok(r.segments.some(s=>s.hit&&s.type==='exact'));
 const u=analyzeSimilarity(OTHER,[{title:'S1',text:SRC}]);assert.equal(u.totalPercent,0);
});
test('similarity: near-match with changed words is reported separately from exact',()=>{
 const edited='Reading comprehension grows when learners practise retrieval, talk about ideas with classmates, and connect new vocabulary to prior knowledge across many varied subjects each school year.';
 const r=analyzeSimilarity(edited,[{title:'S1',text:SRC}]);assert.ok(r.nearWords+r.exactWords>0);assert.ok(r.totalPercent>=r.exactPercent);
});
test('similarity: overlapping sources are not double counted; percentage stays within 100',()=>{
 const r=analyzeSimilarity(SRC,[{id:'a',text:SRC},{id:'b',text:SRC}]);assert.ok(r.totalPercent<=100);assert.equal(r.exactWords+r.nearWords,r.sources.reduce((a,s)=>a+s.matchedWords,0));
});
test('similarity: missing corpus or empty text is "unavailable", never 0%',()=>{
 assert.equal(analyzeSimilarity(SRC,[]).status,'unavailable');assert.equal(analyzeSimilarity(SRC,[{text:'too short'}]).status,'unavailable');assert.equal(analyzeSimilarity('',[{text:SRC}]).status,'unavailable');
});
test('similarity: boilerplate is ignored; quotes and references exclusions are reproducible and shrink the denominator',()=>{
 const bp='In partial fulfillment of the requirements for the degree.';assert.equal(analyzeSimilarity(bp+' '+OTHER,[{text:bp+' '+SRC}]).exactWords,0);
 const draft='Intro words here. "'+SRC+'" Later sentences differ completely from anything supplied.\n\nReferences\nSantos, M. (2021). Reading. Press.';
 const all=analyzeSimilarity(draft,[{text:SRC}]),ex=analyzeSimilarity(draft,[{text:SRC}],{excludeQuotes:true,excludeReferences:true}),ex2=analyzeSimilarity(draft,[{text:SRC}],{excludeQuotes:true,excludeReferences:true});
 assert.ok(all.exactWords>0);assert.equal(ex.exactWords,0);assert.ok(ex.eligibleWords<all.eligibleWords);assert.deepEqual(ex.excluded,ex2.excluded);assert.ok(ex.excluded.quotations>0&&ex.excluded.references>0);
});
test('similarity: Filipino text is matched too',()=>{
 const fil='Ang pagbabasa araw-araw ay nakatutulong sa mga mag-aaral na maunawaan ang mga aralin at mapalawak ang kanilang bokabularyo sa iba\u2019t ibang asignatura sa paaralan taon-taon nang tuloy-tuloy.';
 assert.ok(analyzeSimilarity('Panimula. '+fil,[{text:fil}]).exactPercent>30);
});

import {guardedFetch} from '../lib/security/safe-url.mjs';
import {similarityReport} from '../public/scholi-integrity-core.mjs';
const resp=(status,loc)=>({status,ok:status<300,headers:{get:k=>k.toLowerCase()==='location'?loc:null}});
test('guardedFetch blocks bad hosts up front and never calls fetch',async()=>{
 let calls=0;const f=async()=>{calls++;return resp(200);};
 for(const u of ['http://api.crossref.org/works','https://evil.example/x','https://169.254.169.254/latest','https://localhost/x','https://user:pw@api.crossref.org/x','https://api.crossref.org.evil.example/x'])await assert.rejects(()=>guardedFetch(u,{},{fetchImpl:f}),u);
 assert.equal(calls,0);
});
test('guardedFetch re-validates every redirect hop',async()=>{
 const seq=[resp(302,'https://api.openalex.org/ok'),resp(200)];const seen=[];
 const ok=await guardedFetch('https://api.crossref.org/a',{},{fetchImpl:async(u,o)=>{seen.push([u,o.redirect]);return seq.shift();}});
 assert.equal(ok.status,200);assert.deepEqual(seen.map(x=>x[0]),['https://api.crossref.org/a','https://api.openalex.org/ok']);assert.ok(seen.every(x=>x[1]==='manual'));
 await assert.rejects(()=>guardedFetch('https://api.crossref.org/a',{},{fetchImpl:async()=>resp(302,'https://169.254.169.254/')}),/Redirect/);
 await assert.rejects(()=>guardedFetch('https://api.crossref.org/a',{},{fetchImpl:async()=>resp(302,'http://api.crossref.org/a')}),/Redirect/);
 await assert.rejects(()=>guardedFetch('https://api.crossref.org/a',{},{maxRedirects:2,fetchImpl:async()=>resp(302,'https://api.crossref.org/b')}),/Too many/);
});
test('guardedFetch keeps redirect:error behaviour',async()=>{let mode;await guardedFetch('https://openstax.org/a',{redirect:'error'},{fetchImpl:async(u,o)=>{mode=o.redirect;return resp(200);}});assert.equal(mode,'error');});
test('similarityReport states unavailable instead of printing a score',()=>{
 const t=similarityReport(analyzeSimilarity('some draft text here',[]),[]);assert.match(t,/UNAVAILABLE/);assert.doesNotMatch(t,/\d+(\.\d+)?%/);
 const ok=similarityReport(analyzeSimilarity('My own opening. '+SRC+' My own ending.',[{title:'S1',text:SRC}]),[{title:'S1'}]);
 assert.match(ok,/Exact overlap: [\d.]+%/);assert.match(ok,/Not a plagiarism verdict/);assert.match(ok,/Per source:\n- S1:/);
});

import {dedupeSources} from '../lib/references.mjs';
test('dedupeSources merges duplicates by DOI or title, records provenance, keeps preprints separate',()=>{
 const T='x'.repeat(120);
 const out=dedupeSources([
  {title:'Reading habits',doi:'10.1000/ABC.1',url:'https://doi.org/10.1000/abc.1',text:T,provider:'Crossref'},
  {title:'Reading Habits!',doi:'https://doi.org/10.1000/abc.1',url:'https://example.org/p',text:T,provider:'OpenAlex',oaUrl:'https://example.org/oa.pdf',isOpenAccess:true},
  {title:'Reading habits',doi:'10.48550/arxiv.1',url:'https://arxiv.org/abs/1',text:T,provider:'OpenAlex'},
  {title:'No text',url:'https://example.org/n',text:'',provider:'ERIC'},
  {title:'Insecure',url:'http://example.org/n',text:T,provider:'ERIC'},
  {title:'Same title',url:'https://a.example/1',text:T,provider:'DOAJ'},{title:'same  title',url:'https://b.example/2',text:T,provider:'ERIC'}]);
 assert.equal(out.length,3);
 assert.deepEqual(out[0].provenance,['Crossref','OpenAlex']);assert.equal(out[0].oaUrl,'https://example.org/oa.pdf');
 assert.ok(out[1].url.includes('arxiv'));assert.deepEqual(out[2].provenance,['DOAJ','ERIC']);
});

import {fromDataCite,fromZenodo,fromUnpaywall,dataciteSearch,zenodoSearch,unpaywallLookup} from '../lib/research/adapters.mjs';
const LONG='Abstract text about reading habits among learners. '.repeat(4);
const json=(o)=>({ok:true,status:200,headers:{get:()=>null},json:async()=>o});
test('DataCite, Zenodo and Unpaywall normalisers use fixtures only and never invent fields',async()=>{
 const dc=fromDataCite({attributes:{doi:'10.5555/ABC',titles:[{title:'A dataset'}],creators:[{name:'Santos, M.'}],publicationYear:'2021',descriptions:[{descriptionType:'Abstract',description:'<p>'+LONG+'</p>'}],url:'https://example.org/d',types:{resourceTypeGeneral:'Dataset'}}});
 assert.equal(dc.doi,'10.5555/abc');assert.equal(dc.year,2021);assert.equal(dc.type,'dataset');assert.ok(!dc.text.includes('<'));assert.equal(dc.license,null);
 const z=fromZenodo({doi:'10.5281/zenodo.1',metadata:{title:'Z',creators:[{name:'A B'}],publication_date:'2020-03-01',description:LONG,access_right:'closed',resource_type:{type:'preprint'}},links:{self_html:'https://zenodo.org/records/1'}});
 assert.equal(z.type,'preprint');assert.equal(z.isOpenAccess,false);assert.equal(z.oaUrl,'');
 assert.deepEqual(fromUnpaywall({is_oa:true,oa_status:'gold',best_oa_location:{url_for_pdf:'http://insecure.example/a.pdf',url:'https://ok.example/p'}}).oaUrl,'https://ok.example/p');
 assert.equal(fromUnpaywall({is_oa:false}).isOpenAccess,false);
 assert.equal(await unpaywallLookup('10.1/x',{email:''}),null);assert.equal(await unpaywallLookup('junk',{email:'a@b.c'}),null);
 const seen=[];const f=async(u)=>{seen.push(String(u));return json({data:[{attributes:{doi:'10.1/a',titles:[{title:'T'}],descriptions:[{description:LONG}],url:'https://x.example/a'}}],hits:{hits:[]},is_oa:true,best_oa_location:{url:'https://o.example/p'}});};
 assert.equal((await dataciteSearch('reading',{fetchImpl:f})).length,1);assert.equal((await zenodoSearch('reading',{fetchImpl:f})).length,0);
 assert.equal((await unpaywallLookup('10.1234/a',{email:'lib@school.test',fetchImpl:f})).oaUrl,'https://o.example/p');
 assert.ok(seen.every(u=>u.startsWith('https://api.datacite.org/')||u.startsWith('https://zenodo.org/')||u.startsWith('https://api.unpaywall.org/')));
});
