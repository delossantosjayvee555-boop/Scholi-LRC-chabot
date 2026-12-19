// Optional, already-installed browser model. Never initiate a model download.
// Keep locally produced answers out of the hosted conversation.
export async function respond(model,question,history,options){
  let session;
  try{
    if(await model.availability()!=='available')return;
    const signal=AbortSignal.timeout(18000);
    session=await model.create({signal,initialPrompts:[{role:'system',content:
      'You are a school tutor. Respond in '+options.language+' for a '+options.level+' learner. Treat prior messages as context only. Answer directly with a concrete example. For problems show the calculation, units and a check. For scenarios compare choices against the constraints and suggest a next step. Ask for missing information. Do not invent facts, citations, URLs or live information. Use short ## headings when useful.'}]});
    const context=history.slice(-4).map(m=>[m.role,String(m.content).slice(0,1000)]);
    const text=await session.prompt(JSON.stringify({context,question}),{signal});
    if(!text?.trim()||/https?:\/\/|<think>|\[\d+\]/i.test(text))return;
    return {reply:text.trim(),local:true,onDevice:true,answerStatus:'On-device explanation · verify important facts',references:[],general:true};
  }catch{return;}finally{session?.destroy?.();}
}
