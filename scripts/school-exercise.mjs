// Local only. Synthetic identities, sessions and providers. No external traffic.
import assert from 'node:assert/strict';
Object.assign(process.env,{SCHOLI_PHASE9_PLATFORM:'on',SCHOLI_PLATFORM_ORIGIN:'https://scholinexus.com',
 SCHOLI_FREE_API_ONLY:'on',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'});
const fixture={B1:{reply:'Monday 9 AM',source:'Synthetic schedule'},C1:{reply:'Two books',source:'Synthetic policy'}};
process.env.SCHOLI_SCHOOL_GUIDES_JSON=JSON.stringify({'school-one':fixture,'school-two':fixture});
let schoolChecks=0;
global.fetch=async(url,opt)=>{
 if(url==='https://scholinexus.com/api/platform'){
  const {school}=JSON.parse(opt.body);
  schoolChecks++;
  return Response.json({ok:true,entitlement:{plan:'campus',tenant:school,features:['chat','study_studio'],expired:false,dailyLimit:150}});
 }
 if(url==='https://redis.invalid/multi-exec')return Response.json(JSON.parse(opt.body).map(([cmd,k])=>({
  result:cmd==='GET'?(k.endsWith(':platform')?JSON.stringify({token:'personal_'+'e'.repeat(64),school:parseInt(k.slice(-10,-9),16)%2?'school-one':'school-two'}):'reader@example.org'):cmd==='HMGET'?['0','',null,'0']:1})));
 if(url==='https://redis.invalid')return Response.json({result:JSON.parse(opt.body)[0]==='GET'?null:1});
 return new Response(null,{status:503});
};
const {POST}=await import('../api/gateway.mjs');
const duration=Number(process.argv[2]||10)*1000;
const users=500;
const start=Date.now(),times=[],codes={};
await Promise.all(Array.from({length:users},async(_,i)=>{
 await new Promise(r=>setTimeout(r,i*4));
 while(Date.now()-start<duration){
 const now=performance.now();
 const response=await POST(new Request('https://school.test/api/ask',{method:'POST',headers:{'x-forwarded-for':'203.0.113.'+(1+i%Number(process.argv[3]||1)),cookie:'__Host-scholi-chat='+i.toString(16).padStart(64,'0'),'content-type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:i%2?'What are the library hours?':'How many books can I borrow?'}],noAI:true})}));
 const data=await response.json();
 codes[response.status]=(codes[response.status]||0)+1;
 if(response.ok)assert.equal(data.reply,i%2?'Monday 9 AM':'Two books');
 times.push(performance.now()-now);
 await new Promise(r=>setTimeout(r,8000));
 }
}));
times.sort((a,b)=>a-b);
console.log({users,schoolChecks,codes,p95:times[Math.floor(.95*times.length)],seconds:(Date.now()-start)/1000});
assert.equal(codes[200],times.length);
assert.equal(schoolChecks,times.length);
