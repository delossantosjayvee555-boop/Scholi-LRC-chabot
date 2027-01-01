import {schoolPlatform} from '../lib/school-platform.mjs';
import {discover} from '../lib/discovery-directory.mjs';
import {withScope} from '../lib/school-scope.mjs';
import {report,enabled} from '../lib/allocation.mjs';
import {multi} from '../lib/model-plan.mjs';
import {study} from '../lib/study.mjs';
import {authorizeRoute} from '../lib/feature-routes.mjs';
/**
 * Vercel (without Next.js) does not send two-part addresses such as /api/catalog/search to api/[...path].mjs.
 * vercel.json rewrites them here, and this file restores the original address for the main handler.
 */
import {account,guardChat,personalEnabled,requireFeature} from '../lib/chat-access.mjs';
import * as main from './[...path].mjs';
import visuals from '../lib/pilot/visuals.mjs';
import visualAdmin from '../lib/pilot/visual-admin.mjs';
import images from './images.mjs';
import {ask} from '../lib/pilot/ask.mjs';
import {writing} from '../lib/writing.mjs';
import {nativeSimilarity} from '../lib/native-similarity.mjs';
import {supabaseHealth} from '../lib/supabase-health.mjs';
import {deep} from '../lib/pilot/deep.mjs';
import {vision} from '../lib/vision.mjs';
import {providerOrder,hasOpenAIText,aiText} from '../lib/ai-text.mjs';
import {admit,busyResponse,sameOrigin,boundedJson} from '../lib/admission.mjs';
import {createReadApi,readRoute} from '../lib/read/api.mjs';
import {teacherPolish} from '../lib/teacher.mjs';
import {teacherResources} from '../lib/teacher-resources.mjs';
import {teacherMicrosoft} from '../lib/teacher-microsoft.mjs';
import {teacherWorkspace} from '../lib/teacher-workspace.mjs';
import {filipiniana,synthesis as rtkSynthesis,outline as rtkOutline} from '../lib/research/rtk-api.mjs';
import {GET as lookup} from '../lib/lookup.mjs';
import {capabilities as nexusCapabilities} from '../lib/search/engine.mjs';
import {top} from '../lib/top/handler.mjs';
import {videos} from '../lib/videos.mjs';
import {shelf} from '../lib/shelf.mjs';
import {videolib} from '../lib/videolib/handler.mjs';

const readApi=readRoute(createReadApi({aiText,admit,busyResponse,sameOrigin,boundedJson}));
export const config = { maxDuration: 60 };

export function restore(request) {
  const url = new URL(request.url);
  const path = url.searchParams.get('__p');
  if (path === null) return request;
  for (const k of ['__p', 'first', 'rest']) url.searchParams.delete(k);
  url.pathname = `/api/${path}`;
  return new Request(url, request);
}
async function adapt(request, handler) {
 const headers = new Headers(); let status=200, body='';
 const req = {method:request.method,headers:Object.fromEntries(request.headers),body:await request.text()};
 const res={setHeader:(k,v)=>headers.set(k,v),get statusCode(){return status},set statusCode(v){status=v},end:(v)=>{body=v}};
 await handler(req,res);return new Response(body,{status,headers});
}
const run = (method) => async (request) => withScope(async()=>{
 const r=restore(request),p=new URL(r.url).pathname;
 if(p==='/api/school-platform')return schoolPlatform(r);
 if(p==='/api/robotics/tutor'&&method==='POST'&&personalEnabled()){
  const denied=await requireFeature(r,'chat',{tool:true});
  if(denied)return denied;
 }
 if(p==='/api/robotics/tutor')return (await import('../lib/robotics/tutor.mjs')).tutor(r,aiText);
 if(p.startsWith('/api/robotics/'))return (await import('../lib/robotics/classroom.mjs')).classroom(r);
 if(p==='/api/chat/account')return account(r);
 if(method==='POST'&&['/api/ask','/api/deep-research','/api/study'].includes(p)){
   const denied=await guardChat(r,p==='/api/deep-research'?'deep_research':p==='/api/study'?'study_studio':'chat');
   if(denied)return denied;
 }
 if(p==='/api/study')return study(r);
 if(p!=='/api/images'&&!(method==='POST'&&p==='/api/deep-research')){const denied=await authorizeRoute(r,p);if(denied)return denied;}
 if(p==='/api/library/discover')return discover(r);
 if(p==='/api/read/cover-admin'){const {coverAdmin}=await import('../lib/read/cover-admin.mjs');return coverAdmin(r);}
 if(p.startsWith('/api/read/')){const x=readApi(r);if(x)return x;}
 if(p==='/api/ask'&&method==='GET'&&new URL(r.url).searchParams.has('allocation'))return report(r);
 if(p==='/api/ask'){if(method==='GET')return Response.json({ok:true,version:'4.9.0',providers:providerOrder(),openAIConfigured:hasOpenAIText(),providerVerified:false,...(multi()?{routing:enabled()?'adaptive-v2':'multi-v1'}:{}),...(new URL(r.url).searchParams.get('nexus')==='1'?{engine:nexusCapabilities()}:{})},{headers:{'cache-control':'no-store'}});return method==='POST'?ask(r,main.internalChat):Response.json({error:'Use POST'},{status:405});}
 if(p==='/api/deep-research')return deep(r);
 if(p==='/api/videos')return videos(r);
 if(p==='/api/shelf')return shelf(r);
 if(p.startsWith('/api/videolib/'))return videolib(r);
 if(p==='/api/vision')return vision(r);
 if(p==='/api/teacher/polish')return teacherPolish(r);
 if(p==='/api/teacher/resources')return teacherResources(r);
 if(p==='/api/teacher/microsoft')return teacherMicrosoft(r);
 if(p==='/api/teacher/workspace')return teacherWorkspace(r);
 if(p==='/api/research/writing')return writing(r);
 if(p==='/api/lookup')return method==='GET'?lookup(r):Response.json({error:'Use GET'},{status:405});
 if(p==='/api/research/filipiniana')return filipiniana(r);
 if(p==='/api/research/synthesis')return rtkSynthesis(r);
 if(p==='/api/research/outline')return rtkOutline(r);
 if(p==='/api/research/native-similarity')return nativeSimilarity(r);
 if(p==='/api/supabase/health')return supabaseHealth(r);
 if(p==='/api/visuals')return adapt(r,visuals);
 if(p.startsWith('/api/top/'))return top(r);
 if(p==='/api/images')return adapt(r,images);
 if(p==='/api/visual-admin')return adapt(r,visualAdmin);
 return main[method](r);
});
export const GET = run('GET');
export const POST = run('POST');
export const PUT = run('PUT');
export const PATCH = run('PATCH');
export const DELETE = run('DELETE');
export const HEAD = run('HEAD');
export const OPTIONS = run('OPTIONS');

