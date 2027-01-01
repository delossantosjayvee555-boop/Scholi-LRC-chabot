import {requireFeature} from '../chat-access.mjs';
import {excerpts,scholarAnswer} from './home-evidence.mjs';
import {doajSearch,ericSearch,words,buildReferenceList,parseJson} from '../references.mjs';
import {school} from '../school-scope.mjs';
import {schoolGuide} from '../guide-cache.mjs';
import {recordChat} from '../allocation.mjs';
import {streamAnswer} from './answer-stream.mjs';
import {publishedGuide as guide} from '../guide-cache.mjs';
import {legacyIntent} from '../pipeline/legacy-intent.mjs';
import {prepare,answerQuestion,checkClaims} from '../pipeline/answer.mjs';
import {hasAI} from '../ai.mjs';
import {aiText} from '../ai-text.mjs';
import {admit,busyResponse,boundedJson,sameOrigin} from '../admission.mjs';
import {crawlTopic} from '../research/open-concept.mjs';
const optionalAI=(system,input,options)=>aiText(system,input,{...options,tutor:true});
export async function ask(request,legacy){
  const headers = new Headers({'cache-control':'no-store'});
  const json=(body,status=200)=>Response.json(body,{status,headers});
  let lease;
  try {
    if(!sameOrigin(request))return json({message:'Cross-origin request denied.'},403);
    const b=await boundedJson(request,64000);
    const msgs=(Array.isArray(b.messages)?b.messages:[]).filter(m=>['assistant','user'].includes(m?.role));
    const last=msgs.at(-1);
    if(last?.role!=='user')return json({message:'Enter a question.'},400);
    const input={text:last.content,history:msgs.slice(0,-1),audience:b.audience==='teacher'?'teacher':'learner',learning:b.learning};
    const library=guide(input.text,b.audience||'learner',{},msgs.at(-2)?.content);
    if(school()&&library){await recordChat("local");return json(schoolGuide(school(),library));}
    if(library && !/^B[1-6]$/.test(library.guideId)){await recordChat('local');return json(library);}
    const p=prepare(input);
    if(['catalog','library_info'].includes(p.intent.type)){
      if(school()){await recordChat('local');return json(schoolGuide(school(),null));}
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
      if(result.ok)await recordChat(deterministic?'local':'unknown');
      if(!deterministic||!result.ok)return result;
      const data=await result.json();
      return json({...data,answerStatus:'Institutional index · deterministic search (paid AI disabled)'});
    }
    const scholar=b.sourceFocus==='scholar';
    if(scholar){
      const denied=await requireFeature(request,'research_toolkit');
      if(denied)return denied;
    }
    lease=await admit(request,'ask');
    if(!lease.ok)return busyResponse(lease);
    // Record only public provider labels and status codes, never upstream response bodies.
    const failures = new Map();
    let attempted=false;
    const tutor = (system,input,options) => {attempted=true;return optionalAI(system,input,{
      ...options, onFailure: (name,status) => failures.set(name,status)
    });};
    const run=async onPreview=>{
      if(scholar){
        const data=await scholarAnswer(p.text,{indexes:[doajSearch,ericSearch],words,buildReferenceList,checkClaims,parseJson,ai:b.noAI===true?undefined:hasAI()?tutor:undefined});
        await recordChat(attempted?'assisted':'local');
        return data;
      }
      const result=await answerQuestion(input,{onPreview,answerFirst:true,ai:b.noAI===true?undefined:hasAI()?tutor:undefined,generalKnowledge:true,tutorMode:true,autoLocal:true,crawlFn:process.env.SCHOLI_OPEN_CRAWL==='off'?undefined:crawlTopic});
      await recordChat(attempted?'assisted':'local');
      if (failures.size && result.deviceTutor) {
        headers.set('X-Scholi-Provider-Status', Array.from(failures, ([name,status]) => name+'='+status).join(', '));
        result.status += ' · AI temporarily unavailable';
      }
      const passages=excerpts(result);
      const scholarly=new Set((result.references||[]).filter(r=>r.kind==='scholarly').map(r=>r.url));
      const literature=passages.filter(card=>scholarly.has(card.url));
      return {evidenceTopic:result.general?result.text:undefined,supplement:result.supplement,literature,passages:passages.filter(card=>!scholarly.has(card.url)),deviceTutor:!!result.deviceTutor,reply:result.reply,intent:result.intent.type,answerStatus:result.status,references:result.references,consulted:result.consulted||[],practice:result.practice||null,research:result.research||[],learning:result.learning,suggestions:result.suggestions||[],presentation:result.presentation||null,visualNote:result.visualNote||null,general:!!result.general,nexus:result.nexus||null,shape:result.shapeName||result.shape?.shape||null};
    };
    if(request.headers.get('accept')==='application/x-ndjson'){
      const active=lease;
      lease=null;
      return streamAnswer(run,headers,()=>active.release?.());
    }
    return json(await run());
  }catch(e){return json({message:[400,413].includes(e.status)?e.message:'Could not prepare an answer. Please try again.'},e.status||400);}finally{lease?.release?.();}
}
