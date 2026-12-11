/** Bounded configurable provider routing. OpenAI fallback requires an explicit opt-in. */
import { hasOpenCheap, hasNvidia, openCheapChat, nvidiaChat } from './ai.mjs';
import { hasGroq, groqChat } from './groq-pool.mjs';
export const hasOpenAIText=()=>!!(process.env.OPENAI_API_KEY&&process.env.OPENAI_MODEL);
function legacyProviderOrder(){
 const cheap=hasOpenCheap(),open=hasOpenAIText(),nv=hasNvidia(),fbEnv=process.env.SCHOLI_AI_FALLBACK,fb=fbEnv==='on';
 // NVIDIA is primary whenever its key is set, unless SCHOLI_AI_PRIMARY names another provider.
 const primary=process.env.SCHOLI_AI_PRIMARY||(nv?'nvidia':'');
 if(primary==='nvidia'&&nv)return ['nvidia',...(cheap&&fbEnv!=='off'?['opencheap']:[]),...(open&&fb?['openai']:[])];
 const base=primary==='openai'&&open?['openai',...(cheap&&fb?['opencheap']:[])]:cheap?['opencheap',...(open&&fb?['openai']:[])]:open?['openai']:[];
 return nv&&fb?[...base,'nvidia']:base;
}
export function providerOrder(){
 const primary=process.env.SCHOLI_AI_PRIMARY;
 if(!hasGroq())return legacyProviderOrder();
 const free=['groq',...(hasNvidia()?['nvidia']:[])];
 if(primary==='nvidia'&&hasNvidia())free.reverse();
 if(process.env.SCHOLI_AI_FALLBACK==='off')return free.slice(0,1);
 const paid=process.env.SCHOLI_AI_FALLBACK==='on'?[...(hasOpenCheap()?['opencheap']:[]),...(hasOpenAIText()?['openai']:[])]:[];
 return [...free,...paid];
}
export async function openAIText(system,input,{maxTokens=1000,timeout=30000}={}){
 const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model:process.env.OPENAI_MODEL,instructions:system,input,max_output_tokens:maxTokens,store:false}),signal:AbortSignal.timeout(timeout)});
 if(!r.ok)throw Object.assign(new Error('AI provider unavailable.'),{status:r.status});
 const j=await r.json();
 const parts=(j.output||[]).flatMap(x=>x.content||[]);
 if(parts.some(x=>x.type==='refusal'))throw Object.assign(new Error('AI declined this request.'),{status:400});
 const text=String(j.output_text||parts.filter(x=>x.type==='output_text').map(x=>x.text).join('\n')).trim();
 if(!text)throw Object.assign(new Error('AI provider returned an empty response.'),{status:502});
 return text;
}
export async function aiText(system,input,{maxTokens=1500,timeout=30000}={}){
 const order=providerOrder();if(!order.length)throw new Error('AI is not configured.');
 const start=Date.now();
 for(let i=0;i<order.length;i++){
  const remaining=timeout-(Date.now()-start);
  if(remaining<100)throw new Error('AI request timed out.');
  const allocation=i<order.length-1?Math.floor(remaining*.6):remaining;
  try{
   if(order[i]==='groq')return await groqChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation});
   if(order[i]==='opencheap')return await openCheapChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation});
   if(order[i]==='nvidia')return await nvidiaChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation});
   return await openAIText(system,input,{maxTokens,timeout:allocation});
  }catch(e){
   console.warn('[ai] provider '+order[i]+' failed: HTTP '+(e.status||'n/a')+' '+String(e.message||'').slice(0,160));
   const retryable=[401,402,403,404,408,410,429,500,502,503,504].includes(e.status)||['TimeoutError','AbortError','TypeError'].includes(e.name);
   if(i===order.length-1||!retryable)throw Object.assign(new Error('AI could not complete this request.'),{status:e.status||503});
  }
 }
}
