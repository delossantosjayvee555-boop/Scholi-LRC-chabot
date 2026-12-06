import {prepare,answerQuestion} from '../pipeline/answer.mjs';
import {hasAI} from '../ai.mjs';
import {aiText} from '../ai-text.mjs';
import {limiter,clientIp} from '../images/http.mjs';
const limits=limiter('ask',12);
export async function ask(request,legacy){
  const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
  try {
    const raw=await request.text();
    if(raw.length>20000)return json({message:'Question too long.'},413);
    const b=JSON.parse(raw);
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
    if(limits({headers:Object.fromEntries(request.headers)}))return json({message:'Please wait before asking again.'},429);
    const result=await answerQuestion(input,{ai:hasAI()?aiText:undefined,generalKnowledge:true});
    return json({reply:result.reply,intent:result.intent.type,answerStatus:result.status,references:result.references,consulted:result.consulted||[],practice:result.practice||null,research:result.research||[],learning:result.learning,suggestions:result.suggestions||[],presentation:result.presentation||null,visualNote:result.visualNote||null,general:!!result.general});
  }catch(e){return json({message:e.status===400?e.message:'Could not prepare an answer. Please try again.'},e.status||400);}
}
