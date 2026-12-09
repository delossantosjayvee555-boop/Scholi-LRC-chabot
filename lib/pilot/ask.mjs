import {prepare,answerQuestion} from '../pipeline/answer.mjs';
import {hasAI} from '../ai.mjs';
import {aiText} from '../ai-text.mjs';
import {admit,busyResponse,boundedJson,sameOrigin} from '../admission.mjs';
// A warm instance avoids repeatedly contacting a rejected provider, then retries automatically.
let retryAIAt=0;
async function optionalAI(system,input,options){
  if(Date.now()<retryAIAt)throw Object.assign(new Error('AI temporarily unavailable'),{status:402});
  try{return await aiText(system,input,options);}catch(e){
    if(e.status===402)retryAIAt=Date.now()+60000;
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
    const p=prepare(input);
    if(['catalog','library_info'].includes(p.intent.type)){
      const u=new URL(request.url);u.pathname='/api/chat';u.search='';
      const messages=[...msgs.slice(0,-1),{role:'user',content:p.resolved.text}];
      return legacy(new Request(u,{method:'POST',headers:request.headers,body:JSON.stringify({...b,messages})}));
    }
    lease=await admit(request,'ask');
    if(!lease.ok)return busyResponse(lease);
    const result=await answerQuestion(input,{ai:b.noAI===true?undefined:hasAI()?optionalAI:undefined,generalKnowledge:true,autoLocal:true});
    return json({reply:result.reply,intent:result.intent.type,answerStatus:result.status,references:result.references,consulted:result.consulted||[],practice:result.practice||null,research:result.research||[],learning:result.learning,suggestions:result.suggestions||[],presentation:result.presentation||null,visualNote:result.visualNote||null,general:!!result.general});
  }catch(e){return json({message:[400,413].includes(e.status)?e.message:'Could not prepare an answer. Please try again.'},e.status||400);}finally{lease?.release?.();}
}
