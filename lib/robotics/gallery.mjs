import {validProject} from '../../public/robotics/validate.mjs';
import {sameOrigin,boundedJson,admit,busyResponse} from '../admission.mjs';
const reply = (data,status=200) => Response.json(data,{status,headers:{'cache-control':'no-store'}});
export async function gallery(request,env=process.env,send=fetch) {
  if (!sameOrigin(request)) return reply({error:'Cross-origin request denied'},403);
  const authorization=request.headers.get('authorization');
  if (!/^Bearer \S{20,8192}$/.test(authorization)) return reply({error:'Sign in first.'},401);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return reply({error:'Class storage is not configured.'},503);
  const admission=await admit(request,'robotics-gallery');
  if (!admission.ok) return busyResponse(admission);
  try {
    const call=async (path,method='GET',body) => {
      const url=new URL('/rest/v1/'+path,env.SUPABASE_URL);
      if(url.protocol!=='https:') throw Error();
      const r=await send(url,{method,redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{authorization,apikey:env.SUPABASE_ANON_KEY,'accept-profile':'public',
          'content-profile':'public','content-type':'application/json',prefer:'return=representation'},
        body:body && JSON.stringify(body)});
      if (!r.ok) throw Object.assign(Error(), {status:r.status});
      return r.json();
    };
    const [member]=await call('robot_members?select=classroom,teacher');
    if(!member) return reply({error:'Ask your school to add this account to a class.'},403);
    if(request.method==='GET') {
      const projects=await call('robot_projects?select=id,project,visible&classroom=eq.'+member.classroom);
      return reply({teacher:member.teacher,projects});
    }
    const data=await boundedJson(request,250000);
    if(request.method==='POST' && validProject(data?.project)){
      await call('robot_projects?select=id','POST',{id:crypto.randomUUID(),classroom:member.classroom,project:data.project});
      return reply({ok:true});
    }
    if(request.method==='PUT' && member.teacher && /^[0-9a-f-]{36}$/i.test(data.id) && typeof data.visible==='boolean'){
      const rows=await call('robot_projects?id=eq.'+data.id+'&select=id','PATCH',{visible:data.visible});
      if(rows.length) return reply({ok:true});
    }
    return reply({error:'Invalid or unauthorized change.'},403);
  } catch (error) {
    if(error.status===401) return reply({error:'Session expired. Sign in again.'},401);
    return reply({error:'Class storage unavailable. Check sign-in and project size.'},502); }
  finally { admission.release(); }
}
