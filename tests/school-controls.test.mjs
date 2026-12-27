import test from 'node:test';
import assert from 'node:assert/strict';
import {policy,report} from '../lib/allocation.mjs';
import {withScope,bindSchool} from '../lib/school-scope.mjs';
import {publishedGuide} from '../lib/guide-cache.mjs';
import {guide} from '../public/library-guide.mjs';
import {lessons} from '../lib/knowledge/lessons.mjs';
process.env.SCHOLI_SCHOOL_LIMITS_JSON='{"one":10,"two":20}';
test('concurrent school limits, expired and missing links',async()=>{
 const keys=await Promise.all(['one','two'].map((tenant,i)=>withScope(async()=>{
  bindSchool({school:tenant},{tenant});
  await new Promise(r=>setTimeout(r,2-i));
  assert.equal(policy().limit,(i+1)*10000000);
  return policy().key;
 })));
 assert.notEqual(keys[0],keys[1]);
 assert.throws(()=>withScope(()=>bindSchool({school:'one'},{tenant:'two'})));
 assert.throws(()=>withScope(()=>bindSchool({school:'one'},{tenant:'one',expired:true})));
 assert.throws(()=>policy(Date.now(),'unfunded'));
});
test('authenticated school operator sees threshold history without prompts',async t=>{
 process.env.LIBRARIAN_ADMIN_TOKEN='fixture';
 const mock=t.mock.method(globalThis,'fetch',async(_,opts)=>{
  const [,key,...fields]=JSON.parse(opts.body);
  assert.ok(key.endsWith(':school:two'));
  return Response.json({result:fields.map(k=>({'alert:70':123,used:14000000}[k]||null))});
 });
 const request=new Request('https://example.org/api/ask?allocation=1&school=two',{headers:{authorization:'Bearer fixture'}});
 const d=await (await report(request)).json();
 assert.equal(d.limitPHP,20);assert.equal(d.threshold,70);
 assert.deepEqual(d.notices,[{percent:70,time:123}]);
 assert.equal(mock.mock.calls.length,2);
});
test('published answers are immutable across students and preserve audience rules',()=>{
 for(const role of ['teacher','learner']){
  const q='how many books can i borrow';
  const a=publishedGuide(q,role,{});
  a.reply='private';
  assert.deepEqual(publishedGuide(q,role,{}),guide(q,role,{}));
 }
});
test('academic content regression with source links',()=>{
 const checks={photosynthesis:/sugars/i,'water-cycle':/evapor/i,'solar-system':/orbit/i,'plant-cell':/nucleus/i,
 fractions:/whole/i,percentages:/100/,inertia:/motion|rest/i,independence:/1898/,seasons:/tilt/i,'weather-climate':/years/i};
 for(const [id,answer] of Object.entries(checks)){
  const lesson=lessons.get(id);
  assert.match(lesson.text,answer);
  assert.equal(new URL(lesson.source.url).protocol,'https:');
 }
});
test('direct feature handlers use verified school, never the body claim',async t=>{
 const {protectNodeRoute}=await import('../lib/feature-routes.mjs');
 const old=process.env;
 process.env={...old,SCHOLI_PHASE9_PLATFORM:'on',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 t.after(()=>process.env=old);
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
  if(url==='https://redis.invalid/multi-exec')return Response.json(JSON.parse(opt.body).map(([cmd,key])=>({result:cmd==='GET'?(key.endsWith(':platform')?JSON.stringify({school:'one',token:'personal_'+'a'.repeat(64)}):'reader@example.org'):['0','',null,'0']})));
  return Response.json({ok:true,entitlement:{tenant:'one',features:['citation_export'],plan:'campus',dailyLimit:100,expired:false}});
 });
 const req={method:'POST',headers:{cookie:'__Host-scholi-chat='+'b'.repeat(64)},body:{school:'two'}};
 const bound=await protectNodeRoute('/api/references',()=>policy().key,req,{setHeader(){},end(){return 'denied'}});
 assert.ok(bound.endsWith(':school:one'),bound);
});
test('partner school schedules never inherit another library policy',async()=>{
 const {schoolGuide}=await import('../lib/guide-cache.mjs');
 process.env.SCHOLI_SCHOOL_GUIDES_JSON=JSON.stringify({one:{B1:{reply:'Friday 9 AM',source:'School One'}},two:{B1:{reply:'Monday 7 AM',source:'School Two'}}});
 const card=publishedGuide('What are the library hours?','learner',{});
 assert.equal(schoolGuide('one',card).reply,'Friday 9 AM');
 assert.equal(schoolGuide('two',card).reply,'Monday 7 AM');
 assert.deepEqual(schoolGuide('three',card).sources,[]);
 assert.deepEqual(schoolGuide('one',{guideId:'C1'}).sources,[]);
});
