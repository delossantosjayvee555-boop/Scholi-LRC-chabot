import {sameOrigin,boundedJson,admit,busyResponse} from '../admission.mjs';
import {forGrade} from '../../public/robotics/program.mjs';
import {LEARN} from '../../public/robotics/coach.mjs';

export async function tutor(request,generate) {
  if(request.method!=='POST'||!sameOrigin(request)) return new Response(null,{status:403});
  const gate=await admit(request,'robotics-tutor');
  if(!gate.ok) return busyResponse(gate);
  try { return await makeHint(request,generate); }
  finally { gate.release(); }
}

async function makeHint(request,generate) {
  let body;
  try {body=await boundedJson(request,256);} catch {return new Response(null,{status:400});}
  const grade=body?.grade;
  const mission=Number.isInteger(grade)&&grade>=1&&grade<=6&&forGrade(grade).find(m=>m.id===body.id);
  const lesson=mission && LEARN[mission.id];
  if(!lesson) return new Response(null,{status:400});
  try {
    const input='Grade '+grade+'. '+lesson.goal+' '+lesson.hints.join(' ');
    const hint=await generate('Give one short friendly robotics hint for a grade school child. Ask a guiding question. No names, links, or full solutions.',input,{tutor:true,timeout:6500,maxTokens:90});
    if(typeof hint==='string' && hint.trim() && !/https?:|www\./i.test(hint))
      return Response.json({hint:hint.slice(0,350),ai:true});
  } catch {}
  return Response.json({hint:lesson.hints[0],ai:false});
}
