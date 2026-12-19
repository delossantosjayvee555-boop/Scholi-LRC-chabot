/**
 * Vercel (without Next.js) does not send two-part addresses such as /api/catalog/search to api/[...path].mjs.
 * vercel.json rewrites them here, and this file restores the original address for the main handler.
 */
import visuals from '../lib/pilot/visuals.mjs';
import images from '../handlers/images.mjs';
import {ask} from '../lib/pilot/ask.mjs';
import {writing} from '../lib/writing.mjs';
import {nativeSimilarity} from '../lib/native-similarity.mjs';
import {deep} from '../lib/pilot/deep.mjs';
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
  url.pathname = `/api/${path.replace(/\/+$/, "")}`;
  return new Request(url, request);
}
async function adapt(request, handler) {
 const headers = new Headers(); let status=200, body='';
 const req = {url:request.url,query:Object.fromEntries(new URL(request.url).searchParams),method:request.method,headers:Object.fromEntries(request.headers),body:await request.text()};
 const res={setHeader:(k,v)=>headers.set(k,v),get statusCode(){return status},set statusCode(v){status=v},end:(v)=>{body=v}};
 await handler(req,res);return new Response(body,{status,headers});
}
async function dispatch(r,method,p){

 if(p==='/api/library/discover')return Response.json({error:'Library discovery temporarily unavailable'},{status:503});
 if(p.startsWith('/api/read/')){const x=readApi(r);if(x)return x;}
 if(p==='/api/ask'){if(method==='GET')return Response.json({ok:true,version:'4.9.0',providers:providerOrder(),openAIConfigured:hasOpenAIText(),providerVerified:false,...(new URL(r.url).searchParams.get('nexus')==='1'?{engine:nexusCapabilities()}:{})},{headers:{'cache-control':'no-store'}});return method==='POST'?ask(r):Response.json({error:'Use POST'},{status:405});}
 if(p==='/api/deep-research')return deep(r);
 if(p==='/api/videos')return videos(r);
 if(p==='/api/shelf')return shelf(r);
 if(p.startsWith('/api/videolib/'))return videolib(r);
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
 if(p==='/api/visuals')return adapt(r,visuals);
 if(p.startsWith('/api/top/'))return top(r);
 if(p==='/api/images')return adapt(r,images);

 if(p==='/api/public-base')return Response.json(base);
 const params=Object.fromEntries(new URL(r.url).searchParams);
 if(p==='/api/catalog/search')return Response.json(search(params));
 if(p==='/api/catalog/record'){
  const book=base.collection.find(b=>b.id===params.id);
  return book?Response.json({...book,st:[],libName:'Project Gutenberg',copies:[]}):missing();
 }
 const handler=endpoints.get(p);
 return handler?adapt(r,handler):missing();
}
import {service,handle as relay} from '../lib/relay.mjs';
import {context} from '../lib/ai-text.mjs';
import {search,base} from '../lib/public-books.mjs';
import academic from '../handlers/academic.mjs';
import tools from '../handlers/tools.mjs';
import metadata from '../handlers/metadata.mjs';
import references from '../handlers/references.mjs';
import browse from '../handlers/browse.mjs';
const endpoints=new Map([['/api/academic',academic],['/api/tools',tools],['/api/metadata',metadata],['/api/references',references],['/api/browse',browse]]);
const missing=()=>Response.json({error:'Unavailable.'},{status:404});
export async function handle(request){
 const r=restore(request),u=new URL(r.url),p=u.pathname;
 if(p==='/api/service')return relay(r);
 if(p==='/api/chat/account'||p==='/api/vision'){
  u.searchParams.set('route',p.split('/').pop());
  return relay(new Request(u,r));
 }
 if(p==='/api/config')return Response.json({catalog_url:'',hours:[],links:[]});
 if(/^\/api\/(admin|live|reservations|library)(\/|$)/.test(p)||p==='/api/catalog'||/\/(cron|.*admin|refresh)$/.test(p))return missing();
 if(r.headers.has('origin')&&r.headers.get('origin')!==u.origin&&r.headers.get('origin')!=='https://chat.scholinexus.com')return Response.json({}, {status:403});
 try{
  const session=await service(r,'account');
  const user=await session.json();
  if(!session.ok||!(user.email||user.privateView))return Response.json({message:'Please sign in.'},{status:401});
  const state={req:r};
  if(p==='/api/ask'&&r.method==='POST'&&user.limit!=null&&user.used>=user.limit)
   return Response.json({message:'Daily limit reached. Try again tomorrow.'},{status:429});
  const result=await context.run(state,()=>dispatch(r,r.method,p));
  if(state.denied)return state.denied;
  if(!state.called&&r.method==='POST'&&result.ok&&['/api/ask','/api/deep-research'].includes(p)&&!result.headers.get('content-type')?.includes('ndjson')){
   const counted=await service(r,'account',{action:'localQuestion'});
   if(!counted.ok)return counted;
  }
  return result;
 }catch(err){console.error(err.name);return Response.json({message:'Please retry shortly.'},{status:503})}
}
export const GET=handle,POST=handle,PUT=handle,PATCH=handle,DELETE=handle;
