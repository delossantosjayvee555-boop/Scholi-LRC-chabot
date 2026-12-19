import {createHash,randomBytes} from 'node:crypto';

const owner='delossantosjayvee555@gmail.com';
const prefix='nexus:chat:v1:';
const defaultLimit=30;
const day=(offset=0)=>new Date(Date.now()+28800000-offset*86400000).toISOString().slice(0,10);
const disabled=()=>response({error:'Account suspended. Contact support.',signin:true},403);
const cookie='__Host-scholi-chat';
const digest=value=>createHash('sha256').update(value).digest('hex');
const response=(body,status=200,headers={})=>Response.json(body.error?{...body,message:body.error}:body,{status,headers:{'cache-control':'private, no-store',...headers}});
const unavailable=()=>response({error:'Sign-in service unavailable. Please try again shortly.'},503);
const expired=()=>response({error:'Sign in with your email to chat.',signin:true},401);
const setCookie=(token,seconds)=>({'set-cookie':cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds});
const sessionKey=req=>{
 const token=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-scholi-chat=([a-f0-9]{64})(?:;|$)/)?.[1];
 return token?prefix+'session:'+digest(token):null;
};
async function redis(...commands){
 const base=process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/,'');
 const token=process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
 if(!base?.startsWith('https://')||!token)throw Error('Storage unavailable');
 const res=await fetch(base+'/multi-exec',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(commands),redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!res.ok)throw Error('Storage unavailable');
 const rows=await res.json();
 if(rows.length!==commands.length||rows.some(r=>r.error))throw Error('Storage error');
 return rows.map(r=>r.result);
}
async function platform(body,token){
 const r=await fetch('https://scholinexus.com/api/platform',{method:'POST',redirect:'error',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(26000)});
 const data=await r.json();
 return {data,status:r.status};
}
async function checkPass(pass,purpose){
 if(!/^[a-f0-9]{64}$/.test(pass||''))return null;
 const {data}=await platform({action:'checkOwnerPass',pass,purpose});
 return data.ok&&data.valid?data:null;
}
const ownerView=req=>req.headers.get('x-scholi-view')==='owner';
function ownerSession(req){
 const pass=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-scholi-owner=([a-f0-9]{64})(?:;|$)/)?.[1];
 return checkPass(pass,'session');
}
async function current(req){
 const key=sessionKey(req);
 if(!key)return null;
 const [email]=await redis(['GET',key]);
 return email;
}
function sameSite(req){
 const origin=req.headers.get('origin');
 return (!origin||origin===new URL(req.url).origin)&&!['cross-site','same-site'].includes(req.headers.get('sec-fetch-site'));
}
export async function account(req){
 if(!sameSite(req))return response({error:'Open the chat site directly.'},403);
 try{
 if(req.method==='GET'){
 if(ownerView(req)){
  const grant=await ownerSession(req);
  return response(grant?{email:'Super Admin',privateView:true,ttl:grant.ttl}:{email:null});
 }
 const email=await current(req);
 if(!email)return response({email:null});
 const [info,ttl]=await redis(['HMGET',prefix+digest(email),'disabled','limit','day','today'],['TTL',sessionKey(req)]);
 if(info[0]==='1')return disabled();
 return response({email,ttl,owner:email===owner,limit:info[1]?Number(info[1]):defaultLimit,used:info[2]===day()?Number(info[3]):0});
 }
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return response({error:'Use JSON POST.'},405);
 const raw=await req.text();
 if(raw.length>1024)return response({error:'Request too large.'},413);
 const b=JSON.parse(raw);
 if(b.action==='launch'){
  const grant=await checkPass(b.pass,'launch');
  if(!grant?.session)return response({error:'Open owner chat from Super Admin.'},403);
  return response({ok:true},200,{'set-cookie':'__Host-scholi-owner='+grant.session+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+grant.ttl});
 }
 if(b.action==='localQuestion')return (await guardChat(req))||response({ok:true});
 if(b.action==='logout'){
 const key=sessionKey(req);
 if(key)await redis(['DEL',key]);
 return response({ok:true},200,setCookie('',0));
 }
 if(['report','manage'].includes(b.action)){
 if(b.pass?!await checkPass(b.pass,b.action):await current(req)!==owner)return response({error:'Owner access required.'},403);
 if(b.action==='manage'){
  if(!/^[a-f0-9]{64}$/.test(b.id)||b.id===digest(owner)||typeof b.disabled!=='boolean'||
    !(b.limit===null||Number.isSafeInteger(b.limit)&&b.limit>=0&&b.limit<=100000))
    return response({error:'Invalid account or daily limit.'},400);
  const [exists]=await redis(['HEXISTS',prefix+b.id,'email']);
  if(!exists)return response({error:'Unknown account.'},404);
  await redis(['HSET',prefix+b.id,'limit',b.limit??'','disabled',b.disabled?'1':'0']);
  return response({ok:true});
 }
 const offset=Number.isSafeInteger(b.offset)&&b.offset>=0?b.offset:0;
 const days=Array.from({length:14},(_,i)=>day(13-i));
 const [ids,total,series]=await redis(['ZREVRANGE',prefix+'users',offset,offset+49],['ZCARD',prefix+'users'],['HMGET',prefix+'daily',...days]);
 const rows=ids.length?await redis(...ids.map(id=>['HMGET',prefix+id,'email','signedIn','lastChat','requests','joined','limit','disabled','day','today'])):[];
 return response({total,days,series,defaultLimit,rows:rows.map(([email,signedIn,lastChat,requests,joined,limit,blocked,date,today],i)=>({
   id:ids[i],protected:email===owner,email,signedIn,lastChat,requests:Number(requests),joined:joined||signedIn,limit:limit?Number(limit):null,
   disabled:blocked==='1',today:date===day()?Number(today):0
 }))});
 }
 const email=String(b.email||'').trim().toLowerCase();
 if(!['send','verify'].includes(b.action)||b.accepted!==true||email.length>254||!/^\S+@[^@\s]+\.\S+$/.test(email))return response({error:'Enter your email and accept the account notice.'},400);
 const verify=b.action==='verify';
 if(verify&&!/^\d{6,10}$/.test(b.code))return response({error:'Enter the code in your email.'},400);
 const ip=req.headers.get('x-vercel-forwarded-for')||'local';
 const bucket=prefix+'limit:'+digest(ip)+':'+Math.floor(Date.now()/60000);
 const [count]=await redis(['INCR',bucket],['EXPIRE',bucket,120]);
 if(count>12)return response({error:'Please wait a minute before trying again.'},429);
 const {data,status}=await platform({action:verify?'verifyIndividual':'sendIndividual',email,adult:true,accepted:true,...(verify?{code:b.code}:{})});
 if(!data.ok)return response({error:data.error||'Verification failed.'},status>=400?status:400);
 if(!verify)return data.sent?response({sent:true}):unavailable();
 if(!/^personal_[a-f0-9]{64}$/.test(data.token))return unavailable();
 await platform({action:'logout'},data.token).catch(()=>{});
 const token=randomBytes(32).toString('hex'), id=digest(email), now=Date.now();
 const [blocked]=await redis(['HGET',prefix+id,'disabled']);
 if(blocked==='1')return disabled();
 await redis(['HSETNX',prefix+id,'joined',now],['SET',prefix+'session:'+digest(token),email,'EX',3600],['HSET',prefix+id,'email',email,'signedIn',now],['ZADD',prefix+'users',now,id]);
 return response({email,owner:email===owner},200,setCookie(token,3600));
 }catch{return unavailable()}
}
export async function guardChat(req){
 if(!sameSite(req))return response({error:'Open the chat site directly.'},403);
 try{
 if(ownerView(req))return await ownerSession(req)?null:expired();
 const email=await current(req);
 if(!email)return expired();
 const key=prefix+digest(email);
 const [result]=await redis(['EVAL',consume,2,key,prefix+'daily',day(),defaultLimit??-1,Date.now(),day(14)]);
 if(result===-2)return disabled();
 if(result===-1)return response({error:'Daily question limit reached. Try again after midnight in Manila.',quota:true},429);
 return null;
 }catch{return unavailable()}
}

// Atomically enforce the Manila-day limit even when multiple tabs submit at once.
export const consume=`
local k=KEYS[1]
if redis.call('HGET',k,'disabled')=='1' then return -2 end
local cap=tonumber(redis.call('HGET',k,'limit')) or tonumber(ARGV[2])
local used=0
if redis.call('HGET',k,'day')==ARGV[1] then used=tonumber(redis.call('HGET',k,'today')) or 0 end
if cap>=0 and used>=cap then return -1 end
redis.call('HSET',k,'day',ARGV[1],'today',used+1,'lastChat',ARGV[3])
redis.call('HINCRBY',k,'requests',1)
redis.call('HINCRBY',KEYS[2],ARGV[1],1)
redis.call('HDEL',KEYS[2],ARGV[4])
return used+1`;
