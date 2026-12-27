import test from 'node:test';
import assert from 'node:assert/strict';
import {lessonIndex,embedLesson,semanticLesson} from '../lib/knowledge/lessons.mjs';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
const env={SCHOLI_LESSON_URL:'https://example.supabase.co',SCHOLI_LESSON_KEY:'test'};
const index=lessonIndex();
function match(url,{body}) {
  const {embedding}=JSON.parse(body);
  assert.deepEqual(Object.keys(JSON.parse(body)),['embedding']);
  return Response.json(index.map(([lesson_id,v])=>({lesson_id,score:v.reduce((s,x,i)=>s+x*embedding[i],0)}))
    .sort((a,b)=>b.score-a.score).slice(0,2));
}
test('local embeddings match the approved index size and dimensions',()=>{
  assert.equal(index.length,17);
  assert.ok(index.some(([id])=>id==='seasons'));
  assert.ok(index.some(([id])=>id==='weather-climate'));
  for(const [id] of index)assert.match(id,/^[a-z-]+$/);
  for(const [,v] of index) {
    assert.equal(v.length,64);
    assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6);
  }
  assert.equal(embedLesson('...'),null);
});
test('paraphrases match while weak, ambiguous or unavailable results fall through',async()=>{
  assert.equal((await semanticLesson('Explain planets orbiting the sun',env,match)).title,'Our solar system');
  assert.equal((await semanticLesson('Explain the movement of water through evaporation and rainfall',env,match)).title,'The water cycle');
  for(const q of ['water pollution','a recipe for soup','plants making food from sunlight'])
    assert.equal(await semanticLesson(q,env,match),undefined);
  assert.equal(await semanticLesson('planet orbits',env,async()=>Response.error()),undefined);
  assert.equal(await semanticLesson('planet orbits',env,async()=>{throw Error()}),undefined);
});
test('the bot answers a semantic match with a reviewed citation without calling paid AI',async t=>{
  const prior={...process.env};
  Object.assign(process.env,env);
  t.after(()=>{for(const k in env) if(prior[k]===undefined) delete process.env[k]; else process.env[k]=prior[k];});
  const requests=t.mock.method(globalThis,'fetch',match);
  let calls=0;
  const result=await answerQuestion({text:'Explain planets orbiting the sun'},{autoLocal:true,generalKnowledge:true,tutorMode:true,ai:async()=>{calls++;}});
  assert.match(result.status,/Semantic lesson/);
  assert.match(result.references[0].url,/science.nasa.gov/);
  assert.equal(requests.mock.callCount(),1);
  assert.equal(calls,0);
});
