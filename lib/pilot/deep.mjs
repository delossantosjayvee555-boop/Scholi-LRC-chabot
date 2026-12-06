import {deepResearch,buildFramework,providers} from '../pipeline/deep-research.mjs';
import {hasAI} from '../ai.mjs';
import {aiText} from '../ai-text.mjs';
import {limiter} from '../images/http.mjs';
const limits=limiter('deep',5);
export async function deep(request){
 const json=(b,s=200)=>Response.json(b,{status:s,headers:{'cache-control':'no-store'}});
 if(request.method==='GET')return json({ok:true,ai:hasAI(),providers:providers()});
 if(request.method!=='POST')return json({message:'Use POST'},405);
 try{
  const raw=await request.text();if(raw.length>4000)return json({message:'That request is too long.'},413);
  const b=JSON.parse(raw||'{}');
  if(limits({headers:Object.fromEntries(request.headers)}))return json({message:'Please wait a minute before another deep research request.'},429);
  const ai=hasAI()?aiText:undefined;
  if(b.mode==='framework')return json({framework:await buildFramework(b.query,{ai})});
  return json(await deepResearch(b.query,{ai}));
 }catch(e){return json({message:e.status===400?e.message:'Deep research is unavailable right now. Please try again.'},e.status||500);}
}
