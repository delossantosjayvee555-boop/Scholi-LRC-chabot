import test from 'node:test';
import assert from 'node:assert/strict';
import {cards} from '../public/library-data.mjs';
import {guide} from '../public/library-guide.mjs';
import {top} from '../lib/top/handler.mjs';
test('all institutional topics have a sourced and resolved primary answer',()=>{
 for(const c of cards){
  const r=guide(c.q[0],c.aud[0]);
  assert.equal(r.guideId,c.id);
  assert.ok(r.category && r.sources[0]);
  assert.doesNotMatch(r.reply,/{{/);
 }
});
test('Destiny, schedule, borrowing, research and grade followups',()=>{
 assert.equal(guide('Give me the Follet Destiny manager system link').book,true);
 assert.match(guide('Library hours','learner',{hours:[{days:'Friday',time:'9 AM'}]}).reply,/9 AM/);
 assert.equal(guide('Find scholarly articles on library services'),null);
 assert.equal(guide('What about grade 2?',null,{},guide('borrowing rules').reply).guideId,'C1');
 assert.equal(guide('search: Follett Destiny'),null);
});
test('cron rejects unauthorized jobs, validates HTTPS, masks names and preserves the last good board',async t=>{
 const e=process.env;
 Object.assign(e,{CRON_SECRET:'a'.repeat(40),REPORT_URL:'http://example.org/csv',REPORT_TOKEN:'fixture-only',
   UPSTASH_REDIS_REST_URL:'https://storage.invalid',UPSTASH_REDIS_REST_TOKEN:'test',ADMIN_PIN:'123456',CIRCULATION_SYNC:'on'});
 const db=new Map();
 let failed=false;
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
   assert.match(url,/^https:/);
   if(url===e.REPORT_URL){
     assert.equal(opt.redirect,'error');
     assert.equal(opt.headers.authorization,'Bearer fixture-only');
     return new Response(failed?'invalid':'name,grade,section,title\nExample Person,4,A,Sample');
   }
   const [op,k,v]=JSON.parse(opt.body);
   if(op==='SET')db.set(k,v);
   return Response.json({result:op==='SET'?'OK':db.get(k)||null});
 });
 const cron=(key=e.CRON_SECRET)=>top(new Request('https://example.org/api/top/cron',{headers:{authorization:'Bearer '+key}}));
 assert.equal((await cron('bad')).status,401);
 assert.equal((await cron()).status,502);
 e.REPORT_URL='https://example.org/csv';
 const check=await top(new Request('https://example.org/api/top/admin',{method:'POST',headers:{'x-admin-pin':e.ADMIN_PIN},body:'{"action":"checkSync"}'}));
 const data=await check.json();
 assert.ok(data.checks.verified);
 assert.doesNotMatch(JSON.stringify(data),/fixture-only|Example Person|example.org/);
 assert.equal(db.has('scholi:top:board'),false);
 assert.equal((await cron()).status,200);
 const saved=db.get('scholi:top:board');
 assert.doesNotMatch(saved,/Person/);
 assert.equal(JSON.parse(saved).settings.showBorrowers,false);
 failed=true;
 assert.equal((await cron()).status,502);
 assert.equal(db.get('scholi:top:board'),saved);
});
