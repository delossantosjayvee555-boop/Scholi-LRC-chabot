import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createPublicCache} from '../lib/research/public-cache.mjs';
const good=()=>({sources:[{title:'a'},{title:'b'}],failed:[]});
test('concurrent public requests share a retrieval, and callers cannot mutate cached evidence',async()=>{
 let calls=0,now=0;const get=createPublicCache({now:()=>now,ttl:10});
 const load=async()=>{calls++;await new Promise(r=>setTimeout(r,5));return good()};
 const results=await Promise.all(Array.from({length:100},()=>get('public-topic',load)));
 assert.equal(calls,1);results[0].sources[0].title='changed';
 assert.equal((await get('public-topic',load)).sources[0].title,'a');
 now=11;await get('public-topic',load);assert.equal(calls,2);
});
test('private queries, failed requests and partial results are not retained',async()=>{
 let calls=0;const get=createPublicCache();
 const load=async()=>{calls++;return {...good(),failed:['source unavailable']}};
 await get('public',load);await get('public',load);await get(null,load);await get(null,load);
 assert.equal(calls,4);await assert.rejects(get('error',async()=>{throw Error('down')}));
 assert.equal((await get('error',good)).sources.length,2);
});
test('offline answers match reviewed topics only and carry original references',()=>{
 const context={window:{},document:{getElementById:()=>null}};
 vm.createContext(context);
 for(const f of ['scholi-offline-lessons.js','scholi-offline.js'])vm.runInContext(readFileSync(new URL('../public/'+f,import.meta.url),'utf8'),context);
 assert.match(context.window.ScholiOffline.answer('What is photosynthesis?','primary').reply,/plant/i);
 assert.match(context.window.ScholiOffline.answer('What is photosynthesis?').references[0].url,/openstax/);
 assert.equal(context.window.ScholiOffline.answer('photosynthesis and unrelated secret question').references.length,0);
});
test('offline worker allowlist excludes all APIs, private documents, and institutional knowledge base',()=>{
 const s=readFileSync(new URL('../public/scholi-offline-sw.js',import.meta.url),'utf8');
 const paths=JSON.parse(s.match(/const FILES=(.*);/)[1].replaceAll("'",'"'));
 assert.ok(paths.includes('/scholi-offline-lessons.js'));
 assert.ok(paths.every(p=>!p.startsWith('/api')&&!p.includes('knowledge_base')&&!p.includes('documents')));
 assert.match(s,/method!=='GET'/);
});
