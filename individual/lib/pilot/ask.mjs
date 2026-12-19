import {streamAnswer} from './answer-stream.mjs';
import {guide} from '../../public/library-guide.mjs';
import {publicAnswer} from '../public-books.mjs';
import {prepare,answerQuestion} from '../pipeline/answer.mjs';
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
    if(library && !/^B[1-6]$/.test(library.guideId))return json(library);
    const p=prepare(input);
    if(['catalog','library_info'].includes(p.intent.type)){
      return json(publicAnswer(p.resolved.topic||p.text,p.intent.type));
    }
    lease=await admit(request,'ask');
    if(!lease.ok)return busyResponse(lease);
    // Record only public provider labels and status codes, never upstream response bodies.
    const failures = new Map();
    const tutor = (system,input,options) => optionalAI(system,input,{
      ...options, onFailure: (name,status) => failures.set(name,status)
    });
    const run=async onPreview=>{
      const result=await answerQuestion(input,{onPreview,ai:b.noAI===true?undefined:hasAI()?tutor:undefined,generalKnowledge:true,tutorMode:true,autoLocal:true,crawlFn:process.env.SCHOLI_OPEN_CRAWL==='off'?undefined:crawlTopic});
      if (failures.size && result.deviceTutor) {
        headers.set('X-Scholi-Provider-Status', Array.from(failures, ([name,status]) => name+'='+status).join(', '));
        result.status += ' · AI temporarily unavailable';
      }
      return {deviceTutor:!!result.deviceTutor,reply:result.reply,intent:result.intent.type,answerStatus:result.status,references:result.references,consulted:result.consulted||[],practice:result.practice||null,research:result.research||[],learning:result.learning,suggestions:result.suggestions||[],presentation:result.presentation||null,visualNote:result.visualNote||null,general:!!result.general,nexus:result.nexus||null,shape:result.shapeName||result.shape?.shape||null};
    };
    if(request.headers.get('accept')==='application/x-ndjson'){
      const active=lease;
      lease=null;
      return streamAnswer(run,headers,()=>active.release?.());
    }
    return json(await run());
  }catch(e){return json({message:[400,413].includes(e.status)?e.message:'Could not prepare an answer. Please try again.'},e.status||400);}finally{lease?.release?.();}
}
