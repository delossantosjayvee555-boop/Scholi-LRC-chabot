import {multi} from './model-plan.mjs';
import {schoolProfile} from './school-routing.mjs';
import {freeOnly} from './free-api-policy.mjs';
/** Bounded configurable provider routing. OpenAI fallback requires an explicit opt-in. */
import { hasOpenCheap, hasNvidia, openCheapChat, nvidiaChat } from './ai.mjs';
import { hasGroq, groqChat } from './groq-pool.mjs';
export const hasOpenAIText=()=>!freeOnly()&&!!(process.env.OPENAI_API_KEY&&process.env.OPENAI_MODEL);
function legacyProviderOrder(){
 const cheap=hasOpenCheap(),open=hasOpenAIText(),nv=hasNvidia(),fbEnv=process.env.SCHOLI_AI_FALLBACK,fb=fbEnv==='on';
 // NVIDIA is primary whenever its key is set, unless SCHOLI_AI_PRIMARY names another provider.
 const primary=process.env.SCHOLI_AI_PRIMARY||(nv?'nvidia':'');
 if(primary==='nvidia'&&nv)return ['nvidia',...(cheap&&fbEnv!=='off'?['opencheap']:[]),...(open&&fb?['openai']:[])];
 const base=primary==='openai'&&open?['openai',...(cheap&&fb?['opencheap']:[])]:cheap?['opencheap',...(open&&fb?['openai']:[])]:open?['openai']:[];
 return nv&&fb?[...base,'nvidia']:base;
}
function configuredProviderOrder(){
 const primary=process.env.SCHOLI_AI_PRIMARY,fbEnv=process.env.SCHOLI_AI_FALLBACK;
 const avail={groq:hasGroq(),nvidia:hasNvidia(),opencheap:hasOpenCheap(),openai:hasOpenAIText()};
 // An explicit operator order wins, limited to providers that are actually configured.
 const explicit=process.env.SCHOLI_AI_ORDER;
 if(explicit)return [...new Set(explicit.split(',').map(x=>x.trim()).filter(x=>avail[x]))];
 if((schoolProfile()||multi())&&avail.opencheap&&process.env.SCHOLI_PAID_EMERGENCY!=='off'){
   return ['opencheap',...(fbEnv==='off'?[]:[...(avail.groq?['groq']:[]),...(avail.nvidia?['nvidia']:[])])];
 }
 if(!avail.groq)return legacyProviderOrder();
 // Groq (free pool) first, then the free NVIDIA endpoint; paid providers are an emergency fallback only.
 // OpenCheap is the paid emergency route unless disabled; direct OpenAI requires SCHOLI_AI_FALLBACK=on.
 const emergency=process.env.SCHOLI_PAID_EMERGENCY!=='off'&&fbEnv!=='off';
 const paid=emergency?[...(avail.opencheap?['opencheap']:[]),...(avail.openai&&fbEnv==='on'?['openai']:[])]:[];
 const order=['groq',...(avail.nvidia?['nvidia']:[]),...paid];
 if(primary&&order.includes(primary))order.splice(order.indexOf(primary),1),order.unshift(primary);
 return order;
}
export function providerOrder(){
 const order=configuredProviderOrder();
 return freeOnly()?order.filter(x=>['groq','nvidia'].includes(x)):order;
}
export async function openAIText(system,input,{maxTokens=1000,timeout=30000}={}){
 if(freeOnly())throw Object.assign(new Error('Paid AI is disabled.'),{status:503});
 const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model:process.env.OPENAI_MODEL,instructions:system,input,max_output_tokens:maxTokens,store:false}),signal:AbortSignal.timeout(timeout)});
 if(!r.ok)throw Object.assign(new Error('AI provider unavailable.'),{status:r.status});
 const j=await r.json();
 const parts=(j.output||[]).flatMap(x=>x.content||[]);
 if(parts.some(x=>x.type==='refusal'))throw Object.assign(new Error('AI declined this request.'),{status:400});
 const text=String(j.output_text||parts.filter(x=>x.type==='output_text').map(x=>x.text).join('\n')).trim();
 if(!text)throw Object.assign(new Error('AI provider returned an empty response.'),{status:502});
 return text;
}
// Cooldowns are scoped to one provider/model on this warm instance.
const retryAt=new Map();
export async function aiText(system,input,{maxTokens=1500,timeout=30000,tutor=false,task,onFailure,onText}={}){
 const order=providerOrder();if(!order.length)throw new Error('AI is not configured.');
 const textModel=process.env.NVIDIA_TEXT_FALLBACK_MODEL||'nvidia/nemotron-3.5-lightning-30b-a3b';
 if(tutor && order.includes('nvidia') && (!process.env.NVIDIA_BASE_URL || /^https:\/\/integrate\.api\.nvidia\.com\/v1\/?$/i.test(process.env.NVIDIA_BASE_URL)) && textModel!=='off' && textModel!==process.env.NVIDIA_MODEL && process.env.SCHOLI_AI_FALLBACK!=='off'){
   // Give the text endpoint the larger time budget for chat. Keep explicit model preferences.
   order.splice(order.indexOf('nvidia')+(process.env.NVIDIA_MODEL&&process.env.NVIDIA_MODEL!=='nvidia/nemotron-3.5-super-vl-120b-a12b'?1:0),0,'nvidia-text');
 }
 const start=Date.now();
 let lastStatus=503;
 for(let i=0;i<order.length;i++){
  if(tutor && retryAt.get(order[i])>Date.now())continue;
  const remaining=timeout-(Date.now()-start);
  if(remaining<100)throw new Error('AI request timed out.');
  const allocation=i<order.length-1?Math.floor(remaining*.6):remaining;
  try{
   const complete = async () => {
     if(order[i]==='groq')return await groqChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation,onText});
     if(order[i]==='opencheap')return await openCheapChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation,task});
     if(order[i]==='nvidia-text')return await nvidiaChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation,onText,model:textModel});
     if(order[i]==='nvidia')return await nvidiaChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation,onText});
     return await openAIText(system,input,{maxTokens,timeout:allocation});
   };
   const result = await complete();
   if(!tutor)return result;
   const visible=result.replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
   if(!visible||/<\/?think>/i.test(visible))throw Object.assign(new Error('Missing final answer'),{status:502});
   return visible;
  }catch(e){
   if(onText)onText('');
   lastStatus=e.status||(e instanceof SyntaxError?502:503);
   if(Number.isInteger(lastStatus))onFailure?.(order[i],lastStatus);
   console.warn('[ai] provider '+order[i]+' failed: HTTP '+lastStatus);
   if(tutor && !e.localBusy){
     const until=Date.now()+([401,402,403].includes(lastStatus)?60000:15000);
     retryAt.set(order[i],until);
     if(order[i].startsWith('nvidia')&&[401,402,403].includes(lastStatus))retryAt.set(order[i]==='nvidia'?'nvidia-text':'nvidia',until);
   }
   const retryable=(e instanceof SyntaxError)||(tutor&&[400,422].includes(e.status))||[401,402,403,404,408,410,429,500,502,503,504].includes(e.status)||['TimeoutError','AbortError','TypeError'].includes(e.name);
   if(i===order.length-1||!retryable)throw Object.assign(new Error('AI could not complete this request.'),{status:e.status||503});
  }
 }
 throw Object.assign(new Error('AI temporarily unavailable'),{status:lastStatus});
}

