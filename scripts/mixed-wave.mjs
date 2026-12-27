/** Offline only. Run a single stage with synthetic sessions and no network. */
import {readFile} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {browse} from '../api/browse.mjs';
import '../public/scholi-teacher-core.js';

const users=Number(process.argv[2]);
if(![50,100,200,300,500].includes(users))throw Error('Choose one documented stage');
process.env={SCHOLI_INSTANCE_CONCURRENCY:process.env.SCHOLI_INSTANCE_CONCURRENCY||'64',SCHOLI_QUEUE_MS:'3500',
  UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture',
  SCHOLI_ROUTING_PROFILE:'multi',SCHOLI_AI_ORDER:'opencheap',OPENCHEAP_API_KEY:'fixture',SCHOLI_OPEN_CRAWL:'off'};
let completions=0;
globalThis.fetch=async(url,options)=>{
  if(String(url)==='https://redis.invalid/multi-exec'){
    const commands=JSON.parse(options.body);
    return Response.json(commands.map(([cmd,key])=>({result:cmd==='GET'?key.slice(-16)+'@example.org':1})));
  }
  if(String(url)==='https://api.opencheap.si/v1/chat/completions'){
    completions++;
    await pause(1800);
    return Response.json({choices:[{message:{content:'Synthetic answer about photosynthesis and sunlight.'}}]});
  }
  return new Response('',{status:503});
};
const {POST}=await import('../api/gateway.mjs');
async function submit(id,path,body){
 const r=await POST(new Request('https://school.test/api/'+path,{method:'POST',
   headers:{cookie:'__Host-scholi-chat='+id.toString(16).padStart(64,'0'),'content-type':'application/json','x-forwarded-for':'203.0.113.7'},
   body:JSON.stringify(body)}));
 if(!r.ok)throw Error(String(r.status));
 const data=await r.json();
 return !!data.reply?.trim();
}
const question='Explain photosynthesis for a grade 5 student';
const asset=path=>readFile(new URL('../public/'+path,import.meta.url));
const tasks={
 chat:id=>submit(id,'ask',{messages:[{role:'user',content:question}]}),
 library:()=>browse(new URLSearchParams('by=call&key=5')).total>0,
 study:id=>submit(id,'study',{question,passages:'[p. 1] Photosynthesis uses sunlight to make sugars.'}),
 arcade:async()=> (await asset('arcade.html')).includes('arcade-fx.js'),
 anatomy:async()=> (await asset('anatomy/breathing.bin')).length>1000,
 teacher:()=>globalThis.ScholiTeacher.buildTos([{competency:'Reading',days:3}],
   [20,20,30,10,10,10].map((percent,i)=>({name:'L'+i,percent})),50).rows[0].items===50
};
const results={};
await Promise.all(Array.from({length:users},async(_,id)=>{
 const slot=id%20;
 const name=slot<6?'chat':slot<10?'library':slot<13?'study':slot<16?'arcade':slot<18?'anatomy':'teacher';
 const row=results[name]??={ms:[],failures:{}};
 await pause((id*137)%1800);
 const start=performance.now();
 try {if(!await tasks[name](id))throw Error('invalid response')}
 catch(e){
  const reason=/^\d{3}$/.test(e.message)?e.message:'invalid';
  row.failures[reason]=(row.failures[reason]||0)+1;
  process.exitCode=1;
 }
 row.ms.push(Math.round(performance.now()-start));
}));
for(const [name,{ms,failures}] of Object.entries(results)){
 ms.sort((a,b)=>a-b);
 console.log(name,ms.length,'p95 ms',ms[Math.ceil(.95*ms.length)-1],'failures',JSON.stringify(failures));
}
console.log('Synthetic completions',completions,'RSS MB',Math.round(process.memoryUsage().rss/1e6));
if(!completions)process.exitCode=1;
