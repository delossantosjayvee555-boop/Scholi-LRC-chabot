import {sameOrigin} from '../admission.mjs';

const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const normalizedHost=(request)=>{
  const host=new URL(request.url).hostname.toLowerCase().replace(/\.$/,'');
  if(!host||host.length>253||host==='localhost'||/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)||host.includes(':'))return '';
  return host;
};
function supabaseConfig(env){
  try{
    const url=new URL(env.SUPABASE_URL||'');
    if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;
    const anon=String(env.SUPABASE_ANON_KEY||'');
    const service=String(env.SUPABASE_SERVICE_ROLE_KEY||'');
    return anon&&service?{origin:url.origin,anon,service}:null;
  }catch{return null;}
}
async function readJson(response){if(!response.ok)throw new Error('tenant service unavailable');return response.json();}
async function restRows(fetchFn,config,table,query){
  const url=new URL('/rest/v1/'+table,config.origin);url.search=new URLSearchParams(query);
  return readJson(await fetchFn(url,{method:'GET',redirect:'error',headers:{apikey:config.service,authorization:'Bearer '+config.service,accept:'application/json'},signal:AbortSignal.timeout(6000)}));
}

/**
 * Fail-closed tenant context resolver. It only returns context; it does not
 * magically scope legacy handlers or convert the legacy site to multi-tenant.
 */
export async function resolveTenant(request,{env=process.env,fetchFn=fetch,now=()=>Date.now()}={}){
  const config=supabaseConfig(env);if(!config)return{ok:false,status:503,error:'Institution access is not configured.'};
  const authorization=request.headers.get('authorization')||'';
  const tokenMatch=authorization.match(/^Bearer\s+([^\s]{20,8192})$/i);
  if(!tokenMatch)return{ok:false,status:401,error:'Sign in to your institution workspace.'};
  const host=normalizedHost(request);if(!host)return{ok:false,status:404,error:'This host is not a configured institution.'};
  try{
    const user=await readJson(await fetchFn(new URL('/auth/v1/user',config.origin),{method:'GET',redirect:'error',headers:{apikey:config.anon,authorization:'Bearer '+tokenMatch[1]},signal:AbortSignal.timeout(6000)}));
    if(!uuid.test(String(user?.id||'')))return{ok:false,status:401,error:'Sign in to your institution workspace.'};
    const domains=await restRows(fetchFn,config,'tenant_domains',{select:'tenant_id',hostname:'eq.'+host,verified_at:'not.is.null',limit:'2'});
    if(!Array.isArray(domains)||domains.length!==1||!uuid.test(String(domains[0]?.tenant_id||'')))return{ok:false,status:404,error:'This host is not a verified institution workspace.'};
    const tenantId=domains[0].tenant_id;
    const memberships=await restRows(fetchFn,config,'tenant_memberships',{select:'role,status',tenant_id:'eq.'+tenantId,user_id:'eq.'+user.id,status:'eq.active',limit:'2'});
    if(!Array.isArray(memberships)||memberships.length!==1)return{ok:false,status:403,error:'You do not have access to this institution workspace.'};
    const tenants=await restRows(fetchFn,config,'tenants',{select:'id,slug,name,status',id:'eq.'+tenantId,status:'eq.active',limit:'2'});
    if(!Array.isArray(tenants)||tenants.length!==1)return{ok:false,status:403,error:'This institution workspace is unavailable.'};
    const subscriptions=await restRows(fetchFn,config,'tenant_subscriptions',{select:'plan,status,period_starts_at,period_ends_at',tenant_id:'eq.'+tenantId,limit:'2'});
    const active=(Array.isArray(subscriptions)?subscriptions:[]).filter(s=>['active','trialing'].includes(s?.status)&&(!s.period_starts_at||Date.parse(s.period_starts_at)<=now())&&(!s.period_ends_at||Date.parse(s.period_ends_at)>now()));
    if(active.length!==1)return{ok:false,status:402,error:'This institution subscription is not active.'};
    const tenant=tenants[0],membership=memberships[0],subscription=active[0];
    return{ok:true,context:{userId:user.id,tenant:{id:tenant.id,slug:tenant.slug,name:tenant.name},role:membership.role,subscription:{plan:subscription.plan,status:subscription.status,periodEndsAt:subscription.period_ends_at||null}}};
  }catch{return{ok:false,status:503,error:'Institution access could not be verified.'};}
}

export async function tenantContext(request,options={}){
  if(request.method!=='GET')return json({error:'Use GET.'},405);
  if(!sameOrigin(request))return json({error:'Cross-origin request denied.'},403);
  const result=await resolveTenant(request,options);
  if(!result.ok)return json({error:result.error},result.status);
  return json({ok:true,...result.context});
}
