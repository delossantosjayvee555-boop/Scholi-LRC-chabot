/* Dedicated public metadata worker; no network or storage access. */
importScripts('/scholi-metadata-library.js','/scholi-semantic.js');
const exact=globalThis.ScholiMetadataLibrary.createIndex(),semantic=globalThis.ScholiSemantic.createIndex();
let count=0;
self.onmessage=({data:m})=>{
 try{
  if(m.type==='update'){const records=Array.isArray(m.records)?m.records.slice(0,300):[];exact.update(records);semantic.update(records);count=records.length;return;}
  if(m.type==='search'){const result=m.mode==='semantic'?semantic.discover(m.query):{count,records:exact.search(m.query)};self.postMessage({id:m.id,result});}
 }catch{self.postMessage({type:m.type==='update'?'update-error':'search-error',id:m.id,error:'Local index unavailable'});}
};
