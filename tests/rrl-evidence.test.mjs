import test from 'node:test';
import assert from 'node:assert/strict';
import {findEvidence,permittedPdf,quoteCitation,evidenceReport,normalize} from '../public/scholi-rrl-core.mjs';
import {rrlEvidence,validateDraft} from '../lib/rrl-evidence.mjs';
const pages=[{page:1,text:'This is a sample cover page with no relevant findings.'},{page:7,label:'105',text:'The researchers observed that reading habits were associated with academic achievement. Other unrelated methods were used.'}];
test('only verbatim normalized excerpts, physical page and label preserved',()=>{
 const r=findEvidence(pages,'reading habits academic achievement');assert.equal(r[0].pdfPage,7);assert.equal(r[0].pageLabel,'105');assert.ok(normalize(pages[1].text).includes(r[0].quote));assert.equal(r[0].quote,'The researchers observed that reading habits were associated with academic achievement.');
});
test('long sentences yield short exact excerpts; unrelated topic yields none',()=>{
 const text='reading habits academic achievement '+Array(80).fill('sample').join(' ')+'.';
 const a=findEvidence([{page:4,text}],'reading habits academic achievement');assert.ok(a.length);for(const e of a){assert.ok(e.quote.split(/\s+/).length<=25);assert.ok(text.includes(e.quote));}
 assert.deepEqual(findEvidence(pages,'astronomy planetary orbits'),[]);
});
test('only permitted HTTPS OA fixed hosts may be auto-scanned',()=>{
 const r={isOpenAccess:true,license:'cc-by',pdfUrl:'https://zenodo.org/records/123/files/a.pdf'};
 assert.ok(permittedPdf(r));for(const x of [{...r,license:'cc-by-nc'},{...r,isOpenAccess:false},{...r,pdfUrl:'https://localhost/a.pdf'},{...r,pdfUrl:'https://zenodo.org.evil.example/a'},{...r,pdfUrl:'http://zenodo.org/a'},{...r,pdfUrl:'https://user:pass@zenodo.org/a'}])assert.equal(permittedPdf(x),'');
});
test('unconfirmed PDF locator never represented as printed citation',()=>{
 const source={authors:[{family:'Santos'}],year:2025,title:'Example'};const e={pdfPage:7};
 assert.match(quoteCitation(source,e),/PDF page 7 — verify/);
 assert.equal(quoteCitation(source,{...e,confirmedPage:'105'}),'(Santos, 2025, p. 105)');
});
test('invalid, ungrounded or invented evidence IDs fail closed',()=>{
 assert.throws(()=>validateDraft('not JSON',new Set(['E1'])));
 assert.throws(()=>validateDraft(JSON.stringify({paragraphs:[{text:'Claim',evidence:['E99']}]}),new Set(['E1'])));
 assert.throws(()=>validateDraft(JSON.stringify({paragraphs:[{text:'“Invented quote”',evidence:['E1']}]}),new Set(['E1'])));
 assert.deepEqual(validateDraft(JSON.stringify({paragraphs:[{text:'A tentative relation is reported.',evidence:['E1','E1']}]}),new Set(['E1'])),[{text:'A tentative relation is reported.',evidence:['E1']}]);
});
const req=(body,origin='https://scholi.test')=>new Request('https://scholi.test/api/research/rrl-evidence',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
const record={type:'article',title:'Reading habits and achievement',authors:[{family:'Santos',given:'Juan'}],year:2025,doi:'10.1234/example',url:'https://doi.org/10.1234/example',provider:'Crossref',text:'',journal:'Example journal'};
const admission=async()=>({ok:true,release(){}});
test('metadata-only records included, duplicate DOI removed, PDF links not invented',async()=>{
 const res=await rrlEvidence(req({action:'search',topic:'reading habits'}),{admission,discover:async()=>({records:[record,{...record,provider:'OpenAlex',isOpenAccess:true,license:'cc-by',pdfUrl:'https://zenodo.org/a.pdf'}],failed:[]})});
 assert.equal(res.status,200);const {sources}=await res.json();assert.equal(sources.length,1);assert.equal(sources[0].pdfUrl,'https://zenodo.org/a.pdf');assert.match(sources[0].apa7,/Santos/);assert.equal(sources[0].quote,undefined);
});
test('unknown action, cross-origin, consent and unsupported evidence are rejected',async()=>{
 assert.equal((await rrlEvidence(req({action:'bad',topic:'reading'}),{admission})).status,400);
 assert.equal((await rrlEvidence(req({action:'search',topic:'reading'},'https://example.org'),{admission})).status,403);
 assert.equal((await rrlEvidence(req({action:'draft',topic:'reading'}),{admission,configured:()=>true})).status,400);
 const body={action:'draft',topic:'reading',consent:true,evidence:[{id:'E1',quote:'reading study',note:'Review relationship.'}]};
 assert.equal((await rrlEvidence(req(body),{admission,configured:()=>true,draft:async()=>JSON.stringify({paragraphs:[{text:'Claim',evidence:['E2']}]})})).status,502);
 const res=await rrlEvidence(req(body),{admission,configured:()=>true,draft:async()=>JSON.stringify({paragraphs:[{text:'Tentative claim.',evidence:['E1']}]})});assert.equal(res.status,200);
});
test('rate limited request gets 429 and does not invoke providers',async()=>{
 const res=await rrlEvidence(req({action:'search',topic:'reading'}),{admission:async()=>({ok:false,status:429,retryAfter:5}),discover:async()=>{throw Error('should not run');}});assert.equal(res.status,429);
});
test('export includes exact quote, page, source and author note',()=>{
 const [e]=findEvidence(pages,'reading habits');const text=evidenceReport('reading habits',[{...e,source:record,id:'E1',confirmedPage:'105',note:'Relevant association.'}]);assert.match(text,/Physical page|physical page/i);assert.match(text,/105/);assert.match(text,/10\.1234\/example/);assert.ok(text.includes(e.quote));
});
