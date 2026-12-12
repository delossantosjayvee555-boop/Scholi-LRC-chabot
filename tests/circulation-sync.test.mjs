import test from 'node:test';
import assert from 'node:assert/strict';
import {totals} from '../scripts/sync-circulation.mjs';
import {mergeTotals} from '../lib/top/sync.mjs';
import {cleanBoard,publicBoard} from '../public/top-core.mjs';
const csv='name,grade,section,title\n"Able, Eva",6,A,Sun\nEva Able,6,A,Moon\nLee Bee,5,B,Sun';
test('masked totals, hidden first import, repeat sync preserves covers and settings',()=>{
 const data=totals(csv);
 assert.equal(data.borrowers[0].name,'Eva A.');
 assert.equal(data.borrowers[0].count,2);
 const first=mergeTotals(cleanBoard(),data);
 assert.deepEqual(publicBoard(first).grades,[]);
 first.updated='saved';
 first.settings.showBorrowers=true;
 first.books[0].cover=45;
 const next=mergeTotals(first,data);
 assert.deepEqual(next.books,first.books);
 assert.equal(next.books[0].borrowed,2);
 assert.equal(publicBoard(next).grades.length,2);
});
test('bad input cannot clear a board',()=>{
 for(const bad of ['',csv+',extra',csv+'\nA,2,A,']) assert.throws(()=>totals(bad));
 assert.equal(mergeTotals(cleanBoard(),{books:[],borrowers:[]}),null);
});
test('sync requires librarian access and durable storage and reports write failures',async t=>{
 const {top}=await import('../lib/top/handler.mjs');
 process.env.ADMIN_PIN='123456';
 for(const key of ['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','KV_REST_API_URL','KV_REST_API_TOKEN']) delete process.env[key];
 const send=(pin='123456')=>top(new Request('https://example.org/api/top/admin',{method:'POST',headers:{'x-admin-pin':pin},body:JSON.stringify({action:'sync',...totals(csv)})}));
 assert.equal((await send('wrong')).status,401);
 assert.equal((await send()).status,503);
 process.env.UPSTASH_REDIS_REST_URL='https://example.invalid';
 process.env.UPSTASH_REDIS_REST_TOKEN='test';
 let stored=null, fail=false;
 t.mock.method(globalThis,'fetch',async (_,options)=>{
   const [action,key,value]=JSON.parse(options.body);
   if(action==='GET')return Response.json({result:stored});
   if(fail)return Response.json({error:'write failed'});
   stored=value;
   return Response.json({result:'OK'});
 });
 assert.equal((await send()).status,200);
 assert.equal(JSON.parse(stored).settings.showBorrowers,false);
 fail=true;
 assert.ok((await send()).status>=500);
});
