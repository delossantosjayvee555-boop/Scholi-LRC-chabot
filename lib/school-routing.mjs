// Server policy in USD per million tokens. Ceilings are not guaranteed prices.
export const schoolProfile=()=>process.env.SCHOLI_ROUTING_PROFILE==='school' ||
 (!process.env.SCHOLI_ROUTING_PROFILE && process.env.VERCEL_ENV==='preview' &&
  process.env.VERCEL_GIT_COMMIT_REF==='development/chat-preview-8b2aca39');

export function workload(question){
 const q=String(question).slice(0,4000);
 if(/\b(literature review|systematic review|meta.analysis|research gap|methodology|pananaliksik|synthesis of studies)\b/i.test(q))return 'research';
 if(/\b(prove|derive|solve|equation|calculus|compare and contrast|patunayan|lutasin|ihambing)\b/i.test(q))return 'reasoning';
 return 'routine';
}

export function schoolRoute(task,size){
 const complex=['research','reasoning'].includes(task);
 const tier=complex?task:size>8000?'document':'routine';
 return complex
  ?{tier,model:'deepseek-v4-pro',max_price:{input:0.60,output:1.20,cache:0.60}}
  :{tier,model:'deepseek-v4.1-flash',max_price:{input:0.03,output:0.10,cache:0.03}};
}
