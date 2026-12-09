import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import '../public/scholi-metadata-library.js';
import '../public/scholi-semantic.js';
import '../public/scholi-index-client.js';
const {createClient}=globalThis.ScholiIndexClientFactory;
const rows=[{id:'a',title:'Reading comprehension',venue:'Education',authors:[],savedAt:1},{id:'b',title:'Climate change',venue:'Science',authors:[],savedAt:2}];
function worker(){
 const messages=[];let terminated=false;
 const context=vm.createContext({});
 context.self=context;context.importScripts=(...files)=>files.forEach(p=>vm.runInContext(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),context));
 const w={postMessage(m){messages.push(m);queueMicrotask(()=>{if(!terminated)context.onmessage({data:m});});},terminate(){terminated=true;}};
 context.postMessage=m=>queueMicrotask(()=>{if(!terminated)w.onmessage({data:m});});
 vm.runInContext(readFileSync(new URL('../public/scholi-index-worker.js',import.meta.url),'utf8'),context);
 return {w,messages};
}
test('worker matches existing algorithms, reuses snapshot, updates after additions and deletion',async()=>{
 let data=rows,reads=0;const {w,messages}=worker();const c=createClient({read:()=>{reads++;return data;},workerFactory:()=>w});
 const a=await c.search('exact','climate');assert.equal(a.records[0].id,'b');
 const b=await c.search('semantic','pag-unawa sa binasa');assert.equal(b.matches[0].record.id,'a');
 assert.equal(reads,1);assert.equal(messages.filter(m=>m.type==='update').length,1);
 data=[rows[1]];c.invalidate();assert.equal((await c.search('semantic','pag-unawa sa binasa')).matches.length,0);
 assert.equal(messages.filter(m=>m.type==='update').length,2);c.close();
});
test('worker crash and unsupported worker fall back without changing result',async()=>{
 const c=createClient({read:()=>rows,workerFactory:()=>{throw Error('unsupported');}});
 assert.equal((await c.search('exact','climate')).records[0].id,'b');
 const d=createClient({read:()=>rows,workerFactory:()=>({postMessage(){},terminate(){}}),timeout:5});
 assert.equal((await d.search('semantic','climate change')).matches[0].record.id,'b');
});
test('incremental caches update changed fields and remove deleted documents',()=>{
 const e=globalThis.ScholiMetadataLibrary.createIndex(),s=globalThis.ScholiSemantic.createIndex();
 e.update(rows);s.update(rows);const next=[{...rows[0],title:'Biodiversity'}];e.update(next);s.update(next);
 assert.equal(e.search('reading').length,0);assert.equal(s.discover('reading comprehension').matches.length,0);assert.equal(s.discover('biodiversity').matches[0].record.id,'a');
});
