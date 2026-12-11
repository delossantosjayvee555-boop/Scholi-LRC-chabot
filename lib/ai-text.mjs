/** Bounded configurable provider routing. OpenAI fallback requires an explicit opt-in. */
import { hasOpenCheap, hasNvidia, openCheapChat, nvidiaChat } from './ai.mjs';
import { hasGroq, groqChat } from './groq-pool.mjs';
export const hasOpenAIText=()=>!!(process.env.OPENAI_API_KEY&&process.env.OPENAI_MODEL);
function legacyOrder(){
 const cheap=hasOpenCheap(),open=hasOpenAIText(),nv=hasNvidia(),fbEnv=process.env.SCHOLI_AI_FALLBACK,fb=fbEnv==='on';
 // NVIDIA is primary whenever its key is set, unless SCHOLI_AI_PRIMARY names another provider.
 const primary=process.env.SCHOLI_AI_PRIMARY||(nv?'nvidia':'');
 if(primary==='nvidia'&&nv)return ['nvidia',...(cheap&&fbEnv!=='off'?['opencheap']:[]),...(open&&fb?['openai']:[])];
 const base=primary==='openai'&&open?['openai',...(cheap&&fb?['opencheap']:[])]:cheap?['opencheap',...(open&&fb?['openai']:[])]:open?['openai']:[];
 return nv&&fb?[...base,'nvidia']:base;
}
/** Order in which providers are tried.
 *  Without Groq: exactly the previous routing (NVIDIA / OpenCheap / OpenAI rules above).
 *  With Groq: the free Groq pool first, then the previous routing as EMERGENCY fallback (NVIDIA free endpoints, OpenCheap, and OpenAI only
 *  with SCHOLI_AI_FALLBACK=on). SCHOLI_PAID_EMERGENCY=off removes OpenCheap and OpenAI from the emergency list.
 *  SCHOLI_AI_PRIMARY=nvidia|opencheap|openai puts that provider first and Groq second.
 *  SCHOLI_AI_ORDER="groq,nvidia,opencheap,openai" sets the order explicitly (only configured providers are used). */
export function providerOrder(){
 const env=process.env;
 const have={groq:hasGroq(),nvidia:hasNvidia(),opencheap:hasOpenCheap(),openai:hasOpenAIText()};
 const explicit=String(env.SCHOLI_AI_ORDER||'').toLowerCase().split(/[\s,]+/).filter(x=>x in have&&have[x]);
 if(explicit.length)return [...new Set(explicit)];
 const legacy=legacyOrder();
 if(!have.groq)return legacy;
 const paidOk=env.SCHOLI_PAID_EMERGENCY!=='off';
 const emergency=legacy.filter(x=>x==='nvidia'||paidOk);
 const first=env.SCHOLI_AI_PRIMARY;
 if(['nvidia','opencheap','openai'].includes(first)&&emergency.includes(first))return [first,'groq',...emergency.filter(x=>x!==first)];
 return ['groq',...emergency];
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
export async function aiText(system,input,{maxTokens=1500,timeout=30000,task,priority}={}){
 const order=providerOrder();if(!order.length)throw new Error('AI is not configured.');
 const start=Date.now();let last=null;
 for(let i=0;i<order.length;i++){
  const remaining=timeout-(Date.now()-start);
  if(remaining<100)throw Object.assign(new Error('AI request timed out.'),{status:408});
  const share=i===order.length-1?1:i===0?(order[0]==='groq'?.5:.6):.7;
  const allocation=Math.floor(remaining*share);
  try{
   if(order[i]==='groq')return await groqChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation,task,priority});
   if(order[i]==='opencheap')return await openCheapChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation});
   if(order[i]==='nvidia')return await nvidiaChat(system,[{role:'user',content:input}],{maxTokens,timeout:allocation});
   return await openAIText(system,input,{maxTokens,timeout:allocation});
  }catch(e){
   last=e;
   const retryable=[401,402,403,404,408,410,429,500,502,503,504].includes(e.status)||['TimeoutError','AbortError','TypeError'].includes(e.name);
   if(i===order.length-1||!retryable)throw Object.assign(new Error('AI could not complete this request.'),{status:e.status||503,retryAfterMs:e.retryAfterMs,provider:order[i]});
  }
 }
 throw Object.assign(new Error('AI could not complete this request.'),{status:last?.status||503});
}
