import {normalizeRecord} from './universal-library.mjs';
export async function universalLibrary(request){
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
 if(request.method!=='GET')return reply({error:'Use GET'},405);
 const q=new URL(request.url).searchParams.get('q')?.trim();
 if(!q||q.length>200)return reply({error:'Query must contain 1–200 characters'},400);
 const base=process.env.SUPABASE_URL?.trim(),key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^(['"])(.*)\1$/,'$2');
 if(!base||!key)return reply({error:'Library not configured'},503);
 try{
 const url=new URL('/rest/v1/rpc/scholi_library_discover',base);
 if(url.protocol!=='https:')throw Error('HTTPS required');
 const response=await fetch(url,{method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{authorization:'Bearer '+key}),'content-type':'application/json'},body:JSON.stringify({search_text:q}),signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!response.ok){const detail=await response.json().catch(()=>({})); console.warn('Library RPC status',response.status,'code',typeof detail.code==='string'&&/^[A-Z0-9_]{1,30}$/.test(detail.code)?detail.code:'unknown','key format',key.startsWith('sb_secret_')?'secret':key.split('.').length===3?'jwt':'other');throw Error('Database unavailable');}
 const rows=await response.json();
 if(!Array.isArray(rows))throw Error('Invalid response');
 return reply({records:rows.map(normalizeRecord).filter(r=>r&&r.audience==='reviewed-child-safe'),access:'metadata-only'});
 }catch{return reply({error:'Library temporarily unavailable'},503);}
}
