import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,prepare,checkClaims} from '../lib/pipeline/answer.mjs';
import {composeForShape} from '../lib/pipeline/shape-composer.mjs';
import {composeLocal} from '../lib/pipeline/local-composer.mjs';
import {generalAnswer} from '../lib/pipeline/general.mjs';
import {ask} from '../lib/pilot/ask.mjs';
import {streamAnswer} from '../lib/pilot/answer-stream.mjs';

const user=content=>({role:'user',content});
const source=(id,text)=>({id,text,type:'educational',title:'Transit',url:'https://example.org/'+id,provider:'Museum'});
const noNetwork={tutorMode:true,generalKnowledge:true,ai:assert.fail,retrieveFn:assert.fail};

test('follow-ups carry the last explicit level and language until a new subject',()=>{
 const history=['Explain inertia for grade 3','Sa Taglish','Why?'].map(user);
 const current=prepare({text:'Show it in a table',history});
 assert.match(current.resolved.topic,/inertia/);
 assert.deepEqual(current.learning,{language:'taglish',level:'primary'});
 assert.equal(prepare({text:'In English',history}).learning.language,'english');
 assert.equal(prepare({text:'Paki-explain ito',history}).learning.language,'taglish');
 assert.equal(prepare({text:'Bakit ito?',history}).learning.language,'filipino');
 const next=prepare({text:'Explain black holes for a postgraduate audience',history});
 assert.equal(next.resolved.resolved,false);
 assert.equal(next.learning.level,'doctoral');
 assert.equal(next.learning.language,'english');
 assert.equal(prepare({text:'Explain gravity for fifth graders'}).learning.level,'intermediate');
});

test('local transport reasoning rounds up and checks spare seats in two languages',async()=>{
 const r=await answerQuestion({text:'35 students, each bus holds 12. How many buses do we need?'},noNetwork);
 assert.match(r.reply,/3 buses/);
 assert.match(r.reply,/1 spare seat\./);
 assert.deepEqual(r.suggestions,[]);
 const f=await answerQuestion({text:'May 36 estudyante, 12 bawat bus. Ilang bus ang kailangan?'},noNetwork);
 assert.match(f.reply,/Kailangan ng \*\*3 bus/);
 assert.match(f.reply,/0 bakanteng/);
});

test('closed calculations and data charts avoid generic prompts and provider calls',async()=>{
 assert.deepEqual((await answerQuestion({text:'What is 12% of 50?'},noNetwork)).suggestions,[]);
 const r=await answerQuestion({text:'Chart: A: 15%, B: 25%, C: 25%'},noNetwork);
 assert.match(r.reply,/B, C/);
 assert.match(r.reply,/10 percentage points/);
 assert.deepEqual(r.suggestions,[]);
});

test('timeline computes a cited span only from the displayed years',()=>{
 const sources=[source('S1','Transit opened to the general public in 1910. Transit expanded to the north in 1943.'),source('S2','Transit served the entire city by 1960.')];
 const r=composeForShape({shape:'timeline',subject:'Transit'},{},sources,{topics:['Transit']});
 assert.match(r.reply,/50 calendar years apart/);
 assert.equal(r.references.length,2);
 assert.ok(r.references.every(ref=>r.reply.split('\n')[0].includes(ref.intext)));
});

test('local composition connects independent passages without inferring consensus',()=>{
 const sources=[source('S1','Transit is a service connecting urban neighborhoods through rapid trains.'),source('S2','Transit is a public system serving urban neighborhoods with regular buses.')];
 const r=composeLocal({text:'What is transit?',learning:{}},sources,{topics:['Transit']});
 assert.match(r.reply,/Both passages mention \*\*urban neighborhoods/);
 assert.equal(r.references.length,2);
});

test('citation checks reject direction, unit, polarity and retraction conflicts',()=>{
 const quote='Transit use increased by 25 percent during the summer months.';
 const claim=text=>({source:'S1',text,quote});
 const results=checkClaims([quote,quote.replace('increased','decreased'),quote.replace('percent','million'),quote.replace('use','use never')].map(claim),[source('S1',quote)]);
 assert.deepEqual(results.map(r=>r.source),['S1',null,null,null]);
 assert.equal(checkClaims([claim(quote)],[{...source('S1',quote),retracted:true}])[0].source,null);
});

test('general answer preview omits hidden reasoning and links and includes resolved topic',async()=>{
 const p=prepare({text:'Why?',history:[user('Explain inertia')]});
 const previews=[];
 const reply=await generalAnswer(async(system,input,{onText})=>{
   assert.match(input,/Current topic: Explain inertia/);
   onText('<think>'+ 'private '.repeat(12));
   const answer='The cart keeps moving because its velocity changes only under a net force. https://example.org/ More details here. ';
   onText(answer);
   return answer;
 },p,p.resolved.topic,{onPreview:t=>previews.push(t)});
 assert.equal(previews.length,1);
 assert.doesNotMatch(previews.join('')+reply,/private|https/);
});

test('stream emits previews before completion and releases admission after final output',async()=>{
 let done,released=false;
 const response=streamAnswer(async preview=>{
   preview('First sentence.');
   return new Promise(resolve=>{done=resolve;});
 },new Headers(),()=>{released=true;});
 const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
 assert.equal(JSON.parse((await reader.read()).value).preview,'First sentence.');
 assert.equal(released,false);
 done({reply:'Complete answer.'});
 assert.equal(JSON.parse((await reader.read()).value).answer.reply,'Complete answer.');
 assert.equal(released,true);
});

test('no-AI homepage supports streaming negotiation and legacy JSON',async()=>{
 for(const accept of ['application/x-ndjson','application/json']){
   const response=await ask(new Request('https://scholi.example/api/ask',{method:'POST',headers:{accept},body:JSON.stringify({messages:[user('What is 2 + 3?')],noAI:true})}),assert.fail);
   assert.ok(response.headers.get('content-type').startsWith(accept));
   const data=await response.json();
   assert.match((data.answer||data).reply,/\*\*5\*\*/);
 }
});

test('truncated NVIDIA stream clears the draft and fails over to configured backup',async t=>{
 const prior={...process.env};
 t.after(()=>{process.env=prior;});
 process.env={...prior,SCHOLI_AI_ORDER:'nvidia,opencheap',NVIDIA_TEXT_FALLBACK_MODEL:'off',NVIDIA_API_KEY:'fixture',OPENCHEAP_API_KEY:'fixture'};
 const calls=[],previews=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls.push(new URL(url).hostname);
   if(calls.length===1){
     assert.equal(JSON.parse(options.body).stream,true);
     return new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n',{headers:{'content-type':'text/event-stream'}});
   }
   return Response.json({choices:[{message:{content:'Backup answer'}}]});
 });
 const {aiText}=await import('../lib/ai-text.mjs?stream-test');
 assert.equal(await aiText('system','input',{tutor:true,onText:t=>previews.push(t)}),'Backup answer');
 assert.deepEqual(previews,['partial','']);
 assert.match(calls[0],/nvidia/);
 assert.match(calls[1],/opencheap/);
});

test('reviewed follow-ups use localized explanations and cited tables without AI',async()=>{
 const history=[user('What is photosynthesis?')];
 const a=await answerQuestion({text:'Sa Taglish',history},noNetwork);
 assert.match(a.reply,/ginagamit ng plants ang light energy/);
 const b=await answerQuestion({text:'Gawing talahanayan',history},noNetwork);
 assert.match(b.reply,/Paksa \| Paliwanag/);
 assert.match(b.reply,/halaman/);
 assert.ok(b.reply.includes(b.references[0].intext));
 assert.deepEqual(b.suggestions,[]);
});

test('homepage streams a general response from fragmented UTF-8 provider events',async t=>{
 const prior=process.env;
 t.after(()=>{process.env=prior;});
 process.env={...prior,SCHOLI_AI_ORDER:'nvidia',NVIDIA_TEXT_FALLBACK_MODEL:'off',NVIDIA_API_KEY:'fixture'};
 const text='Start by deciding how much time you have to spend on each task. Plan a short break after each session. 🌱';
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.match(String(url),/nvidia/);
   assert.equal(JSON.parse(options.body).stream,true);
   const bytes=new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\r\n\r\ndata: [DONE]\r\n\r\n');
   return new Response(new ReadableStream({start(c){
     for(const byte of bytes)c.enqueue(Uint8Array.of(byte));
     c.close();
   }}),{headers:{'content-type':'text/event-stream'}});
 });
 const res=await ask(new Request('https://scholi.example/api/ask',{method:'POST',headers:{accept:'application/x-ndjson'},body:JSON.stringify({messages:[user('How can I organize my homework tonight?')]})}),assert.fail);
 const events=(await res.text()).trim().split('\n').map(line=>JSON.parse(line));
 assert.match(events[0].preview,/Start by deciding/);
 assert.ok(events.at(-1).answer.reply.includes(text));
});
