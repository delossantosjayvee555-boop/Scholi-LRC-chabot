import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/scholi-metadata-library.js';
const {createStore,normalize,search}=globalThis.ScholiMetadataLibrary;
const data=new Map();
const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const paper={kind:'paper',title:'Reading literacy in the Philippines',doi:'10.1234/ABC',url:'https://doi.org/10.1234/ABC',provider:'OpenAlex',authors:[{name:'A. Author'}],year:2021,venue:'School Journal',abstract:'do not retain',query:'private query'};
test('metadata survives new store instance, deduplicates and strips private content',()=>{
 data.clear();const s=createStore(storage,()=>123);assert.equal(s.save([paper,{...paper,doi:'https://doi.org/10.1234/abc'}]),1);
 const r=createStore(storage).read()[0];assert.equal(r.title,paper.title);assert.equal(r.savedAt,123);assert.equal(r.doi,'10.1234/abc');assert.equal(r.abstract,undefined);assert.equal(r.query,undefined);assert.equal(s.search('reading Philippines').length,1);assert.equal(s.search('reading unrelated').length,0);
 s.clear();assert.equal(s.read().length,0);
});
test('academic provider labels supported, invalid or retracted records rejected',()=>{
 for(const source of ['Crossref metadata','OpenAlex metadata','OpenAlex — open-access indexed record'])assert.ok(normalize({...paper,provider:undefined,source}));
 for(const r of [{...paper,url:'javascript:alert(1)'},{...paper,retracted:true},{...paper,provider:'unknown'},{...paper,kind:'image'}])assert.equal(normalize(r),null);
});
test('bounded collection and bounded results',()=>{
 data.clear();const s=createStore(storage);for(let batch=0;batch<4;batch++)s.save(Array.from({length:100},(_,i)=>({...paper,doi:'10.1234/'+(batch*100+i)})));
 assert.equal(s.read().length,300);assert.equal(search(s.read(),'reading').length,50);
});
