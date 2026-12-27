import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {study} from '../lib/study.mjs';
import {buildPrompt} from '../lib/study-chat.mjs';

const STOP=new Set('the and for that with this from are was what how why does'.split(' '));
const ctx={words:t=>(t.toLowerCase().match(/[a-zñ]{3,}/g)||[]).filter(w=>!STOP.has(w)),stem:w=>w.replace(/(ing|ed|es|s)$/,''),$:()=>({}),docs:[{name:'a.pdf'}]};
vm.createContext(ctx);vm.runInContext(readFileSync(new URL('../public/study-chat.js',import.meta.url),'utf8'),ctx);
const run=code=>JSON.parse(vm.runInContext('JSON.stringify('+code+')',ctx));

test('recognises question requests and ordinary questions',()=>{
 assert.deepEqual(run(`scIntent('provide and give me 20 questions from the pdf')`),{task:'questions',type:'mixed',count:20,ai:false,offline:false});
 assert.equal(run(`scIntent('make a 15-item multiple choice quiz')`).type,'mc');
 assert.equal(run(`scIntent('gumawa ng 5 tanong')`).count,5);
 assert.equal(run(`scIntent('What are the research questions?')`).task,'answer');
 assert.equal(run(`scIntent('explain question number 3')`).task,'answer');
});
test('selects relevant passages, honours page requests and stays in budget',()=>{
 vm.runInContext(readFileSync(new URL('../public/study-engine.js',import.meta.url),'utf8'),ctx);
 ctx.docs=[{name:'a.pdf',parts:[]}];
 ctx.all=Array.from({length:60},(_,i)=>({s:(i===42?'Photosynthesis needs sunlight. ':'Filler text about libraries. ').padEnd(600,'x '),at:'p. '+(i+1),d:{name:'a.pdf'}}));
 assert.ok(run(`scSelect(all,'what does photosynthesis need')`).some(c=>c.at==='p. 43'));
 assert.deepEqual(run(`scSelect(all,'summarize pages 2 to 3').map(c=>c.at)`),['p. 2','p. 3']);
 ctx.docs=[{name:'a.pdf',parts:ctx.all.map(c=>({at:c.at,text:c.s.replace(/ x/g,'')}))}];
 assert.ok(run(`scSelect(all,'summarize the document').reduce((a,c)=>a+c.s.length,0)`)<=12000);
});
test('parses question blocks and turns passage ids into pages',()=>{
 const items=run(`scParse('1. Q: What is light?\\nA) Energy\\nB) Rock\\nANSWER: A) Energy\\nSOURCE: S1\\n---\\n**Q:** Why?\\nANSWER: Because\\nSOURCE: S2')`);
 assert.equal(items.length,2);assert.equal(items[0].options.length,2);assert.equal(items[0].answer,'A) Energy');
 assert.equal(run(`scCite('Plants grow [S2].',[{at:'p. 1'},{at:'p. 7'}])`),'Plants grow (p. 7).');
});
test('server prompt is bounded and validates input',async()=>{
 assert.equal(buildPrompt({question:'hi',passages:[]}),null);
 const p=buildPrompt({task:'questions',count:99,question:'q',passages:[{id:1,file:'a',at:'p. 1',text:'x'.repeat(9000)}]});
 assert.match(p.system,/exactly 10 questions/);assert.ok(p.input.length<2000);
 const handler=request=>study(request,{ai:async()=>'ok',gate:async()=>({ok:true,release(){}})});
 const req=b=>new Request('https://x.test/api/study',{method:'POST',body:JSON.stringify(b)});
 assert.equal((await handler(req({question:'',passages:[]}))).status,400);
 assert.deepEqual(await (await handler(req({task:'questions',question:'q',passages:[{text:'t'}]}))).json(),{reply:'ok'});
});

const SE=()=>ctx.SE;
const book=Array.from({length:120},(_,i)=>({at:'p. '+(i+1),text:`SCIENCE MODULE\nThe organ${i} zeta is a structure that controls function${i} in creature${i}. Creature${i} survives the winter because it stores energy${i} in layer${i}.\nIn ${1800+i}, Doctor Maria Santos${i} described habitat${i} near region${i}.\n${i+1}`}));
test('engine: 300 questions, no duplicates, first page to last, headers removed',()=>{
 const list=SE().sentences([{name:'b.pdf',parts:book}]);
 assert.ok(!list.some(x=>x.s.includes('SCIENCE MODULE')));
 const out=SE().questions(list,{count:300});
 assert.equal(out.length,300);assert.equal(new Set(out.map(x=>x.q)).size,300);
 assert.equal(out[0].at,'p. 1');assert.equal(out.at(-1).at,'p. 120');
 assert.equal(new Set(out.map(x=>x.at)).size,120);
});
test('engine: never pads a short text with repeats',()=>{
 const list=SE().sentences([{name:'c.txt',parts:[{at:'¶ 1',text:'Water is a compound made of hydrogen and oxygen atoms. Water is a compound made of hydrogen and oxygen atoms.'}]}]);
 assert.equal(SE().questions(list,{count:300}).length,1);
});
test('engine: Filipino requests are recognised and bridged to English text',()=>{
 assert.equal(SE().language('Bakit kailangan ng halaman ang araw?'),'Filipino');
 const list=SE().sentences([{name:'d.pdf',parts:[{at:'p. 9',text:'Rivers carry soil down to the lowland farms. Plants need sunlight because they make their own food with it.'}]}]);
 assert.match(SE().answer(list,'Bakit kailangan ng halaman ang araw?')[0].s,/sunlight/);
 assert.deepEqual(run(`scIntent('Bigyan mo ako ng 300 na tanong')`).count,300);
});

test('real Study route preserves origin, admission and privacy checks',async()=>{
 const payload={task:'questions',count:3,question:'Make 3 questions',passages:[{id:1,file:'student-name.pdf',at:'p. 5',text:'Contact reader@example.com or 1234567 about biology.'}]};
 const req=origin=>new Request('https://studio.test/api/study',{method:'POST',headers:{origin},body:JSON.stringify(payload)});
 let released=0;
 const opts={gate:async()=>({ok:true,release(){released++}}),ai:async(system,input)=>{
  assert.match(system,/exactly 3 questions/);
  assert.doesNotMatch(input,/student-name|reader@example|1234567/);
  assert.match(input,/biology/);
  return 'ok';
 }};
 assert.equal((await study(req('https://other.test'),opts)).status,403);
 assert.equal((await study(req('https://studio.test'),opts)).status,200);
 assert.equal(released,1);
 const failed=await study(req('https://studio.test'),{...opts,ai:async()=>{throw Error('secret upstream data')}});
 assert.equal(failed.status,503);
 assert.doesNotMatch(await failed.text(),/secret upstream/);
 assert.equal(released,2);
});

test('question counts are distinct from page ranges and support item and MCQ notation',()=>{
 for(const [q,count] of [['Make a 15-item multiple choice quiz',15],['Create 5 MCQs',5],['Make a quiz from pages 20-22',10],['Make a 12 question quiz on page 8',12],['Create 12 true or false questions',12],['Create 600 questions',500]]){
  assert.equal(run('scIntent('+JSON.stringify(q)+')').count,count,q);
 }
});
