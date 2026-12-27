/** Shared, bounded admission control. Redis counters are atomic across instances;
 * local counters are an explicitly degraded fallback, not a distributed quota. */
import {createHash} from 'node:crypto';
const limits=(value,fallback,min,max)=>Math.min(max,Math.max(min,Number.isInteger(+value)&&+value>0?+value:fallback));
const buckets=new Map(),inflight=new Map();
let redisRetry=0;
const queues=new WeakMap();
function waitForSlot(queue,signal,ms){
 return new Promise(resolve=>{
  const finish=granted=>{
   if(!queue.delete(finish))return;
   clearTimeout(timer);
   signal?.removeEventListener('abort',cancel);
   resolve(granted);
  };
  const cancel=()=>finish(false);
  const timer=setTimeout(cancel,ms);
  queue.add(finish);
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted)cancel();
 });
}
const script="local a=tonumber(redis.call('GET',KEYS[1]) or '0'); local b=tonumber(redis.call('GET',KEYS[2]) or '0'); if a>=tonumber(ARGV[1]) or b>=tonumber(ARGV[2]) then return 0 end; if redis.call('INCR',KEYS[1])==1 then redis.call('EXPIRE',KEYS[1],120) end; if redis.call('INCR',KEYS[2])==1 then redis.call('EXPIRE',KEYS[2],120) end; return 1";
export function sameOrigin(request){
 const origin=request.headers.get('origin');
 // Non-browser clients have no Origin; quotas still apply. Cross-origin browser
 // submissions are denied (including null origins), not treated as authentication.
 return !origin||origin===new URL(request.url).origin;
}
export async function boundedJson(request,max=20000){
 if(Number(request.headers.get('content-length'))>max)throw Object.assign(new Error('Request too large.'),{status:413});
 const reader=request.body?.getReader();let length=0;const chunks=[];
 try{if(reader)while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max){await reader.cancel().catch(()=>{});throw Object.assign(new Error('Request too large.'),{status:413});}chunks.push(value);}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('Invalid JSON');
 return body;
 }catch(e){throw Object.assign(new Error(e.status===413?'Request too large.':'Invalid JSON.'),{status:e.status||400});}
 finally{reader?.releaseLock();}
}
export function createAdmission({env=process.env,fetchFn=fetch,clock=Date.now,localBuckets=buckets,active=inflight}={}){
 return async function admit(request,scope){
  // A whole school lab usually shares ONE public IP, so the per-IP default must cover ~20 computers (about 1 AI request each per 6 s at peak = 200/min) with headroom.
  const perIp=limits(env.SCHOLI_IP_RATE_PER_MIN,400,1,2000),global=limits(env.SCHOLI_GLOBAL_RATE_PER_MIN,1500,1,10000),concurrent=limits(env.SCHOLI_INSTANCE_CONCURRENCY,48,1,200);
  // Both new routes share a local AI-work ceiling and global per-minute budget.
  const namespace='scholi:admission:v1';
  const queue=queues.get(active)||new Set();
  queues.set(active,queue);
  const busy={ok:false,status:503,retryAfter:5};
  if(request.signal?.aborted)return busy;
  if((active.get(namespace)||0)>=concurrent){
   const ms=limits(env.SCHOLI_QUEUE_MS,0,0,5000);
   if(!ms||queue.size>=concurrent*2||!await waitForSlot(queue,request.signal,ms))return busy;
  }else active.set(namespace,(active.get(namespace)||0)+1);
  let released=false;
  const release=()=>{
   if(released)return;
   released=true;
   // Transfer the slot directly to the oldest waiter without opening a race.
   const next=queue.values().next().value;
   if(next)next(true);
   else active.set(namespace,Math.max(0,(active.get(namespace)||1)-1));
  };
  if(request.signal?.aborted){release();return busy}
  const now=clock(),minute=Math.floor(now/60000),ip=String(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,128);
  const identity=createHash('sha256').update(ip).digest('hex').slice(0,24);
  const key=namespace+':'+minute+':'+identity,total=namespace+':'+minute+':all';
  let allowed,mode='local';
  try{
   if(env.UPSTASH_REDIS_REST_URL&&env.UPSTASH_REDIS_REST_TOKEN&&now>=redisRetry){
    try{
     const url=new URL(env.UPSTASH_REDIS_REST_URL);if(url.protocol!=='https:'||url.username||url.password)throw new Error('Invalid Redis URL');
     const r=await fetchFn(url.origin,{method:'POST',headers:{authorization:'Bearer '+env.UPSTASH_REDIS_REST_TOKEN,'content-type':'application/json'},body:JSON.stringify(['EVAL',script,2,key,total,perIp,global]),signal:AbortSignal.timeout(1500)});
     const j=await r.json();if(!r.ok||j.error||![0,1].includes(j.result))throw new Error('Redis unavailable');allowed=j.result===1;mode='redis';
    }catch{redisRetry=now+15000;}
   }
   if(allowed===undefined){
    for(const [k,v] of localBuckets)if(v.minute!==minute)localBuckets.delete(k);
    const a=localBuckets.get(key)?.count||0,b=localBuckets.get(total)?.count||0;
    allowed=a<perIp&&b<global&&localBuckets.size<4096;
    if(allowed){localBuckets.set(key,{count:a+1,minute});localBuckets.set(total,{count:b+1,minute});}
   }
   if(!allowed){release();return {ok:false,status:429,retryAfter:Math.max(1,60-Math.floor(now/1000)%60),mode};}
   return {ok:true,release,mode,scope};
  }catch{release();return {ok:false,status:503,retryAfter:5};}
 };
}
export const admit=createAdmission();
export function busyResponse(admission){
 // Fail closed: a denied admission without an explicit status must never become HTTP 200.
 const status=[429,503].includes(admission?.status)?admission.status:429;
 const retryAfter=Number.isFinite(admission?.retryAfter)&&admission.retryAfter>0?admission.retryAfter:5;
 return Response.json({ok:false,message:'SCHOLINEXUS is busy. Please wait a moment and try again.',error:'SCHOLINEXUS is busy. Please wait a moment and try again.'},{status,headers:{'retry-after':String(retryAfter),'cache-control':'no-store'}});
}
