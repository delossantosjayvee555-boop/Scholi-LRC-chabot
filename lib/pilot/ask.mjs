import {guide} from '../../public/library-guide.mjs';
import {legacyIntent} from '../pipeline/legacy-intent.mjs';
import {prepare,answerQuestion} from '../pipeline/answer.mjs';
import {hasAI} from '../ai.mjs';
import {aiText} from '../ai-text.mjs';
import {admit,busyResponse,boundedJson,sameOrigin} from '../admission.mjs';
import {crawlTopic} from '../research/open-concept.mjs';
// A warm instance avoids repeatedly contacting a rejected provider, then retries automatically.
let retryAIAt=0,retryStatus=503;
// Warm-instance circuit breaker: after a provider failure, later questions skip straight to the local tiers
// instead of each waiting out a full timeout. Credential/billing problems back off longer than transient ones.
const HARD=[401,402,403];
async function optionalAI(system,input,options){
  if(Date.now()<retryAIAt)throw Object.assign(new Error('AI temporarily unavailable'),{status:retryStatus});
  try{return await aiText(system,input,options);}catch(e){
    const status=Number(e?.status)||503;
    const wait=HARD.includes(status)?60000:e?.retryAfterMs?Math.min(300000,Math.max(5000,Number(e.retryAfterMs)||0)):15000;
    retryAIAt=Date.now()+wait;retryStatus=status;
    throw e;
  }
}
export async function ask(request,legacy){
  const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
  let lease;
  try {
    if(!sameOrigin(request))return json({message:'Cross-origin request denied.'},403);
    const b=await boundedJson(request);
    const msgs=(Array.isArray(b.messages)?b.messages:[]).filter(m=>['assistant','user'].includes(m?.role));
    const last=msgs.at(-1);
    if(last?.role!=='user')return json({message:'Enter a question.'},400);
    const input={text:last.content,history:msgs.slice(0,-1),audience:b.audience==='teacher'?'teacher':'learner',learning:b.learning};
    const library=guide(input.text,b.audience||'learner',{},msgs.at(-2)?.content);
    if(library && !/^B[1-6]$/.test(library.guideId))return json(library);
    const p=prepare(input);
    if(['catalog','library_info'].includes(p.intent.type)){
      const u=new URL(request.url);u.pathname='/api/chat';u.search='';
      const matched=legacyIntent(p.resolved.topic||p.text);
      let query=p.resolved.text;
      // The historical bundle has an explicit deterministic advanced search path,
      // but does not understand the newer noAI flag. Use that path when a provider
      // could otherwise be called; never alter process-global provider settings.
      const providerPossible=hasAI()||!!process.env.ANTHROPIC_API_KEY||!!process.env.BOTPRESS_CHAT_URL;
      const deterministic=b.noAI===true&&providerPossible&&matched?.search!==null;
      if(deterministic){
        const terms=matched?.search||p.text.replace(/[^\p{L}\p{N}\s-]/gu,' ').split(/\s+/).filter(w=>! /^(?:can|could|you|me|please|the|a|an|do|i|have|there|how|what|is|are|for|about|on|find|search|recommend|suggest|looking|books?|libro|aklat|gusto|ko|ng|tungkol|sa)$/i.test(w)).slice(0,5).join(' ');
        query='search: '+(terms||'library');
      }
      if(matched?.search===null){
        if(/^\s*(?:advanced\s+)?(?:search|hanap|find)\s*[:=]\s*$/i.test(query))query='search help';
        else if(/\S\s+(?:AND|OR|NOT)\s+\S/.test(query)&&!/^\s*(?:advanced\s+)?(?:search|hanap|find)\s*[:=]/i.test(query))query='search: '+query;
      }
      const messages=(deterministic||matched?.search===null)?[{role:'user',content:query}]:[...msgs.slice(0,-1),{role:'user',content:query}];
      const result=await legacy(new Request(u,{method:'POST',headers:request.headers,body:JSON.stringify({...b,messages,...(deterministic||matched?.search===null?{_part:true}:{})})}));
      if(!deterministic||!result.ok)return result;
      const data=await result.json();
      return json({...data,answerStatus:'Institutional index · deterministic search (paid AI disabled)'});
    }
    lease=await admit(request,'ask');
    if(!lease.ok)return busyResponse(lease);
    const result=await answerQuestion(input,{ai:b.noAI===true?undefined:hasAI()?optionalAI:undefined,generalKnowledge:true,autoLocal:true,crawlFn:process.env.SCHOLI_OPEN_CRAWL==='off'?undefined:crawlTopic});
    return json({reply:result.reply,intent:result.intent.type,answerStatus:result.status,references:result.references,consulted:result.consulted||[],practice:result.practice||null,research:result.research||[],learning:result.learning,suggestions:result.suggestions||[],presentation:result.presentation||null,visualNote:result.visualNote||null,general:!!result.general,nexus:result.nexus||null,shape:result.shapeName||result.shape?.shape||null});
  }catch(e){return json({message:[400,413].includes(e.status)?e.message:'Could not prepare an answer. Please try again.'},e.status||400);}finally{lease?.release?.();}
}
