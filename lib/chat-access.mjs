import {bindSchool} from './school-scope.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {PLANS,FEATURES,resolveEntitlement,can,planFor,hasPlan,validFeatures,validLimit} from './entitlements.mjs';
export const phase9Enabled=()=>process.env.SCHOLI_PHASE9_PLATFORM==='on';
export const passwordAuthEnabled=()=>process.env.SCHOLI_CHAT_PASSWORD_AUTH==='on';

const owner='delossantosjayvee555@gmail.com';
export const personalEnabled=()=>passwordAuthEnabled()&&(process.env.SCHOLI_INDIVIDUAL_PLANS==='on'||
 (!process.env.SCHOLI_INDIVIDUAL_PLANS&&process.env.VERCEL_PROJECT_ID==='prj_V37Xgae2lwEAR8wC6RgONe9Stpmz'));
const integratedFor=email=>phase9Enabled()||personalEnabled()&&email!==owner;
const personal=ent=>personalEnabled()&&!ent.legacy&&!ent.tenant&&['free','individual'].includes(ent.plan);
export const pointsFor=feature=>feature==='deep_research'?15:['study_studio','research_toolkit','literature_matrix','academic_writing','lens','framework'].includes(feature)?6:3;
const prefix='nexus:chat:v1:';
const defaultLimit=PLANS.free.dailyLimit;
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
async function platform(body,token,timeout=26000){
 const home=new URL(process.env.SCHOLI_PLATFORM_ORIGIN||'https://scholinexus.com');
 if(home.protocol!=='https:'||home.username||home.password||home.pathname!=='/'||home.search||home.hash)throw Error('Invalid platform origin');
 const r=await fetch(home.origin+'/api/platform',{method:'POST',redirect:'error',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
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
const platformSessionKey=req=>sessionKey(req)+':platform';
async function platformSession(req){
 const [raw]=await redis(['GET',platformSessionKey(req)]);
 if(typeof raw!=='string')return null;
 try{const x=JSON.parse(raw);return /^personal_[a-f0-9]{64}$/.test(x.token)&&(!x.school||/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(x.school))?x:null;}catch{return null;}
}
async function resolved(req,email,info){
 if(!integratedFor(email)){
  return legacyEntitlement(email,info);
 }
 const session=await platformSession(req);
 if(!session)return null;
 // Re-read real subscription and membership every protected request: no stale paid grant.
 const {data,status}=await platform({action:'chatEntitlement',school:session.school||null},session.token);
 if(status===401)return null;
 if(!data.ok||!data.entitlement)throw Error('Entitlement unavailable');
 const verified=applyEntitlement(data.entitlement,info);
 bindSchool(session,verified);
 return verified;
}
function applyEntitlement(e,info){
 if(!e||!hasPlan(e.plan)||!validFeatures(e.features)||!(e.dailyLimit===null||validLimit(e.dailyLimit)))throw Error('Invalid entitlement');
 const limit=info?.[1]==null||info[1]===''?undefined:Number(info[1]);
 return {...e,dailyLimit:!e.expired&&validLimit(limit)?Math.min(e.dailyLimit??Infinity,limit):e.dailyLimit};
}
function legacyEntitlement(email,info){
 return {...resolveEntitlement({plan:email===owner?'network':'free',limit:info?.[1]==null||info[1]===''?undefined:Number(info[1])}),legacy:true};
}
function accountState(email,info,ent,ttl){
 const points=personal(ent);
 return {...(points?{points:true}:{}),email,ttl,owner:email===owner,limit:ent.legacy?(info[1]?Number(info[1]):defaultLimit):ent.dailyLimit,used:points?(info[4]===day()?Number(info[5]):0):info[2]===day()?Number(info[3]):0,plan:ent.plan,planLabel:ent.label,features:ent.features,tenant:ent.tenant||null,expired:!!ent.expired,phase9:!ent.legacy};
}
const featureDenied=(ent,feature)=>response({error:'This feature is not included in your plan.',feature,plan:ent.plan,upgradeTo:planFor(feature),upgrade:true},403);
function sameSite(req){
 const origin=req.headers.get('origin');
 return (!origin||origin===new URL(req.url).origin)&&!['cross-site','same-site'].includes(req.headers.get('sec-fetch-site'));
}
let lastCheck=0,ready=false,pendingCheck;
async function qrAvailable(){
 if(Date.now()-lastCheck<30000)return ready;
 if(!pendingCheck)pendingCheck=(async()=>{
  try{
   const url='https://script.google.com/macros/s/AKfycbzGUXjmAWe_Id_Ux-8HxkvrQV9Yw8ko6tve0FQkeq-My2vWaw4b33u2y3HWZjiyXvfrMg/exec?availability=1';
   const r=await fetch(url,{signal:AbortSignal.timeout(8000)});
   ready=r.ok&&(await r.json()).open===true;
  }catch{ready=false}
  finally{lastCheck=Date.now();pendingCheck=null}
  return ready;
 })();
 return pendingCheck;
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
 if(!email)return response({email:null,passwordAuth:passwordAuthEnabled(),schoolAccess:phase9Enabled(),...(personalEnabled()?{individualPlans:true}:{})});
 const [info,ttl]=await redis(['HMGET',prefix+digest(email),'disabled','limit','day','today','pointDay','points'],['TTL',sessionKey(req)]);
 if(info[0]==='1')return disabled();
 const ent=await resolved(req,email,info);
 if(!ent&&personalEnabled())return response({email:null,passwordAuth:true,schoolAccess:phase9Enabled(),individualPlans:true},200,setCookie('',0));
 if(!ent)return expired();
 // The plan label/meter are available on the old path too, without changing existing usage rules.
 return response(accountState(email,info,ent,ttl));
 }
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return response({error:'Use JSON POST.'},405);
 const raw=await req.text();
 if(raw.length>20000)return response({error:'Request too large.'},413);
 let b;try{b=JSON.parse(raw)}catch{return response({error:'Invalid JSON.'},400)}
 if(!b||typeof b!=='object'||Array.isArray(b))return response({error:'Invalid request.'},400);
 if(b.action==='robotRoom'){
  const key=sessionKey(req);
  if(!key)return expired();
  const {showcase}=await import('./robotics/showcase.mjs');
  // The room script checks the session and its short-lived seat in one round trip.
  if(b.auto===true&&['sync','leave'].includes(b.op))
   return await showcase(b,digest(key),null,redis,response,key);
  const email=await current(req);
  if(!email)return expired();
  const session=await platformSession(req);
  if(['match','join','create'].includes(b.op)){
   const denied=await requireFeature(req,'multiplayer');
   if(denied)return denied;
  }
  return await showcase(b,digest(key),session?.school||'personal',redis,response,key);
 }
 if(raw.length>2048)return response({error:'Request too large.'},413);
 if(b.action==='presence'){
  const email=await current(req);
  if(!email)return expired();
  const id=digest(email),now=Date.now();
  await redis(['ZADD',prefix+'presence',now,id],['ZREMRANGEBYSCORE',prefix+'presence','-inf',now-120000]);
  return response({ok:true});
 }
 if(b.action==='monitorProof'){
  const {offset,time,signature,view}=b;
  if(!Number.isSafeInteger(time)||Math.abs(Date.now()-time)>60000||!Number.isSafeInteger(offset)||offset<0||
     !['all','live'].includes(view)||typeof signature!=='string'||!/^[a-f0-9]{64}$/.test(signature))return response({error:'Owner only'},403);
  const proof=await fetch('https://scholinexus.com/api/qrph',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},
   body:JSON.stringify({action:'monitorProof',offset,time,signature,view}),signal:AbortSignal.timeout(8000)});
  if(!proof.ok||(await proof.json()).ok!==true)return response({error:'Owner only'},403);
  const cutoff=Date.now()-120000,users=prefix+'users',live=prefix+'presence';
  const [ids,total,online,today]=await redis(view==='live'?['ZREVRANGEBYSCORE',live,'+inf',cutoff,'LIMIT',offset,50]:['ZREVRANGE',users,offset,offset+49],
   ['ZCARD',users],['ZCOUNT',live,cutoff,'+inf'],['ZCOUNT',users,Date.parse(day()+'T00:00:00+08:00'),'+inf']);
  const values=ids.length?await redis(...ids.flatMap(id=>[['HMGET',prefix+id,'email','joined','signedIn','lastChat','requests'],['ZSCORE',live,id]])):[];
  return response({total,online,today,rows:ids.map((id,i)=>{
   const [email,joined,signedIn,lastChat,requests]=values[2*i];
   return {email,joined:Number(joined),signedIn:Number(signedIn),lastChat:Number(lastChat),requests:Number(requests),online:Number(values[2*i+1])>=cutoff};
  })});
 }
 if(b.action==='individualAvailability'&&personalEnabled()){
  if(!await current(req))return expired();
  return response({open:await qrAvailable()});
 }
 if(b.action==='individualCheckout'&&personalEnabled()){
  const email=await current(req);
  if(!email||ownerView(req)||email===owner)return expired();
  const session=await platformSession(req);
  if(!session||session.school)return response({error:'Personal sign-in required.'},403);
  const [info]=await redis(['HMGET',prefix+digest(email),'disabled','limit']);
  if(info[0]==='1')return disabled();
  const ent=await resolved(req,email,info);
  if(!ent||!personal(ent)||ent.plan!=='free'||info[1]&&Number(info[1])<100)return response({error:'Check your current access with support before purchasing.'},409);
  if(!await qrAvailable())return response({error:'Checkout is paused. Free points refresh at midnight in Manila.'},503);
  const {data}=await platform({action:'schools'},session.token);
  const school=data.schools?.find(s=>s.account_kind==='individual'&&s.enabled)?.slug;
  if(!school)return unavailable();
  const bill=await platform({action:'billing',school,provider:'qrph'},session.token);
  if(!bill.data.enabled||bill.data.mode!=='live'||bill.data.plans?.plus_month?.amount_minor!==29900||b.expectedAmount!==29900)
   return response({error:'QRPh checkout is awaiting setup. Please contact support before paying.'},503);
  const order=await platform({action:'checkout',school,product:'plus_month',expectedAmount:29900,provider:'qrph'},session.token);
  if(!order.data.checkoutUrl)return response({error:'Could not start checkout. Please contact support.'},503);
  const url=new URL(order.data.checkoutUrl);
  if(url.origin!=='https://script.google.com'||url.username||url.password||!/^\/macros\/s\/[\w-]{20,}\/exec$/.test(url.pathname)||!/^#ticket=[\w-]+\.[a-f0-9]{64}$/.test(url.hash))return unavailable();
  return response({checkoutUrl:url.href});
 }
 if(b.action==='launch'){
  const grant=await checkPass(b.pass,'launch');
  if(!grant?.session)return response({error:'Open owner chat from Super Admin.'},403);
  return response({ok:true},200,{'set-cookie':'__Host-scholi-owner='+grant.session+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+grant.ttl});
 }
 if(b.action==='localQuestion')return (await guardChat(req))||response({ok:true});
 if(b.action==='logout'){
 if(ownerView(req))return response({ok:true},200,{'set-cookie':'__Host-scholi-owner=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'});
 const key=sessionKey(req);
 if(key){
  const session=(phase9Enabled()||personalEnabled())?await platformSession(req):null;
  await redis(['DEL',key],...((phase9Enabled()||personalEnabled())?[['DEL',platformSessionKey(req)]]:[]));
  if(session)await platform({action:'logout'},session.token).catch(()=>{});
 }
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
 const rows=ids.length?await redis(...ids.map(id=>['HMGET',prefix+id,'email','signedIn','lastChat','requests','joined','limit','disabled','day','today','pointDay','personalRequests'])):[];
 return response({total,days,series,defaultLimit,rows:rows.map(([email,signedIn,lastChat,requests,joined,limit,blocked,date,today,personalDate,requestsToday],i)=>({
   id:ids[i],protected:email===owner,email,signedIn,lastChat,requests:Number(requests),joined:joined||signedIn,limit:limit?Number(limit):null,
   disabled:blocked==='1',today:(date===day()?Number(today):0)+(personalDate===day()?Number(requestsToday):0)
 }))});
 }
 const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
 const login=b.action==='loginPassword';
 const register=['registerSend','registerVerify'].includes(b.action);
 const sending=['send','registerSend'].includes(b.action);
 const legacy=['send','verify'].includes(b.action);
 if(passwordAuthEnabled()? !login&&!register : !legacy)
  return response({error:'Open the current sign-in form and try again.'},400);
 if(!login&&b.accepted!==true||email.length>254||!/^\S+@[^@\s]+\.\S+$/.test(email))return response({error:'Enter your email and accept the account notice.'},400);
 if(!sending&&!login&&!/^\d{6,10}$/.test(b.code||''))return response({error:'Enter the code in your email.'},400);
 if((login||register&&!sending)&&(typeof b.password!=='string'||b.password.length<(login?1:12)||b.password.length>128))return response({error:login?'Enter your password.':'Create a password of 12 to 128 characters.'},400);
 if(b.invite!==undefined&&(typeof b.invite!=='string'||b.invite.length>600))return response({error:'Invalid school invitation.'},400);
 const ip=req.headers.get('x-vercel-forwarded-for')||'local';
 const bucket=prefix+'limit:'+digest(ip)+':'+Math.floor(Date.now()/60000);
 const [count]=await redis(['INCR',bucket],['EXPIRE',bucket,120]);
 if(count>12)return response({error:'Please wait a minute before trying again.'},429);
 const action=login?'loginChatPassword':register?(sending?'sendChatRegistration':'verifyChatRegistration'):(sending?'sendIndividual':'verifyIndividual');
 const {data,status}=await platform({action,email,adult:true,accepted:b.accepted===true,...(!sending&&!login?{code:b.code}:{}),...(login||register&&!sending?{password:b.password}:{})});
 if(!data.ok)return response({error:data.error||'Authentication failed.'},status>=400?status:400);
 if(sending)return data.sent?response({sent:true}):unavailable();
 if(!/^personal_[a-f0-9]{64}$/.test(data.token))return unavailable();
 let school='', verifiedEntitlement=null, cleanup=Promise.resolve();
 const integrated=integratedFor(email);
 if(integrated&&!phase9Enabled()&&(b.school===true||b.invite)){
  await platform({action:'logout'},data.token).catch(()=>{});
  return response({error:'School invitation activation is not yet enabled.'},503);
 }
 if(integrated){
  if(b.invite){const joined=await platform({action:'chatJoin',invite:b.invite},data.token);
   if(!joined.data.ok||!joined.data.school){await platform({action:'logout'},data.token).catch(()=>{});return response({error:joined.data.error||'School access link is unavailable.'},joined.status>=400?joined.status:403);}
   school=joined.data.school;
  }
  else if(b.school===true){
   const [saved]=await redis(['HGET',prefix+digest(email),'school']);
   if(typeof saved!=='string'||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(saved)){
    await platform({action:'logout'},data.token).catch(()=>{});return response({error:'No saved school enrollment. Open your school invitation once, or sign in to your personal account.'},403);
   }
   school=saved;
  }
  const entitlement=await platform({action:'chatEntitlement',school:school||null},data.token);
  if(!entitlement.data.ok||!entitlement.data.entitlement){await platform({action:'logout'},data.token).catch(()=>{});return unavailable();}
  // Validate the returned plan before a local session can be issued.
  try{verifiedEntitlement=applyEntitlement(entitlement.data.entitlement,[]);}
  catch{await platform({action:'logout'},data.token).catch(()=>{});return unavailable();}
 }else{
  // In legacy mode the platform token is verification-only. Revoke it in
  // parallel with local session preparation, with a real bounded request.
  cleanup=platform({action:'logout'},data.token,1500).catch(()=>{});
  if(b.invite||b.school===true){await cleanup;return response({error:'School invitation activation is not yet enabled.'},503);}
 }
 const token=randomBytes(32).toString('hex'), id=digest(email), now=Date.now();
 // Keep the suspension check AFTER authentication, and read the allowance
 // in that same round trip. Do not trust pre-verification account state.
 const [info]=await redis(['HMGET',prefix+id,'disabled','limit','day','today','pointDay','points']);
 if(info[0]==='1'){if(integrated)await platform({action:'logout'},data.token).catch(()=>{});else await cleanup;return disabled();}
 const ent=integrated?applyEntitlement(verifiedEntitlement,info):legacyEntitlement(email,info);
 await redis(['HSETNX',prefix+id,'joined',now],['SET',prefix+'session:'+digest(token),email,'EX',3600],...(integrated?[['SET',prefix+'session:'+digest(token)+':platform',JSON.stringify({token:data.token,school}),'EX',3600]]:[]),['HSET',prefix+id,'email',email,'signedIn',now,...(school&&b.invite?['school',school]:[])],['ZADD',prefix+'users',now,id]);
 await cleanup;
 // A complete, verified snapshot eliminates the redundant initial GET.
 // Subsequent protected requests still re-check the live school entitlement.
 return response(accountState(email,info,ent,3600),200,setCookie(token,3600));
 }catch{return unavailable()}
}
export async function guardChat(req,feature='chat',{debit=true,ssamOnly=false,tool=false}={}){
 if(!sameSite(req))return response({error:'Open the chat site directly.'},403);
 try{
 if(ownerView(req))return await ownerSession(req)?null:expired();
 const email=await current(req);
 if(!email)return expired();
 const key=prefix+digest(email);
 let cap=defaultLimit,points=false,upgrade=false;
 if(integratedFor(email)){
  const [info]=await redis(['HMGET',key,'disabled','limit','day','today','pointDay','points']);
  if(info[0]==='1')return disabled();
  const ent=await resolved(req,email,info);
  if(!ent)return expired();
  points=personal(ent);
  upgrade=points&&ent.plan==='free';
  if(!can(ent,feature)&&upgrade&&PLANS.individual.features.includes(feature))return response({error:'Individual Plus includes this tool.',upgrade:true},403,{'x-scholi-quota':'upgrade'});
  if(!can(ent,feature))return featureDenied(ent,feature);
  // Legacy SSAM institutional records are not a generic school catalog.
  if(ssamOnly&&!ent.legacySSAM)return response({error:'Use your own school portal for its institutional records.'},403);
  if(!debit&&!(points&&tool))return null;
  cap=ent.dailyLimit??-1;
 }else if(!debit)return null;
 const [result]=await redis(['EVAL',consume,2,key,prefix+'daily',day(),cap,Date.now(),day(14),integratedFor(email)?'1':'0',points?pointsFor(feature):0]);
 if(result===-2)return disabled();
 if(result===-1&&points)return response({error:'Insufficient daily points. '+(upgrade?'Upgrade to Plus or wait until midnight in Manila.':'Points refresh at midnight in Manila.'),quota:true,upgrade,cost:pointsFor(feature)},429,{'x-scholi-quota':upgrade?'upgrade':'reset'});
 if(result===-1)return response({error:'Daily question limit reached. Subscribe for a higher allowance, or try again after midnight in Manila.',quota:true},429);
 return null;
 }catch{return unavailable()}
}

// Atomically enforce the Manila-day limit even when multiple tabs submit at once.
export const consume=`
local k=KEYS[1]
if redis.call('HGET',k,'disabled')=='1' then return -2 end
local cap=tonumber(ARGV[2])
if ARGV[5]~='1' then cap=tonumber(redis.call('HGET',k,'limit')) or cap end
local used=0
local cost=tonumber(ARGV[6]) or 0
local dayField=cost>0 and 'pointDay' or 'day'
local countField=cost>0 and 'personalRequests' or 'today'
if redis.call('HGET',k,dayField)==ARGV[1] then used=tonumber(redis.call('HGET',k,countField)) or 0 end
if cost>0 then
 local points=0
 if redis.call('HGET',k,'pointDay')==ARGV[1] then points=tonumber(redis.call('HGET',k,'points')) or 0 end
 if cap>=0 and points+cost>cap then return -1 end
 redis.call('HSET',k,'pointDay',ARGV[1],'points',points+cost)
elseif cap>=0 and used>=cap then return -1 end
redis.call('HSET',k,dayField,ARGV[1],countField,used+1,'lastChat',ARGV[3])
redis.call('HINCRBY',k,'requests',1)
redis.call('HINCRBY',KEYS[2],ARGV[1],1)
redis.call('HDEL',KEYS[2],ARGV[4])
return used+1`;


// Non-question routes check permissions without double-debiting the question allowance.
export const requireFeature=(req,feature,options={})=>guardChat(req,feature,{debit:false,...options});
