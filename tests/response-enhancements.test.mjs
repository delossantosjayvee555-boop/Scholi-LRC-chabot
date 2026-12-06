import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,searchPlan} from '../lib/pipeline/answer.mjs';
import {suppliedChart,evidenceChart,enrichAnswer} from '../lib/pipeline/presentation.mjs';
import '../public/scholi-response.js';
import '../public/scholi-learning.js';

test('user data charts are immediate, never call an AI or search, retain exact values',async()=>{
 const r=await answerQuestion({text:'Make a line chart: Monday: 3, Tuesday: -2, Wednesday: 4'},{ai:()=>{throw Error('AI must not be called');},retrieveFn:()=>{throw Error('Search must not be called');}});
 assert.equal(r.presentation.chartType,'line');
 assert.deepEqual(r.presentation.rows.map(x=>x.value),[3,-2,4]);
 assert.equal(r.references.length,0);
 assert.equal(suppliedChart('chart: A: 2 kg, B: 4 cm'),null);
 assert.equal(suppliedChart('chart: A: 2, A: 4'),null);
});
test('chart validates actual numeric evidence and sources, rejecting invented labels and numbers',()=>{
 const refs=[{id:'S1',intext:'(Author, 2024)'}];
 const claims=[{source:'S1',quote:'Apples weighed 5 kg.',text:'Apples weighed 5 kg.'},{source:'S1',quote:'Oranges weighed 7 kg.',text:'Oranges weighed 7 kg.'}];
 const spec={title:'Fruit weight',unit:'kg',rows:[{label:'Apples',value:5,source:'S1'},{label:'Oranges',value:7,source:'S1'}]};
 assert.ok(evidenceChart(spec,claims,refs,'bar chart'));
 assert.equal(evidenceChart({...spec,rows:[spec.rows[0],{...spec.rows[1],value:8}]},claims,refs,'bar chart'),null);
 assert.equal(evidenceChart({...spec,unit:'cm'},claims,refs,'bar chart'),null);
});
test('detailed answers, requested table/diagram and suggested questions preserve cited facts',async()=>{
 const text='The greenhouse effect occurs when atmospheric gases absorb infrared radiation. Atmospheric gases emit infrared radiation in all directions.';
 const r=await answerQuestion({text:'Explain the greenhouse effect with a table and diagram'},{useClassroom:false,retrieveFn:async()=>({sources:[{id:'S1',title:'Greenhouse effect',type:'wikipedia',url:'https://en.wikipedia.org/wiki/Greenhouse_effect',text}]}),ai:async()=>JSON.stringify({claims:[{text:'Atmospheric gases absorb infrared radiation.',source:'S1',quote:'The greenhouse effect occurs when atmospheric gases absorb infrared radiation.'},{text:'Atmospheric gases emit infrared radiation in all directions.',source:'S1',quote:'Atmospheric gases emit infrared radiation in all directions.',section:'mechanism'}],suggestions:['How does infrared radiation interact with atmospheric gases?','Why does the greenhouse effect matter?']})});
 assert.match(r.reply,/\| --- \|/);
 assert.equal(r.presentation.kind,'diagram');assert.equal(r.presentation.nodes.length,2);
 assert.equal(r.suggestions.length,2);assert.match(r.suggestions[0],/infrared radiation/);
 assert.equal(r.references.length,1);
});
test('no invented chart when comparable evidence is missing',()=>{
 const r=enrichAnswer({text:'Show me a chart of photosynthesis',reply:'Plants produce sugar.',references:[],intent:{type:'visual'}});
 assert.equal(r.presentation,undefined);assert.match(r.visualNote,/comparable/);
});
test('copy payload contains every cited reference and chart data, not hidden history',()=>{
 const text=globalThis.ScholiResponse.copyText({reply:'Answer',references:[{text:'Reference one'},{text:'Reference two',url:'https://example.org'}],presentation:{kind:'chart',title:'Data',unit:'kg',rows:[{label:'A',value:2}],notice:'User supplied'}});
 assert.match(text,/Answer/);assert.match(text,/Reference one/);assert.match(text,/Reference two/);assert.match(text,/A: 2 kg/);assert.match(text,/https:\/\/example.org/);
});
test('read aloud prefers a matching local female-named voice, gracefully falls back',()=>{
 const voices=[{name:'David',lang:'en-US',localService:true},{name:'Samantha',lang:'en-US',localService:true},{name:'Female',lang:'en-US',localService:false}];
 assert.equal(globalThis.ScholiLearning.chooseVoice(voices,'en').name,'Samantha');
 assert.equal(globalThis.ScholiLearning.chooseVoice(voices,'fil'),null);
 assert.equal(globalThis.ScholiLearning.chooseVoice(voices.slice(0,1),'en').name,'David');
});

test('formatting instructions never pollute general knowledge retrieval',()=>{
 assert.equal(searchPlan('Explain the greenhouse effect in detail with a diagram and a summary table.').scholar,'greenhouse effect');
 assert.equal(searchPlan('Explain photosynthesis with a labelled diagram and a comprehensive summary').scholar,'photosynthesis');
});
test('source-only fallback supports a requested diagram and table after failed synthesis',async()=>{
 const text='The greenhouse effect occurs when atmospheric gases absorb infrared radiation. The greenhouse effect influences the temperature of the surface of Earth. The greenhouse effect is caused by the absorption and emission of infrared radiation by certain gases.';
 const r=await answerQuestion({text:'Explain the greenhouse effect in detail with a diagram and a summary table.'},{useClassroom:false,retrieveFn:async()=>({sources:[{id:'S1',title:'Greenhouse effect',type:'wikipedia',url:'https://en.wikipedia.org/wiki/Greenhouse_effect',text}]}),ai:async()=>JSON.stringify({claims:[]})});
 assert.equal(r.references.length,1);assert.match(r.reply,/Summary table/);assert.equal(r.presentation.kind,'diagram');assert.equal(r.claims.length,3);
});
