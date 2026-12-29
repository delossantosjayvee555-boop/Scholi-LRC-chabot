import test from 'node:test';
import assert from 'node:assert/strict';
import {scholarAnswer,excerpts} from '../lib/pilot/home-evidence.mjs';
const quote='Students improve reading comprehension through repeated practice.';
const source={title:'Literacy study',url:'https://example.edu',text:'An unrelated passage with very little information. '+quote};
const args={words:x=>x.toLowerCase().match(/[a-z]+/g)||[],indexes:[async()=>[source,source],async()=>{throw Error()}],
 buildReferenceList:rows=>rows.map(r=>({...r,intext:'(Study, 2026)'})),parseJson:JSON.parse,checkClaims:x=>x};
test('ranking, deduplication and partial provider failure without paid inference',async()=>{
 const result=await scholarAnswer('reading comprehension',args);
 assert.equal(result.passages.length,1);assert.equal(result.passages[0].quote,quote);
 assert.equal(result.scholar,true);
});
test('summary only uses checked source excerpts',async()=>{
 const run=quote=>scholarAnswer('reading',{...args,ai:async()=>JSON.stringify({claims:[{text:'Practice helps.',source:'S1',quote}]})});
 assert.match((await run(quote)).reply,/Practice helps/);
 assert.doesNotMatch((await run('missing')).reply,/Practice helps/);
});
test('do not send an email address to providers',async()=>{
 let called=false;
 await scholarAnswer('student@example.edu',{...args,indexes:[async()=>{called=true}]});
 assert.equal(called,false);
});
test('general chat uses only quotes bound to returned references',()=>{
 const c={source:'S1',quote};
 assert.deepEqual(excerpts({claims:[c]}),[]);
 assert.equal(excerpts({claims:[c,c],references:[{id:'S1',intext:'Study'}]}).length,1);
});
