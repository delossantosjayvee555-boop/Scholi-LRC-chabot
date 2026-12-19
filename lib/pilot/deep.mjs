import {deepResearch,buildFramework,providers,adapters} from '../pipeline/deep-research.mjs';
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
  const ai=b.noAI===true?undefined:hasAI()?aiText:undefined;
  if(b.mode==='framework')return json({framework:await buildFramework(b.query,{ai,theory:b.theory,constructs:b.constructs})});
  const result=await deepResearch(b.query,{ai,...(b.noAI===true?{web:{openweb:adapters.openweb}}:{})});
  if(b.noAI===true&&result.status?.includes('source digest'))result.status='Deep research · source digest (paid AI disabled)';
  return json(result);
 }catch(e){return json({message:[400,413].includes(e.status)?e.message:'Deep research is unavailable right now. Please try again.'},e.status||500);}finally{lease?.release?.();}
}
