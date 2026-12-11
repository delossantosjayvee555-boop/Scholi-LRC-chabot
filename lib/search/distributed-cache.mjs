/** Optional shared Redis cache. Call only after public-topic allowlisting.
 * Redis keys are namespaced, hashed, and never contain raw queries or user data. */
import {createHash,randomUUID} from 'node:crypto';
const prefix='scholi:public-evidence:v2:';
const MAX_BYTES=256000;
const valid=v=>v&&Array.isArray(v.sources)&&v.sources.length>=2&&v.sources.length<=40&&Array.isArray(v.failed)&&v.failed.length===0&&v.sources.every(s=>typeof s?.title==='string'&&typeof s.text==='string'&&typeof s.url==='string'&&/^https:\/\//i.test(s.url));
export function createDistributedCache({env=process.env,fetchFn=fetch,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 let unavailableUntil=0;
 const enabled=()=>env.SCHOLI_PUBLIC_CACHE_REDIS!=='0'&&env.UPSTASH_REDIS_REST_URL&&env.UPSTASH_REDIS_REST_TOKEN;
 async function command(args){
   if(!enabled()||now()<unavailableUntil)throw Error('Shared cache unavailable');
   try{
     const url=new URL(env.UPSTASH_REDIS_REST_URL);
     if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid cache URL');
     const r=await fetchFn(url.origin,{method:'POST',headers:{authorization:'Bearer '+env.UPSTASH_REDIS_REST_TOKEN,'content-type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(750),redirect:'error'});
     if(!r.ok)throw Error('Cache unavailable');
     const text=await r.text();if(text.length>MAX_BYTES*2)throw Error('Cache response too large');
     const j=JSON.parse(text);if(j.error||!Object.hasOwn(j,'result'))throw Error('Cache protocol error');return j.result;
   }catch(e){unavailableUntil=now()+15000;throw e;}
 }
 const get=async key=>{const raw=await command(['GET',key]);if(typeof raw!=='string'||raw.length>MAX_BYTES)return null;try{const v=JSON.parse(raw);return valid(v)?v:null;}catch{return null;}};
 return async function shared(key,load){
   if(!key||!enabled()||now()<unavailableUntil)return load();
   const cacheKey=prefix+createHash('sha256').update(key).digest('hex'),lock=cacheKey+':lock',token=randomUUID();
   let owns=false;
   try{
     const hit=await get(cacheKey);if(hit)return hit;
     owns=await command(['SET',lock,token,'NX','PX',10000])==='OK';
     if(!owns){
       // Brief bounded wait, never block indefinitely behind an expired worker.
       for(let i=0;i<4;i++){await sleep(250);const hit=await get(cacheKey);if(hit)return hit;}
     }
   }catch{return load();}
   try{
     const value=await load(),raw=JSON.stringify(value);
     if(valid(value)&&Buffer.byteLength(raw)<=MAX_BYTES)try{await command(['SET',cacheKey,raw,'EX',300]);}catch{}
     return value;
   }finally{
     if(owns)try{await command(['EVAL',"if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",1,lock,token]);}catch{}
   }
 };
}
