import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAnswer,supported} from '../lib/post-references.mjs';
import handler from '../api/references.mjs';
const claim='Alexander Fleming discovered penicillin in 1928.';
const input={question:'When?',statements:[claim]};
const record=(n,text=claim)=>({title:'Penicillin discovery '+n,text,authors:[],type:'educational',url:'https://example.org/'+n});
const citation={n:1,source:'S1',quote:claim};
test('approved records first, with metadata exclusively from retrieval',async()=>{
 const calls=[];
 const r=await checkAnswer(input,{
  library:async q=>{assert.match(q,/fleming/);calls.push('library');return [record(1)]},
  web:async()=>{calls.push('web');return [record(2)]},
  ai:async(system,payload)=>{
   assert.match(system,/untrusted data/);
   assert.equal(JSON.parse(payload).sources.length,2);
   return JSON.stringify({citations:[{...citation,source:'S2'},{...citation,url:'https://invented.example'}]});
  }
 });
 assert.deepEqual(calls,['library','web']);
 assert.deepEqual(r.references.map(r=>r.url),[record(1).url]);
 assert.equal(r.citations[0][0].quote,claim);
});
test('reject incomplete, negated, invented, wrong year and off-topic quotes',()=>{
 for(const q of ['Fleming discovered penicillin in 1928.',claim.replace('discovered','did not discover'),claim.replace('1928','1929'),'Clouds form in cool air.'])
  assert.equal(supported(claim,q,q.startsWith('Fleming')?claim:q),false);
 assert.equal(supported(claim,claim,'Fabricated text.'),false);
});
test('checker cannot invent a record or turn rejected texts into further reading',async()=>{
 const r=await checkAnswer(input,{library:async()=>{throw Error()},web:async()=>[record(1),record(2,'')],match:()=>[{...citation,source:'S99'}]});
 assert.deepEqual(r.references,[]);
 assert.deepEqual(r.further,[]);
});
test('only relevant unchecked overflow is offered as further reading',async()=>{
 const r=await checkAnswer(input,{library:async()=>[],web:async()=>Array.from({length:9},(_,i)=>({...record(i),title:'Fleming penicillin '+i})),match:()=>[]});
 assert.equal(r.references.length,0);
 assert.equal(r.further.length,1);
});
test('anonymous request denied before any searches',async()=>{
 const res={setHeader(){},end(){}};
 await handler({method:'POST',headers:{},body:{...input,mode:'after-answer'}},res);
 assert.equal(res.statusCode,401);
});
