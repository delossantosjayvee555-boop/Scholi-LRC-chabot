import {withScope} from './school-scope.mjs';
// Phase 9 policy for the existing handlers; no second chatbot and no handler replacements.
// This is enabled only after configuring the commercial entitlement bridge.
import {personalEnabled,phase9Enabled,requireFeature} from './chat-access.mjs';
const rule=(feature,ssamOnly=false)=>({feature,ssamOnly});
const exact=Object.freeze({
 '/api/deep-research':rule('deep_research'),
 '/api/videos':rule('video_library'),'/api/shelf':rule('read_studio'),
 '/api/vision':rule('lens'),'/api/visuals':rule('visuals'),'/api/images':rule('visuals'),
 '/api/visual-admin':rule('metadata_admin',true),'/api/references':rule('citation_export'),
 '/api/browse':rule('library_catalog',true),'/api/backup':rule('librarian_dashboard',true),
 '/api/lookup':rule('search'),'/api/research/filipiniana':rule('filipiniana'),
 '/api/research/synthesis':rule('research_toolkit'),'/api/research/outline':rule('framework'),
 '/api/research/writing':rule('academic_writing'),'/api/research/native-similarity':rule('similarity'),
 '/api/requests':rule('article_requests',true),'/api/teacher/microsoft':rule('teams'),
 '/api/feedback':rule('chat'),'/api/suggest':rule('search')
});
const academic=Object.freeze({followup:'chat',ddc:'librarian_toolkit',curriculum:'teacher_toolkit',resources:'search',search:'search',apa:'citation_export',fetch:'search',rrl:'research_toolkit'});
const tools=Object.freeze({opac:'library_catalog',recommend:'library_catalog',names:'library_catalog',authority:'librarian_toolkit',doi:'search',quality:'library_catalog',matrix:'literature_matrix',evaluate:'research_toolkit',abstract:'librarian_toolkit',ddc:'librarian_toolkit'});
export function featureForRoute(path,method='GET',action=''){
 // The established cron handlers verify CRON_SECRET themselves; health/config contain no protected operations.
 if(method==='OPTIONS'||['/api/health','/api/config','/api/chat/account','/api/supabase/health','/api/metadata/refresh','/api/top/cron','/api/videolib/cron'].includes(path)||(path==='/api/ask'&&method==='GET'))return null;
 // Existing ask/chat guards consume the request quota; do not charge twice.
 if(['/api/ask','/api/chat'].includes(path))return null;
 if(path==='/api/academic')return Object.hasOwn(academic,action)?rule(academic[action]):null;
 if(path==='/api/tools')return Object.hasOwn(tools,action)?rule(tools[action],['opac','recommend','names','quality'].includes(action)):null;
 if(path==='/api/metadata')return action==='save'?rule('metadata_admin',true):action==='abstract-index'?rule('librarian_toolkit'):rule('search');
 if(Object.hasOwn(exact,path))return exact[path];
 const groups=[
  ['/api/read/cover-admin',rule('metadata_admin',true)],['/api/read/school-unlock',rule('librarian_dashboard',true)],
  ['/api/read/',rule('read_studio')],['/api/videolib/admin',rule('metadata_admin',true)],['/api/videolib/',rule('video_library')],
  ['/api/teacher/',rule('teacher_toolkit')],['/api/research/',rule('research_toolkit')],
  ['/api/admin/',rule('librarian_dashboard',true)],['/api/catalog/',rule('library_catalog',true)],
  ['/api/reservation',rule('reservation',true)],['/api/reading-list',rule('reading_list',true)],
  ['/api/library/',rule('search')],['/api/top/',rule('showcase_films',true)],['/api/live/',rule('live_librarian',true)],
  ['/api/arcade/',rule('arcade')],['/api/games/',rule('arcade')],['/api/leaderboard',rule('certificates')],
  ['/api/multiplayer',rule('multiplayer')],['/api/study/',rule('study_studio')],['/api/documents/',rule('study_studio')]
 ];
 return groups.find(([prefix])=>path.startsWith(prefix))?.[1]||null;
}
const publicPaths=new Set(['/api/health','/api/config','/api/chat/account','/api/supabase/health','/api/metadata/refresh','/api/top/cron','/api/videolib/cron','/api/ask','/api/chat']);
export async function authorizeRoute(req,path=new URL(req.url).pathname){
 if(!phase9Enabled()&&!personalEnabled()||req.method==='OPTIONS'||publicPaths.has(path))return null;
 let action='';
 if(['/api/academic','/api/tools','/api/metadata'].includes(path)&&req.method==='POST'){
  try{const body=await req.clone().json();action=String(body?.action||'').trim();}catch{return Response.json({error:'Invalid JSON.'},{status:400});}
 }
 const access=featureForRoute(path,req.method,action);
 const tool=req.method==='POST'&&(
  ['/api/vision','/api/images','/api/visuals'].includes(path)||path.startsWith('/api/research/')||
  path==='/api/academic'&&['followup','ddc','curriculum','rrl'].includes(action)||
  path==='/api/tools'&&['matrix','evaluate','abstract','authority','ddc'].includes(action));
 if(!phase9Enabled()&&(!tool||!access))return null;
 if(!access)return Response.json({error:'This route is awaiting Phase 9 authorization review.'},{status:403,headers:{'cache-control':'no-store'}});
 return requireFeature(req,access.feature,{ssamOnly:access.ssamOnly,tool});
}
// Vercel invokes several legacy one-segment Node handlers directly. Protect those too,
// while preserving their original request/responses and synchronous behavior off-flag.
export function protectNodeRoute(path,handler,req,res){
 if(!phase9Enabled()&&!personalEnabled())return handler(req,res);
 // Metadata refresh is independently authenticated by the existing CRON_SECRET check.
 if(path==='/api/metadata'&&req.method==='GET'&&req.query?.refresh==='1')return handler(req,res);
 const headers=new Headers();
 for(const [key,value] of Object.entries(req.headers||{}))if(value!=null)headers.set(key,Array.isArray(value)?value.join(','):String(value));
 const host=headers.get('host')||'chat.scholinexus.com';
 let request;
 try{request=new Request(new URL(path,'https://'+host),{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:typeof req.body==='string'?req.body:JSON.stringify(req.body||{})}:{})});}
 catch{res.statusCode=400;return res.end(JSON.stringify({error:'Invalid request.'}));}
 return withScope(()=>authorizeRoute(request,path).then(async denied=>{
  if(!denied)return handler(req,res);
  res.statusCode=denied.status;for(const [k,v] of denied.headers)res.setHeader(k,v);return res.end(await denied.text());
 }));
}
