import {allowedScene,photo} from '../lib/images/photo.mjs';
import {account,phase9Enabled} from '../lib/chat-access.mjs';
import {protectNodeRoute} from '../lib/feature-routes.mjs';
/** ScholiNexus educational image generation. Requires OPENAI_API_KEY. */
import { hasAI,hasOpenCheap } from '../lib/ai.mjs';
import { aiText } from '../lib/ai-text.mjs';
import {generationStatus} from '../lib/images/capability.mjs';
import {renderGeneratedDiagram} from '../lib/images/generated-diagram.mjs';
import { getSettings, reserveGeneration } from '../lib/images/store.mjs';
export const config = { maxDuration: 60 };
const MAX=4000;
// Only the static SVG subset required for diagrams is accepted. No external references or CSS.
const SVG_TAGS=new Set('svg g defs marker path rect circle ellipse line polyline polygon text tspan title desc linearGradient radialGradient stop clipPath'.split(' '));
const SVG_ATTRS=new Set('xmlns viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity stroke-opacity font-family font-size font-weight text-anchor dominant-baseline transform id marker-end marker-start markerWidth markerHeight refX refY orient markerUnits offset stop-color stop-opacity gradientUnits gradientTransform clip-path'.split(' '));
export function safeSvg(raw){
 const m=String(raw).match(/<svg\b[\s\S]*<\/svg>/i);if(!m||m[0].length>100000)return null;
 let s=m[0];if(/<!|<\?|&(?:#|[a-z]+;)/i.test(s.replace(/&(?:amp|lt|gt|quot|apos);/g,'')))return null;
 const tags=s.match(/<[^>]*>/g)||[];const stack=[];
 for(const token of tags){
  const t=token.match(/^<(\/?)([A-Za-z][A-Za-z0-9]*)([\s\S]*?)(\/?)>$/);
  if(!t||!SVG_TAGS.has(t[2]))return null;
  if(t[1]){if(t[3].trim()||t[4]||stack.pop()!==t[2])return null;continue;}
  if(t[2]==='svg'&&stack.length)return null;
  let attrs=t[3],seen=new Set();
  while(attrs.trim()){
   const a=attrs.match(/^\s+([A-Za-z][A-Za-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/);
   if(!a||!SVG_ATTRS.has(a[1])||seen.has(a[1]))return null;
   const v=a[2]??a[3];seen.add(a[1]);attrs=attrs.slice(a[0].length);
   if(a[1]==='xmlns'){if(v!=='http://www.w3.org/2000/svg')return null;}
   else if(/https?:|javascript:|data:|@import|[<>]/i.test(v)||(/url\(/i.test(v)&&!/^url\(#[A-Za-z0-9_-]+\)$/.test(v)))return null;
  }
  if(!t[4])stack.push(t[2]);
 }
 if(stack.length||/<[^>]*$/.test(s.replace(/<[^>]*>/g,'')))return null;
 if(!/^<svg[^>]*\sxmlns=/i.test(s))s=s.replace(/^<svg/i,'<svg xmlns="http://www.w3.org/2000/svg"');
 return s;
}
async function drawSvg(composed,size){
 const raw=await aiText('Create a concise factual classroom diagram as JSON only. Schema: {"title":"short title","layout":"flow|cycle|groups","items":[{"label":"short label, max 23 characters","detail":"short explanation, max 90 characters"}]}. Give 2 to 6 items, no markdown, no HTML, no SVG, no links. Use flow for ordered processes, cycle for repeating processes, groups for related concepts. Use familiar vocabulary appropriate to the requested grade. Avoid speculative data and inappropriate content. Keep every detail simple and directly relevant.',composed,{maxTokens:1000,timeout:40000});
 return renderGeneratedDiagram(raw);
}
const buckets=new Map();
function limited(req){const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();const now=Date.now();const recent=(buckets.get(ip)||[]).filter(t=>now-t<60000);if(recent.length>=(Number(process.env.IMAGE_RATE_PER_MIN)||12))return true;recent.push(now);buckets.set(ip,recent);return false;}
function send(res,status,data){res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');res.end(JSON.stringify(data));}
function clean(v,n=MAX){return String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n)}
async function handler(req,res){
 if(req.method==='GET')return send(res,200,{ok:true,...await generationStatus()});
 if(req.method!=='POST'){res.setHeader('allow','GET, POST');return send(res,405,{ok:false,error:'Use POST.'});}
 if(limited(req))return send(res,429,{ok:false,error:'Image generation limit reached. Please wait one minute before trying again.'});
 if(!process.env.OPENAI_API_KEY&&!hasAI())return send(res,503,{ok:false,error:'AI illustration is not configured by the librarian.'});
 let body=req.body;if(typeof body==='string'){try{body=JSON.parse(body)}catch{return send(res,400,{ok:false,error:'Invalid JSON.'})}}
 const isPhoto=body?.mode==='photo';
 const prompt=clean(body?.prompt);
 if(isPhoto&&!allowedScene(prompt))return send(res,400,{ok:false,error:'Describe a school-safe scene in up to 600 characters without personal information.'});
 if(isPhoto&&!hasOpenCheap())return send(res,503,{ok:false,error:'Photo generation is unavailable. Try a diagram with /image.'});
 if(!isPhoto&&prompt.length<8)return send(res,400,{ok:false,error:'Please describe the educational image you want.'});
 {const st=await getSettings();if(!st.generationEnabled)return send(res,403,{ok:false,error:'AI illustration is switched off by the librarian.'});const readiness=await generationStatus(st);if(!readiness.available&&readiness.reason!=='daily-limit')return send(res,503,{ok:false,error:'AI illustration is not ready; the librarian must check its provider and shared usage settings.'});if(!await reserveGeneration(st.dailyGenerationLimit))return send(res,429,{ok:false,error:'The daily limit was reached or generation accounting is unavailable.'})}
 if(isPhoto){
  try{return send(res,200,await photo(prompt));}
  catch(e){
   if(e.status===402)return send(res,402,{ok:false,error:e.credit?'OpenCheap requires paid image credits. Contact your librarian or use /image for a diagram.':'School AI budget unavailable for photos.'});
   if(e.status===400)return send(res,400,{ok:false,error:'The image provider declined this request. Please describe another school-safe scene.'});
   console.warn('Photo request failed',e.status||'invalid response or timeout');
   return send(res,e.status===429?429:502,{ok:false,error:'Could not generate this photo. Try another scene or try again later.'});
  }
 }
 const grade=clean(body?.grade||'Grade School',80),style=clean(body?.style||'clear educational illustration',120),ratio=['1024x1024','1536x1024','1024x1536'].includes(body?.size)?body.size:'1024x1024';
 const composed=`Create an original, age-appropriate educational visual for ${grade} learners. Visual style: ${style}. Topic and required content: ${prompt}. Make the visual clear, accurate, inclusive, uncluttered, and suitable for classroom learning. Use readable labels only when necessary. Do not invent factual data, citations, logos, or school insignia.`;
 if(hasAI()&&process.env.SCHOLI_IMAGE_PROVIDER!=='openai'){try{const svg=await drawSvg(composed,ratio);if(!svg)return send(res,502,{ok:false,error:'The diagram came back incomplete. Try again or ask for a simpler diagram.'});return send(res,200,{ok:true,mime:'image/svg+xml',image_data:Buffer.from(svg).toString('base64'),revised_prompt:composed,notice:'AI-suggested content rendered in ScholiNexus’s classroom diagram layout. Verify labels and factual details before classroom use.'})}catch(e){return send(res,e.status===429?429:502,{ok:false,error:'The diagram provider could not complete the request. Please try later.'})}}
 try{const r=await fetch('https://api.openai.com/v1/images/generations',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_IMAGE_MODEL||'gpt-image-1',prompt:composed,size:ratio,n:1,quality:'medium'}) ,signal:AbortSignal.timeout(52000)});const j=await r.json().catch(()=>({}));if(!r.ok)return send(res,r.status===429?429:502,{ok:false,error:r.status===429?'Image provider is busy. Please try later.':'Image provider could not complete the request.'});const item=j.data?.[0];if(!item?.b64_json)return send(res,502,{ok:false,error:'The image provider returned no image data.'});return send(res,200,{ok:true,mime:'image/png',image_data:item.b64_json,revised_prompt:item.revised_prompt||composed,notice:'AI-generated educational illustration. Verify labels and factual details before classroom use.'});}
 catch(e){return send(res,504,{ok:false,error:'Image generation timed out or could not connect. Please try again.'})}
}


export default async function protectedHandler(req,res){
 if(req.method==='POST'&&!phase9Enabled()){
  const state=await account(new Request('https://chat.scholinexus.com/api/images',{headers:req.headers}));
  if(!state.ok)return send(res,state.status,await state.json());
  if(!(await state.json()).email)return send(res,401,{ok:false,error:'Sign in to draw a classroom diagram.'});
 }
 return protectNodeRoute('/api/images',handler,req,res);
}
