import test from 'node:test';
import assert from 'node:assert/strict';
import {createGroqPool,parseDuration,parseModels,readKeys,groqConfigured,DEFAULT_MODELS} from '../lib/groq-pool.mjs';

const K1='gsk_'+'A'.repeat(24),K2='gsk_'+'B'.repeat(24),K3='gsk_'+'C'.repeat(24);
const ok=(text='Hello.',tokens=50,headers={})=>new Response(JSON.stringify({choices:[{message:{content:text}}],usage:{total_tokens:tokens}}),{status:200,headers});
const err=(status,message='',headers={})=>new Response(JSON.stringify({error:{message}}),{status,headers});
function server(handler){const log=[];const f=async(url,init)=>{const body=JSON.parse(init.body);const key=init.headers.authorization.slice(7);const call={url:String(url),model:body.model,key,body};log.push(call);return handler(call,log);};f.log=log;return f;}
const mk=(env,fetchImpl,t={now:Date.UTC(2026,11,11,3,0,0)})=>createGroqPool({env,fetchImpl,clock:()=>t.now});
const used=(f)=>f.log.reduce((m,c)=>(m[c.model]=(m[c.model]||0)+1,m),{});

test('keys are read from every supported variable, deduplicated and validated by shape only',()=>{
  assert.deepEqual(readKeys({GROQ_API_KEYS:K1+', '+K2+'\n'+K1,GROQ_API_KEY:K3,GROQ_API_KEY_2:'not-a-key'}),[K1,K2,K3]);
  assert.equal(groqConfigured({GROQ_API_KEY:K1}),true);assert.equal(groqConfigured({GROQ_API_KEY:K1,SCHOLI_GROQ_DISABLE:'1'}),false);assert.equal(groqConfigured({}),false);
});
test('durations and model lists parse',()=>{
  assert.equal(parseDuration('1h2m3.5s'),3723500);assert.equal(parseDuration('250ms'),250);assert.equal(parseDuration('7m12s'),432000);assert.equal(parseDuration('30'),30000);assert.equal(parseDuration(''),0);
  const m=parseModels('llama-3.1-8b-instant:small:100:5000,new/model-x,bad!id');assert.deepEqual(m.map(x=>x.id),['llama-3.1-8b-instant','new/model-x']);assert.equal(m[0].rpd,100);assert.equal(m[1].tier,'medium');
  assert.equal(parseModels('').length,DEFAULT_MODELS.length);
});
test('requests are spread over keys and models instead of draining one allowance first; small jobs use small models',async()=>{
  const f=server(()=>ok());const pool=mk({GROQ_API_KEYS:K1+','+K2,GROQ_CACHE_SEC:'0'},f);
  for(let i=0;i<12;i++)await pool.chat('sys',[{role:'user',content:'q'+i}],{maxTokens:1500});
  const keysUsed=new Set(f.log.map(c=>c.key));assert.equal(keysUsed.size,2);assert.ok(Object.keys(used(f)).length>=3,JSON.stringify(used(f)));
  assert.ok(f.log.every(c=>!/8b-instant|gpt-oss-20b/.test(c.model)),'main work should use the larger models first');
  const g=server(()=>ok());const p2=mk({GROQ_API_KEY:K1,GROQ_CACHE_SEC:'0'},g);
  for(let i=0;i<4;i++)await p2.chat('sys',[{role:'user',content:'light '+i}],{maxTokens:300});
  assert.ok(g.log.every(c=>/8b-instant|gpt-oss-20b/.test(c.model)),JSON.stringify(used(g)));
});
test('a daily limit on one key moves traffic to the other key (separate daily allowances) and comes back the next day',async()=>{
  const t={now:Date.UTC(2026,11,11,3,0,0)};
  const f=server((c)=>c.key===K1?err(429,'Rate limit reached for model `x` on tokens per day (TPD): Limit 100000, Used 99990, Requested 3000. Please try again in 2h30m.',{'retry-after':'9000'}):ok());
  const pool=createGroqPool({env:{GROQ_API_KEYS:K1+','+K2,GROQ_CACHE_SEC:'0'},fetchImpl:f,clock:()=>t.now});
  for(let i=0;i<8;i++)assert.equal(await pool.chat('s',[{role:'user',content:'q'+i}],{maxTokens:1500}),'Hello.');
  const s=pool.status();assert.ok(s.slots.filter(x=>x.key==='key 1'&&x.state==='exhausted').length>=1);
  const k1CallsBefore=f.log.filter(c=>c.key===K1).length;
  for(let i=0;i<5;i++)await pool.chat('s',[{role:'user',content:'z'+i}],{maxTokens:1500});
  assert.ok(f.log.filter(c=>c.key===K1).length-k1CallsBefore<=3,'exhausted slots are not retried');
  t.now+=3*3600000;const after=pool.status();assert.ok(after.slots.some(x=>x.key==='key 1'&&x.state==='ready'));
});
test('a per-minute limit cools the slot briefly and the same request succeeds on another slot',async()=>{
  let first=true;const f=server(()=>{if(first){first=false;return err(429,'Rate limit reached ... on tokens per minute (TPM). Please try again in 8.5s.',{'retry-after':'9'});}return ok('Second slot.');});
  const pool=mk({GROQ_API_KEY:K1,GROQ_CACHE_SEC:'0'},f);
  assert.equal(await pool.chat('s',[{role:'user',content:'hi'}],{maxTokens:1500}),'Second slot.');assert.equal(f.log.length,2);assert.notEqual(f.log[0].model,f.log[1].model);
  assert.ok(pool.status().slots.some(x=>x.state==='cooling'));
});
test('a rejected key is disabled for all its models while other keys keep working; a retired model is dropped for every key',async()=>{
  const f=server((c)=>c.key===K1?err(401,'Invalid API Key'):c.model==='llama-3.3-70b-versatile'?err(404,'The model `llama-3.3-70b-versatile` has been decommissioned'):ok('fine'));
  const pool=mk({GROQ_API_KEYS:K1+','+K2,GROQ_CACHE_SEC:'0'},f);
  for(let i=0;i<4;i++)assert.equal(await pool.chat('s',[{role:'user',content:'q'+i}],{maxTokens:1500}),'fine');
  const s=pool.status();assert.equal(s.keyHealth[0].disabled,true);assert.match(s.keyHealth[0].why,/rejected/);
  assert.ok(s.slots.filter(x=>x.model==='llama-3.3-70b-versatile').every(x=>x.state==='key problem'||x.state==='model unavailable'));
  assert.equal(f.log.filter(c=>c.key===K1).length<=1,true,'a rejected key is not hammered');
  assert.equal(f.log.filter(c=>c.model==='llama-3.3-70b-versatile'&&c.key===K2).length,1);
});
test('when every allowance is used the pool throws a 429 with retryAfterMs so the caller can use the emergency fallback',async()=>{
  const f=server(()=>err(429,'Rate limit reached for requests per day (RPD). Please try again in 5h.'));
  const pool=mk({GROQ_API_KEY:K1,GROQ_CACHE_SEC:'0'},f);
  await assert.rejects(()=>pool.chat('s',[{role:'user',content:'hi'}],{maxTokens:1500}),(e)=>e.status===429&&e.code==='GROQ_POOL_EXHAUSTED'&&e.retryAfterMs>3600000);
  const n=f.log.length;assert.ok(n<=5,'one request tries at most five slots');await assert.rejects(()=>pool.chat('s',[{role:'user',content:'again'}],{maxTokens:1500}),/used up/);assert.ok(f.log.length<=n+1,'only the one untried slot is probed');
  const m=f.log.length;await assert.rejects(()=>pool.chat('s',[{role:'user',content:'third'}],{maxTokens:1500}),/used up/);assert.equal(f.log.length,m,'no calls at all while everything is exhausted');
  assert.equal(pool.status().totals.exhausted,3);
});
test('student questions may use the last part of an allowance that background jobs may not touch',async()=>{
  const f=server(()=>ok('x',10));
  const pool=mk({GROQ_API_KEY:K1,GROQ_MODELS:'llama-3.3-70b-versatile:large:10:100000:30:12000',GROQ_BUDGET_FACTOR:'1',GROQ_RESERVE:'0.2',GROQ_CACHE_SEC:'0'},f);
  for(let i=0;i<8;i++)await pool.chat('s',[{role:'user',content:'q'+i}],{maxTokens:300,priority:'background',task:'main'});
  await assert.rejects(()=>pool.chat('s',[{role:'user',content:'bg'}],{maxTokens:300,priority:'background',task:'main'}),/used up/);
  assert.equal(await pool.chat('s',[{role:'user',content:'student'}],{maxTokens:300,task:'main'}),'x');assert.equal(await pool.chat('s',[{role:'user',content:'student2'}],{maxTokens:300,task:'main'}),'x');
  await assert.rejects(()=>pool.chat('s',[{role:'user',content:'student3'}],{maxTokens:300,task:'main'}),/used up/);
  assert.equal(pool.status().slots[0].requestsToday,10);
});
test('max tokens are clamped, reasoning extras are retried without when a model refuses them, thinking text is removed',async()=>{
  let n=0;const f=server((c)=>{n++;if(c.body.reasoning_effort)return err(400,'reasoning_effort is not supported');return ok('<think>hidden</think>Answer.');});
  const pool=mk({GROQ_API_KEY:K1,GROQ_MODELS:'openai/gpt-oss-120b:large',GROQ_CACHE_SEC:'0'},f);
  assert.equal(await pool.chat('s',[{role:'user',content:'q'}],{maxTokens:500}),'Answer.');
  assert.equal(f.log.length,2);assert.equal(f.log[1].body.reasoning_effort,undefined);assert.ok(f.log.every(c=>c.body.max_tokens<=700));
  const g=server(()=>ok());const p2=mk({GROQ_API_KEY:K1,GROQ_CACHE_SEC:'0'},g);await p2.chat('s',[{role:'user',content:'q'}],{maxTokens:100000});assert.equal(g.log[0].body.max_tokens,3900);
});
test('identical requests are answered from a short cache without spending an allowance; the cache can be switched off',async()=>{
  const f=server(()=>ok('cached'));const pool=mk({GROQ_API_KEY:K1},f);
  await pool.chat('s',[{role:'user',content:'same'}],{maxTokens:1000});await pool.chat('s',[{role:'user',content:'same'}],{maxTokens:1000});assert.equal(f.log.length,1);assert.equal(pool.status().totals.cached,1);
  const g=server(()=>ok());const p2=mk({GROQ_API_KEY:K1,GROQ_CACHE_SEC:'0'},g);await p2.chat('s',[{role:'user',content:'same'}],{maxTokens:1000});await p2.chat('s',[{role:'user',content:'same'}],{maxTokens:1000});assert.equal(g.log.length,2);
});
test('provider rate-limit headers are honoured: no requests remaining parks the slot',async()=>{
  const f=server(()=>ok('x',20,{'x-ratelimit-remaining-requests':'0','x-ratelimit-reset-requests':'7m12s'}));
  const pool=mk({GROQ_API_KEY:K1,GROQ_MODELS:'llama-3.3-70b-versatile:large',GROQ_CACHE_SEC:'0'},f);
  await pool.chat('s',[{role:'user',content:'q'}],{maxTokens:300});const s=pool.status().slots[0];assert.equal(s.state,'exhausted');assert.equal(s.providerRemainingRequests,0);assert.ok(s.retryInMs>=7*60000);
});
test('empty answers, timeouts and server errors move on to the next slot with backoff',async()=>{
  let n=0;const f=server(()=>{n++;if(n===1)return ok('   ');if(n===2)throw Object.assign(new Error('t'),{name:'TimeoutError'});if(n===3)return err(503,'overloaded');return ok('finally');});
  const pool=mk({GROQ_API_KEYS:K1+','+K2,GROQ_CACHE_SEC:'0'},f);
  assert.equal(await pool.chat('s',[{role:'user',content:'q'}],{maxTokens:1500}),'finally');assert.equal(f.log.length,4);
  const s=pool.status();assert.ok(s.slots.filter(x=>x.state==='cooling').length>=3);
});
test('status never contains key material and reports usage per slot',async()=>{
  const f=server(()=>ok('x',123));const pool=mk({GROQ_API_KEYS:K1+','+K2,GROQ_KEY_LABELS:'Library account,Backup account'},f);
  await pool.chat('s',[{role:'user',content:'q'}],{maxTokens:1500});
  const text=JSON.stringify(pool.status());assert.ok(!text.includes(K1.slice(4))&&!text.includes(K2.slice(4))&&!text.includes('gsk_'));
  const s=pool.status();assert.equal(s.slots.length,2*DEFAULT_MODELS.length);assert.ok(s.slots.some(x=>x.requestsToday===1&&x.tokensToday===123));assert.ok(s.keyHealth[0].key==='Library account');
});
test('daily request cap set by the librarian stops Groq for the rest of the day',async()=>{
  const f=server(()=>ok());const pool=mk({GROQ_API_KEY:K1,GROQ_DAILY_REQUEST_CAP:'2',GROQ_CACHE_SEC:'0'},f);
  await pool.chat('s',[{role:'user',content:'a'}],{maxTokens:900});await pool.chat('s',[{role:'user',content:'b'}],{maxTokens:900});
  await assert.rejects(()=>pool.chat('s',[{role:'user',content:'c'}],{maxTokens:900}),(e)=>e.code==='GROQ_DAILY_CAP'&&e.status===429);
});
test('shared counters: usage is written to Redis and other instances’ counts are read back',async()=>{
  const cmds=[];const f=server(()=>ok('x',40));
  const redisFetch=async(url,init)=>{const body=JSON.parse(init.body);cmds.push(...body);if(body[0][0]==='GET')return new Response(JSON.stringify(body.map((c,i)=>({result:String(c[1].endsWith(':req')?500:30000)}))),{status:200});return new Response(JSON.stringify(body.map(()=>({result:1}))),{status:200});};
  const pool=createGroqPool({env:{GROQ_API_KEY:K1,GROQ_MODELS:'llama-3.3-70b-versatile:large:1000:100000:30:12000',UPSTASH_REDIS_REST_URL:'https://redis.example.io',UPSTASH_REDIS_REST_TOKEN:'tok',GROQ_CACHE_SEC:'0'},fetchImpl:f,redisFetch,clock:()=>Date.UTC(2026,11,11,3)});
  await pool.chat('s',[{role:'user',content:'q'}],{maxTokens:300,task:'main'});await new Promise(r=>setTimeout(r,20));
  const s=pool.status().slots[0];assert.ok(s.requestsToday>=500&&s.tokensToday>=30000,JSON.stringify(s));
  assert.ok(cmds.some(c=>c[0]==='INCRBY'&&c[1].endsWith(':req'))&&cmds.some(c=>c[0]==='EXPIRE'));
  assert.ok(!JSON.stringify(cmds).includes(K1));
});
test('Redis trouble never breaks answers',async()=>{
  const f=server(()=>ok('works'));const pool=createGroqPool({env:{GROQ_API_KEY:K1,UPSTASH_REDIS_REST_URL:'https://redis.example.io',UPSTASH_REDIS_REST_TOKEN:'tok',GROQ_CACHE_SEC:'0'},fetchImpl:f,redisFetch:async()=>{throw new Error('down');},clock:()=>Date.UTC(2026,11,11,3)});
  assert.equal(await pool.chat('s',[{role:'user',content:'q'}],{maxTokens:900}),'works');
});
test('an unconfigured or disabled pool refuses cleanly',async()=>{
  await assert.rejects(()=>createGroqPool({env:{},fetchImpl:server(()=>ok())}).chat('s',[{role:'user',content:'q'}]),(e)=>e.status===503);
  await assert.rejects(()=>createGroqPool({env:{GROQ_API_KEY:K1,SCHOLI_GROQ_DISABLE:'1'},fetchImpl:server(()=>ok())}).chat('s',[{role:'user',content:'q'}]),(e)=>e.status===503);
});
