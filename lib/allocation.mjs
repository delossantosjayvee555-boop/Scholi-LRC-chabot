import {school,monthlyLimit} from './school-scope.mjs';
import {randomUUID,timingSafeEqual} from 'node:crypto';
export const qwen='opencheap/qwen3.6-35b-a3b';
export const weights={[qwen]:0,'llama-3.1-8b':40,'deepseek-v4.1-flash':30,'deepseek-v4-pro':10,
 'gpt-oss-120b':10,'gemini-2.5-flash-lite':5,'kimi-k2.5':4,'claude-sonnet-5':1};
export const enabled=()=>process.env.SCHOLI_ALLOCATION==='on'||(
 !process.env.SCHOLI_ALLOCATION&&process.env.VERCEL_PROJECT_ID==='prj_V37Xgae2lwEAR8wC6RgONe9Stpmz'&&
 ['development/adaptive-budget','development/school-controls'].includes(process.env.VERCEL_GIT_COMMIT_REF)&&['production','preview'].includes(process.env.VERCEL_ENV));
export function policy(now=Date.now(),tenant=school()){
 const month=new Date(now+28800000).toISOString().slice(0,7);
 const limit=Math.floor(monthlyLimit(tenant)*1e6);
 const fx=Number(process.env.SCHOLI_PHP_PER_USD??58);
 if(!Number.isSafeInteger(limit)||limit<0||!Number.isFinite(fx)||fx<=0)throw Error('Invalid budget');
 return {month,limit,fx,key:'scholi:allocation:v1:'+process.env.VERCEL_PROJECT_ID+':'+process.env.VERCEL_ENV+':'+month+(tenant?':school:'+tenant:'')};
}
async function redis(command){
 const r=await fetch(process.env.UPSTASH_REDIS_REST_URL,{method:'POST',redirect:'error',
  headers:{authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'content-type':'application/json'},
  signal:AbortSignal.timeout(1800),body:JSON.stringify(command)});
 if(!r.ok)throw Error('Meter unavailable');
 const j=await r.json();
 if(j.error||j.result==null)throw Error('Meter unavailable');
 return j.result;
}
// One hash per Manila month. Outstanding holds survive ambiguous failures.
export const holdScript=`
local k=KEYS[1]
local function read(f) return tonumber(redis.call('HGET',k,f) or '0') end
local used=read('used')
local limit=tonumber(ARGV[1])
local total=read('attempts')
local id=ARGV[2]
if redis.call('HEXISTS',k,id)==1 then return 0 end
local best,score=0,-math.huge
for i,r in ipairs(cjson.decode(ARGV[3])) do
 local n=read(r.model)
 local share=(total+1)*r.weight/100
 local allowed=used+r.amount<=limit and (used<limit*0.95 or r.essential)
 if r.premium and (n+1>share or used>=limit*0.8) then allowed=false end
 if used>=limit*0.9 and not r.economy then allowed=false end
 if allowed then
  local value=100-i
  if r.flex then value=share-n end
  if value>score then best=i score=value end
 end
end
if best==0 then return 0 end
local r=cjson.decode(ARGV[3])[best]
redis.call('HSET',k,id,r.amount)
local committed=redis.call('HINCRBY',k,'used',r.amount)
for _,pct in ipairs({50,70,80,90,95,100}) do
 if committed>=limit*pct/100 then
  redis.call('HSETNX',k,'alert:'..pct,ARGV[4] or 'unknown')
 end
end
redis.call('HINCRBY',k,'attempts',1)
redis.call('HINCRBY',k,r.model,1)
redis.call('EXPIRE',k,5356800)
return best`;
export const settleScript=`
local k=KEYS[1]
local amount=redis.call('HGET',k,ARGV[1])
if not amount then return 0 end
local used=redis.call('HINCRBY',k,'used',tonumber(ARGV[2])-tonumber(amount))
local limit=tonumber(ARGV[3])
if limit then
 for _,pct in ipairs({50,70,80,90,95,100}) do
  if used>=limit*pct/100 then redis.call('HSETNX',k,'alert:'..pct,ARGV[4]) end
 end
end
redis.call('HINCRBY',k,'settled',1)
redis.call('HDEL',k,ARGV[1])
return 1`;
export async function reserve(routes){
 const {key,limit,fx}=policy(),id='hold:'+randomUUID();
 const rows=routes.map(({model,tier,reserve})=>({model,weight:tier==='image'?0:weights[model],amount:Math.ceil(reserve*fx*1e6),
  premium:model==='claude-sonnet-5',economy:model==='llama-3.1-8b'||model==='deepseek-v4.1-flash',
  essential:['academic','reasoning','research'].includes(tier),flex:tier==='routine'&&!process.env.OPENCHEAP_ROUTINE_MODEL&&!routes.some(r=>r.model===qwen)}));
 const idx=await redis(['EVAL',holdScript,1,key,limit,id,JSON.stringify(rows),Date.now()]);
 if(!Number.isInteger(idx)||!routes[idx-1])throw Object.assign(Error('Budget unavailable'),{status:402});
 return {route:routes[idx-1],settle:async cost=>{
   const charge=Math.ceil(cost*fx*1e6);
   if(typeof cost!=='number'||cost<0||!Number.isSafeInteger(charge))throw Error('Invalid settlement');
   const result=await redis(['EVAL',settleScript,1,key,id,charge,limit,Date.now()]);
   if(result!==1)throw Error('Missing reservation');
   return result;
  }};
}
export async function recordChat(kind){
 if(!enabled())return;
 try{
  await redis(['EVAL',"redis.call('HINCRBY',KEYS[1],ARGV[1],1);return redis.call('EXPIRE',KEYS[1],5356800)",1,policy().key,kind]);
 }catch{/* Reporting must never block offline answers. */}
}
export async function report(request){
 const token=process.env.LIBRARIAN_ADMIN_TOKEN;
 const auth=Buffer.from(request.headers.get('authorization')||'');
 const expected=Buffer.from('Bearer '+token);
 if(!token||auth.length!==expected.length||!timingSafeEqual(auth,expected))return new Response(null,{status:403});
 try{
  const tenant=new URL(request.url).searchParams.get('school')||undefined;
  const {key,month,limit,fx}=policy(Date.now(),tenant);
  const levels=[50,70,80,90,95,100];
  const events=await redis(['HMGET',key,...levels.map(n=>'alert:'+n)]);
  const notices=levels.flatMap((percent,i)=>events[i]?[{percent,time:Number(events[i])}]:[]);
  const [used,attempts,settled,local,assisted,unknown,...counts]=(await redis(['HMGET',key,'used','attempts','settled','local','assisted','unknown',...Object.keys(weights)])).map(Number);
  return Response.json({enabled:enabled(),tenant,notices,month,fx,chat:{local,assisted,unknown,targetLocal:60},limitPHP:limit/1e6,committedPHP:used/1e6,attempts,unsettled:attempts-settled,
   threshold:[100,95,90,80,70,50].find(n=>used*100>=limit*n)||0,
   models:Object.entries(weights).map(([model,target],i)=>({model,target,count:counts[i]}))},{headers:{'cache-control':'no-store'}});
 }catch{return new Response(null,{status:503})}
}
