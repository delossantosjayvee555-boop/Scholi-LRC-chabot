import {createHash,randomBytes} from 'node:crypto';
import {resolveEntitlement,effectiveRecord,can,planFor,verifyInvite,PLANS} from './entitlements.mjs';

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
// The owner always has every feature; everyone else gets what their stored plan allows.
const entitlement=(email,record)=>email===owner?resolveEntitlement({plan:'network'}):resolveEntitlement(record);
const tenantKey=slug=>prefix+'tenant:'+slug;
// Looks up the school's subscription (if the user belongs to one) and returns the record the entitlement is resolved from.
async function recordFor(user){
 let school=null;
 if(user.tenant){const [t]=await redis(['HMGET',tenantKey(user.tenant),'plan','until']);if(t?.[0])school={plan:t[0],until:t[1]}}
 return effectiveRecord(user,school);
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
 const [info,ttl]=await redis(['HMGET',prefix+digest(email),'disabled','limit','day','today','plan','planUntil','tenant'],['TTL',sessionKey(req)]);
 if(info[0]==='1')return disabled();
 const ent=entitlement(email,await recordFor({plan:info[4],planUntil:info[5]||undefined,tenant:info[6],limit:info[1]===''||info[1]==null?undefined:Number(info[1])}));
 return response({email,ttl,owner:email===owner,limit:ent.dailyLimit,used:info[2]===day()?Number(info[3]):0,plan:ent.plan,planLabel:ent.label,features:ent.features,tenant:info[6]||null,expired:ent.expired});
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
 if(['report','manage','tenant'].includes(b.action)){
 if(b.pass?!await checkPass(b.pass,b.action):await current(req)!==owner)return response({error:'Owner access required.'},403);
 if(b.action==='tenant'){
  if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(b.slug||'')||!(b.plan in PLANS)||!Number.isSafeInteger(b.until)||b.until<0)
   return response({error:'Invalid school, plan or end date.'},400);
  await redis(['HSET',tenantKey(b.slug),'plan',b.plan,'until',b.until]);
  return response({ok:true});
 }
 if(b.action==='manage'){
  if(!/^[a-f0-9]{64}$/.test(b.id)||b.id===digest(owner)||typeof b.disabled!=='boolean'||
    !(b.limit===null||Number.isSafeInteger(b.limit)&&b.limit>=0&&b.limit<=100000)||
    !(b.plan===undefined||b.plan in PLANS)||
    !(b.planUntil===undefined||b.planUntil===null||Number.isSafeInteger(b.planUntil)&&b.planUntil>0))
    return response({error:'Invalid account, plan or daily limit.'},400);
  const [exists]=await redis(['HEXISTS',prefix+b.id,'email']);
  if(!exists)return response({error:'Unknown account.'},404);
  await redis(['HSET',prefix+b.id,'limit',b.limit??'','disabled',b.disabled?'1':'0',...(b.plan?['plan',b.plan,'planUntil',b.planUntil??'']:[])]);
  return response({ok:true});
 }
 const offset=Number.isSafeInteger(b.offset)&&b.offset>=0?b.offset:0;
 const days=Array.from({length:14},(_,i)=>day(13-i));
 const [ids,total,series]=await redis(['ZREVRANGE',prefix+'users',offset,offset+49],['ZCARD',prefix+'users'],['HMGET',prefix+'daily',...days]);
 const rows=ids.length?await redis(...ids.map(id=>['HMGET',prefix+id,'email','signedIn','lastChat','requests','joined','limit','disabled','day','today','plan','planUntil','tenant'])):[];
 return response({total,days,series,defaultLimit,rows:rows.map(([email,signedIn,lastChat,requests,joined,limit,blocked,date,today,plan,planUntil,tenant],i)=>({
   plan:plan||'free',planUntil:planUntil?Number(planUntil):null,tenant:tenant||'',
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
 const invite=b.invite?verifyInvite(b.invite):null;
 if(b.invite&&!invite)return response({error:'This access link is invalid or has expired. Ask your school for a new one.'},400);
 if(invite?.tenant){
  // First redemption records the school's subscription end; after that the owner controls it (action 'tenant').
  await redis(['HSETNX',tenantKey(invite.tenant),'plan',invite.plan],['HSETNX',tenantKey(invite.tenant),'until',invite.until]);
  const [school]=await redis(['HMGET',tenantKey(invite.tenant),'until']);
  if(!(Number(school?.[0])>Date.now()))return response({error:'This school subscription has ended. Please contact your school administrator.'},403);
 }
 if(invite?.seats){
  const seatKey=prefix+'seats:'+invite.nonce;
  const [added,count]=await redis(['SADD',seatKey,id],['SCARD',seatKey],['EXPIRE',seatKey,Math.ceil((invite.expires-Date.now())/1000)+86400]);
  if(count>invite.seats){await redis(['SREM',seatKey,id]);return response({error:'All seats on this school link are taken. Contact your school administrator.'},403);}
 }
 const grant=invite?.tenant?['tenant',invite.tenant]:[];
 await redis(['HSETNX',prefix+id,'joined',now],['SET',prefix+'session:'+digest(token),email,'EX',3600],['HSET',prefix+id,'email',email,'signedIn',now,...grant],['ZADD',prefix+'users',now,id]);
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
 const [rec]=await redis(['HMGET',key,'plan','planUntil','tenant']);
 const ent=entitlement(email,await recordFor({plan:rec?.[0],planUntil:rec?.[1]||undefined,tenant:rec?.[2]}));
 const [result]=await redis(['EVAL',consume,2,key,prefix+'daily',day(),ent.dailyLimit??-1,Date.now(),day(14)]);
 if(result===-2)return disabled();
 if(result===-1)return response({error:ent.plan==='free'?'You have used today\u2019s free questions. Subscribe to keep going, or try again after midnight in Manila.':'Daily question limit reached. Try again after midnight in Manila.',quota:true,upgrade:ent.plan==='free',plan:ent.plan},429);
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

/** Guard for paid features. Returns null when allowed, else a ready-to-send 403 telling the client which plan unlocks it. */
export async function requireFeature(req,feature){
 if(!sameSite(req))return response({error:'Open the chat site directly.'},403);
 try{
  if(ownerView(req))return await ownerSession(req)?null:expired();
  const email=await current(req);
  if(!email)return expired();
  const [rec]=await redis(['HMGET',prefix+digest(email),'plan','planUntil','disabled','tenant']);
  if(rec?.[2]==='1')return disabled();
  const ent=entitlement(email,await recordFor({plan:rec?.[0],planUntil:rec?.[1]||undefined,tenant:rec?.[3]}));
  return can(ent,feature)?null:response({error:'This feature is not included in your plan.',feature,plan:ent.plan,upgradeTo:planFor(feature),upgrade:true},403);
 }catch{return unavailable()}
}
