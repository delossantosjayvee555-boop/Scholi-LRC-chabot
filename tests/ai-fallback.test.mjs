import test from 'node:test';
import assert from 'node:assert/strict';
import {providerOrder,aiText} from '../lib/ai-text.mjs';
import {hasAI} from '../lib/ai.mjs';
import aiUsage from '../lib/pilot/ai-usage.mjs';

const K1='gsk_'+'A'.repeat(24),K2='gsk_'+'B'.repeat(24);
const VARS=['GROQ_API_KEY','GROQ_API_KEYS','GROQ_MODELS','GROQ_CACHE_SEC','SCHOLI_GROQ_DISABLE','OPENCHEAP_API_KEY','OPENAI_API_KEY','OPENAI_MODEL','SCHOLI_AI_PRIMARY','SCHOLI_AI_FALLBACK','SCHOLI_AI_ORDER','SCHOLI_PAID_EMERGENCY','ADMIN_PIN','GROQ_DAILY_REQUEST_CAP','NVIDIA_API_KEY'];
function withEnv(env,fn){return async()=>{const saved=Object.fromEntries(VARS.map(k=>[k,process.env[k]]));VARS.forEach(k=>delete process.env[k]);Object.assign(process.env,env);const f=globalThis.fetch;try{await fn();}finally{globalThis.fetch=f;VARS.forEach(k=>{if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});}};}

test('provider order: unchanged without Groq; Groq first with paid providers as emergency fallback',withEnv({},async()=>{
  assert.deepEqual(providerOrder(),[]);assert.equal(hasAI(),false);
  process.env.OPENCHEAP_API_KEY='x';assert.deepEqual(providerOrder(),['opencheap']);
  process.env.OPENAI_API_KEY='k';process.env.OPENAI_MODEL='m';assert.deepEqual(providerOrder(),['opencheap']);process.env.SCHOLI_AI_FALLBACK='on';assert.deepEqual(providerOrder(),['opencheap','openai']);
  process.env.GROQ_API_KEY=K1;assert.deepEqual(providerOrder(),['groq','opencheap','openai']);assert.equal(hasAI(),true);
  process.env.SCHOLI_PAID_EMERGENCY='off';assert.deepEqual(providerOrder(),['groq']);delete process.env.SCHOLI_PAID_EMERGENCY;
  process.env.SCHOLI_AI_PRIMARY='opencheap';assert.deepEqual(providerOrder(),['opencheap','groq','openai']);
  process.env.SCHOLI_AI_ORDER='openai, groq, bogus';assert.deepEqual(providerOrder(),['openai','groq']);
  process.env.SCHOLI_GROQ_DISABLE='1';assert.deepEqual(providerOrder(),['openai']);
}));
test('with NVIDIA configured too: Groq first, NVIDIA free endpoint next, paid providers last; without Groq the NVIDIA routing is unchanged',withEnv({NVIDIA_API_KEY:'n',OPENCHEAP_API_KEY:'oc'},async()=>{
  assert.deepEqual(providerOrder(),['nvidia','opencheap']);
  process.env.GROQ_API_KEY=K1;assert.deepEqual(providerOrder(),['groq','nvidia']);process.env.SCHOLI_AI_FALLBACK='on';assert.deepEqual(providerOrder(),['groq','nvidia','opencheap']);
  process.env.SCHOLI_PAID_EMERGENCY='off';assert.deepEqual(providerOrder(),['groq','nvidia']);delete process.env.SCHOLI_PAID_EMERGENCY;
  process.env.SCHOLI_AI_FALLBACK='off';assert.deepEqual(providerOrder(),['groq','nvidia']);process.env.SCHOLI_AI_FALLBACK='on';
  process.env.SCHOLI_AI_PRIMARY='nvidia';assert.deepEqual(providerOrder(),['nvidia','groq','opencheap']);
}));
test('Groq alone makes AI available',withEnv({GROQ_API_KEY:K1},async()=>{assert.equal(hasAI(),true);assert.deepEqual(providerOrder(),['groq']);}));

test('emergency chain: exhausted Groq pool → paid provider answers; both fail → a status the callers treat as "use local tiers"',withEnv({GROQ_API_KEYS:K1+','+K2,GROQ_CACHE_SEC:'0',OPENCHEAP_API_KEY:'oc',SCHOLI_AI_FALLBACK:'on'},async()=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{calls.push(String(url));
    if(String(url).includes('api.groq.com'))return new Response(JSON.stringify({error:{message:'Rate limit reached for requests per day (RPD). Please try again in 3h.'}}),{status:429});
    return new Response(JSON.stringify({choices:[{message:{content:'Emergency answer.'}}]}),{status:200});};
  assert.equal(await aiText('s','hello',{maxTokens:900,timeout:20000}),'Emergency answer.');
  assert.ok(calls.some(u=>u.includes('groq'))&&calls.some(u=>u.includes('opencheap')));
  for(let i=0;i<3;i++)assert.equal(await aiText('s','q'+i,{maxTokens:900,timeout:20000}),'Emergency answer.');
  const settled=calls.filter(u=>u.includes('groq')).length;assert.ok(settled<=12,'each of the 12 slots is probed at most once');
  assert.equal(await aiText('s','after',{maxTokens:900,timeout:20000}),'Emergency answer.');
  assert.equal(calls.filter(u=>u.includes('groq')).length,settled,'once every slot is exhausted Groq is not called at all');
  globalThis.fetch=async()=>new Response('{"error":{"message":"x"}}',{status:429});
  await assert.rejects(()=>aiText('s','third',{maxTokens:900,timeout:20000}),(e)=>e.status===429);
}));
test('Groq answers directly when it has allowance and no paid provider is touched',withEnv({GROQ_API_KEY:K1,GROQ_CACHE_SEC:'0',OPENCHEAP_API_KEY:'oc'},async()=>{
  const calls=[];globalThis.fetch=async(url)=>{calls.push(String(url));return new Response(JSON.stringify({choices:[{message:{content:'Free answer.'}}],usage:{total_tokens:30}}),{status:200});};
  assert.equal(await aiText('s','hi',{maxTokens:900}),'Free answer.');assert.ok(calls.every(u=>u.includes('api.groq.com')));
}));
test('the admin endpoint needs the PIN and never returns key material',withEnv({GROQ_API_KEY:K1,ADMIN_PIN:'482913'},async()=>{
  const call=async(pin)=>{let status=0,body='';const res={setHeader(){},get statusCode(){return status},set statusCode(v){status=v},end:(v)=>{body=v;}};await aiUsage({method:'POST',headers:{'x-admin-pin':pin,'x-forwarded-for':'203.0.113.9'},body:{action:'status'}},res);return {status,json:JSON.parse(body)};};
  assert.notEqual((await call('wrong')).status,200);
  const r=await call('482913');assert.equal(r.status,200);assert.deepEqual(r.json.order,['groq']);assert.equal(r.json.groq.configured,true);assert.ok(!JSON.stringify(r.json).includes('gsk_'));
  let st=0;await aiUsage({method:'GET',headers:{}},{setHeader(){},set statusCode(v){st=v},get statusCode(){return st},end(){}});assert.equal(st,405);
}));

test('paid fallback is never enabled by provider order or primary alone when Groq is configured',withEnv({GROQ_API_KEY:K1,NVIDIA_API_KEY:'n',OPENCHEAP_API_KEY:'oc',OPENAI_API_KEY:'k',OPENAI_MODEL:'m'},async()=>{
 assert.deepEqual(providerOrder(),['groq','nvidia']);
 process.env.SCHOLI_AI_PRIMARY='opencheap';assert.deepEqual(providerOrder(),['groq','nvidia']);
 process.env.SCHOLI_AI_ORDER='openai,groq,nvidia';assert.deepEqual(providerOrder(),['groq','nvidia']);
 process.env.SCHOLI_AI_FALLBACK='on';process.env.SCHOLI_PAID_EMERGENCY='off';assert.deepEqual(providerOrder(),['groq','nvidia']);
}));
