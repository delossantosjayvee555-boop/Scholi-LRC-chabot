/* Restores original visual learning aids for local answers; never calls a provider. */
(function(root){
 'use strict';
 const visualRequest=/\b(?:diagram|concept map|mind map|flowchart|table|chart|graph|plot)\b/i;
 function supplied(question){const p=root.ScholiPresentation?.suppliedChart(question);return p?{reply:p.summary+' These values come from the data you supplied and are not independently sourced.',references:[],answerStatus:'User-provided data · local chart',presentation:p,local:true}:null;}
 function enrich(question,result){
  if(!result||!result.local)return result;
  if(result.savedMetadata?.length){
   if(result.presentation||!visualRequest.test(question)||!result.conceptRelationships?.length)return result;
   const edges=result.conceptRelationships.slice(0,5);
   return {...result,presentation:{kind:'diagram',layout:'concept',title:'Related concepts',topic:'Controlled vocabulary',nodes:edges.map(r=>({label:r.to,detail:r.from+' → '+r.to+' · '+r.type})),notice:'Vocabulary relationships only; not empirical findings or evidence.'}};
  }
  if(!result.lessonId||!result.references?.length)return result;
  const parts=String(result.reply).split(/(?<=[.!?])\s+|\n+/).map(x=>x.trim()).filter(Boolean).slice(0,6);
  const rows=parts.map((detail,i)=>({label:i===0?'Overview':'Key point '+i,detail}));
  let reply=result.reply;
  if(/\btable\b/i.test(question)&&rows.length&&!reply.includes('| ---'))reply+='\n\n## Summary table\n| Topic | Explanation |\n| --- | --- |\n'+rows.map(r=>'| '+r.label+' | '+r.detail.replace(/\|/g,' / ')+' |').join('\n');
  const p={...result,reply,suggestions:root.ScholiPresentation?.enrichAnswer({...result,text:question,topicLabel:result.lessonTitle}).suggestions||[]};
  const diagram=root.SCHOLI_OFFLINE_DIAGRAMS?.[result.lessonId];
  if(diagram)p.classroomDiagram=diagram;
  if(rows.length>=2&&/\b(?:concept map|mind map|flowchart|diagram)\b/i.test(question))p.presentation={kind:'diagram',layout:'concept',title:'Concept map',topic:result.lessonTitle,nodes:rows,notice:'Conceptual overview of reviewed teaching notes; not a scale model.'};
  if(/\b(?:chart|graph|plot)\b/i.test(question))p.visualNote='A quantitative chart requires comparable values. Supply your own data (for example: Chart: A: 10, B: 20) or search live for cited values.';
  return p;
 }
 root.ScholiHomePresentation={supplied,enrich};
})(typeof window==='undefined'?globalThis:window);
