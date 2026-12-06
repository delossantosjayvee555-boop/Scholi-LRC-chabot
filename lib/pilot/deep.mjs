import {deepResearch,buildFramework,providers} from '../pipeline/deep-research.mjs';
import {hasAI} from '../ai.mjs';
import {aiText} from '../ai-text.mjs';
import {admit,busyResponse,boundedJson,sameOrigin} from '../admission.mjs';
export async function deep(request){
 const json=(b,s=200)=>Response.json(b,{status:s,headers:{'cache-control':'no-store'}});
 if(request.method==='GET')return json({ok:true,ai:hasAI(),providers:providers()});
 if(request.method!=='POST')return json({message:'Use POST'},405);
 let lease;
 try{
  if(!sameOrigin(request))return json({message:'Cross-origin request denied.'},403);
  const b=await boundedJson(request,4000);
  lease=await admit(request,'deep');if(!lease.ok)return busyResponse(lease);
  const ai=hasAI()?aiText:undefined;
  if(b.mode==='framework')return json({framework:await buildFramework(b.query,{ai})});
  return json(await deepResearch(b.query,{ai}));
 }catch(e){return json({message:[400,413].includes(e.status)?e.message:'Deep research is unavailable right now. Please try again.'},e.status||500);}finally{lease?.release?.();}
}
