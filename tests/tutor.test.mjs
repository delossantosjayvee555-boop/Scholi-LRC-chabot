import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {aiText} from '../lib/ai-text.mjs';
const run=(text,opts={},history=[])=>answerQuestion({text,history},{generalKnowledge:true,tutorMode:true,autoLocal:true,retrieveFn:async()=>({sources:[],failed:[]}),...opts});
test('ordinary exchanges and checked solutions need no external service',async()=>{
 let calls=0;
 for(const [q,match] of [
  ['Hello! How are you?',/How’s your day/],['Thanks so much!',/welcome/],['Why is the sky blue?',/Rayleigh/],
  ['A bus travels 120 km in 2 hours. What is its average speed?',/60 km\/hour/],
  ['A dress costs 800 pesos with a 15% discount. What do I pay?',/680/],
  ['Solve 3x + 5 = 20',/x = \*\*5/],['Give me an example of irony',/fire station/],
  ['Why did the Philippine Revolution start?',/Katipunan/]
 ])assert.match((await run(q,{ai:async()=>calls++,retrieveFn:async()=>calls++})).reply,match);
 assert.equal(calls,0);
});
test('case analysis uses conversational history and never searches the scenario on provider outage',async()=>{
 const question='My group has two days to finish a project and one member is absent. What should we do?';
 let searches=0;
 const opts={retrieveFn:async()=>searches++,ai:async()=>{throw Error('offline')}};
 const first=await run(question,opts);
 assert.match(first.reply,/two days/);
 let prompt='',input='';
 const next=await run('What if we only have one hour?',{...opts,ai:async(s,i)=>{prompt=s;input=i;return 'Prioritize the required section and leave ten minutes to review it.'}},[{role:'user',content:question},{role:'assistant',content:first.reply}]);
 assert.match(input,/two days/);assert.match(input,/one hour/);assert.match(prompt,/tradeoffs/);
 assert.match(next.reply,/ten minutes/);assert.equal(searches,0);
});
test('ordinary knowledge gets direct tutoring with no invented references',async()=>{
 const r=await run('How do bridges distribute weight?',{ai:async()=> 'Bridge supports transfer the load to the ground.\n\n## Example\nAn arch redirects the load toward its ends.'});
 assert.ok(r.general);assert.deepEqual(r.references,[]);assert.match(r.reply,/arch/);
});
test('a failed model does not block the next model on this or subsequent turns',async t=>{
 process.env.NVIDIA_API_KEY='test';
 for(const name of ['NVIDIA_BASE_URL','NVIDIA_MODEL','NVIDIA_TEXT_FALLBACK_MODEL','SCHOLI_AI_FALLBACK','GROQ_API_KEY','GROQ_API_KEYS'])delete process.env[name];
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  const {model}=JSON.parse(o.body);seen.push(model);
  if(seen.length===1)return new Response('gone',{status:410});
  return Response.json({choices:[{message:{content:'ready'}}]});
 });
 for(let i=0;i<2;i++)assert.equal(await aiText('test','test',{tutor:true}),'ready');
 assert.equal(seen.length,3);assert.notEqual(seen[0],seen[1]);assert.equal(seen[1],seen[2]);
});
