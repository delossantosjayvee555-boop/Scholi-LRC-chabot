import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../api/service.mjs';
import {isbnForms,draftMarc} from '../lib/marc-draft.mjs';
const post=(route,body)=>new Request('https://example.org/api/service?route='+route,{method:'POST',body:JSON.stringify(body)});
test('school and unknown routes cannot reach the service',async()=>{
 for(const key of ['catalog','admin','live','library','reservations'])assert.equal((await handle(post(key,{}))).status,404);
});
test('signed out searches never reach external bibliographic providers',async t=>{
 t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(url,'https://scholi-nexus.vercel.app/api/individual');
  return Response.json({email:null},{status:401});
 });
 for(const route of ['research','book','chat','vision'])assert.equal((await handle(post(route,{question:'reading'}))).status,401);
});
test('source links come from public DOI metadata only',async t=>{
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
  if(url.startsWith('https://api.crossref.org/'))return Response.json({message:{items:[{title:['Reading'],DOI:'10.1234/abc'}]}});
  assert.equal(url,'https://scholi-nexus.vercel.app/api/individual');
  return opts.method==='GET'?Response.json({email:'reader@example.org'}):Response.json({reply:'Answer'});
 });
 const j=await (await handle(post('research',{question:'reading'}))).json();
 assert.equal(j.sources[0].url,'https://doi.org/10.1234/abc');
});
test('MARC draft has UTF-8 marker and byte length',()=>{
 const r=Buffer.from(draftMarc({title:'José Rizal',isbn:isbnForms('0-306-40615-2')[0]}),'base64');
 assert.equal(r.toString('ascii',9,10),'a');assert.equal(r.length,Number(r.toString('ascii',0,5)));assert.equal(r.at(-1),29);
 assert.throws(()=>isbnForms('9780306406158'));
});
