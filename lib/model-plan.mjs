import {enabled,qwen} from './allocation.mjs';
import {workload} from './school-routing.mjs';

// Reviewed catalog snapshot. Prices are operator ceilings per million tokens.
export const catalog=new Map([
 [qwen,[262144,.063,.095]],
 ['llama-3.1-8b',[131072,.03,.06]],
 ['deepseek-v4.1-flash',[1048576,.03,.1]],
 ['deepseek-v4-pro',[1048576,.6,1.2]],
 ['gpt-oss-120b',[131072,.1,.4]],
 ['kimi-k2.5',[262144,.1,.4]],
 ['claude-sonnet-5',[1000000,1.5,7.5]],
 ['gemini-2.5-flash-lite',[1048576,.15,.5]]
]);
export const multi=()=>process.env.SCHOLI_ROUTING_PROFILE==='multi' ||
 (!process.env.SCHOLI_ROUTING_PROFILE&&process.env.VERCEL_PROJECT_ID==='prj_V37Xgae2lwEAR8wC6RgONe9Stpmz'&&
 ['development/router-release','development/adaptive-budget','development/school-controls'].includes(process.env.VERCEL_GIT_COMMIT_REF));

export function plan(system,messages,{task,maxTokens=1500}={},env=process.env){
 const vision=task==='vision';
 const full=messages.filter(m=>m.role==='user').slice(-2).map(m=>m.content).join(' ');
 // Route by the current question, but bill and budget the complete conversation.
 const q=task==='tutor'?full.split('Latest question: ').at(-1):full;
 const bytes=Buffer.byteLength(JSON.stringify([system,...messages]))+32*messages.length+128;
 const tokens=vision?8192+Buffer.byteLength(system)+Buffer.byteLength(messages[0]?.content?.[0]?.text||''):bytes;
 const intent=workload(q);
 const grade=Number((system+' '+q).match(/\bgrade\s*(\d{1,2})\b/i)?.[1]);
 const comparison=task==='tutor'&&/\b(?:compare|contrast|similarities|differences?|relationships? between|relation between|correlation between|in common|how (?:are|is) .+ (?:related|similar|different))\b/i.test(q);
 const lesson=task==='tutor'&&/\b(?:how (?:does|do) .+ work|how .+ works|types of|kinds of|classifications? of)\b/i.test(q);
 const tier=vision?'vision':bytes>16000?'document':
 /\bjson\b/i.test(system)||/\b(structured response|formal proof)\b/i.test(q)?'structured':
 task==='research'||intent==='research'||/\b(thesis|dissertation|rewrite my essay)\b/i.test(q)?'research':
 task==='reasoning'||intent==='reasoning'||comparison?grade<=6?'academic':'reasoning':
 lesson||/\b(science|biology|chemistry|physics|math|photosynthesis|algebra|fraction|equation)\b/i.test(q)?'academic':'routine';
 const defaults={routine:'llama-3.1-8b',academic:'deepseek-v4.1-flash',reasoning:'deepseek-v4-pro',
 structured:'gpt-oss-120b',document:'kimi-k2.5',research:'claude-sonnet-5',vision:'gemini-2.5-flash-lite'};
 const ids=[env['OPENCHEAP_'+tier.toUpperCase()+'_MODEL']??defaults[tier]];
 // Prefer an eligible reasoning alternative when the Pro tariff exceeds policy.
 if(tier==='reasoning')ids.push(defaults.structured);
 // Qwen is a text fallback for long documents and sustained tutor dialogue.
 // Leave routine routing, explicit overrides, eligibility and price limits intact.
 const extended=task==='tutor'&&full.startsWith('Recent conversation:')&&
  (full.match(/^user: /gm)||[]).length>=4;
 if((tier==='document'||(extended&&tier!=='research'&&tier!=='structured'))&&
    !vision&&env.OPENCHEAP_QWEN!=='off')ids.push(qwen);
 if(!vision)ids.push(defaults.academic,defaults.routine);
 let remaining=Number(env.OPENCHEAP_REQUEST_USD??(enabled()&&tier==='research'?.02:.003));
 const result=[];
 for(const model of new Set(ids)){
  if(model===qwen&&(env.OPENCHEAP_QWEN==='off'||(!result.length&&ids[0]!==qwen)))continue;
  if(model==='deepseek-v4-pro'&&env.OPENCHEAP_PRO_REVIEWED!=='on')continue;
  if(!catalog.has(model)||vision!==(model===defaults.vision))continue;
  if(model===defaults.research&&(env.OPENCHEAP_PREMIUM??(enabled()?'on':'off'))!=='on')continue;
  const [context,input,output]=catalog.get(model);
  const limit=Math.min(4096,maxTokens);
  const reserve=(tokens*input+limit*output)/1e6;
  if(!Number.isSafeInteger(limit)||limit<1||tokens+limit>context||!Number.isFinite(remaining)||reserve>remaining)continue;
  result.push({model,tier,reserve,max_price:{input,output,cache:input}});
  remaining-=reserve;
  if(result.length===2||env.SCHOLI_AI_FALLBACK==='off')break;
 }
 return result;
}
