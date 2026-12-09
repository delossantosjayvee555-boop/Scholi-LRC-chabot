import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {enrichAnswer} from '../lib/pipeline/presentation.mjs';
const source={id:'S1',type:'educational',title:'An introduction to plate tectonics',provider:'USGS',url:'https://www.usgs.gov/example',text:'Earthquakes occur when accumulated stress causes rocks to slip abruptly along faults. The energy released by earthquakes travels through the ground in seismic waves.'};
const retrieveFn=async()=>({sources:[source],failed:[]});
test('HTTP 402 returns relevant passage even when the title does not repeat the question',async()=>{
 const r=await answerQuestion({text:'What causes earthquakes?'},{useClassroom:false,retrieveFn,ai:async()=>{throw Object.assign(Error('payment'),{status:402})}});
 assert.match(r.reply,/rocks to slip/);assert.equal(r.references.length,1);assert.match(r.status,/402/);
 assert.ok(r.suggestions.every(s=>/earthquakes/i.test(s)));
});
test('ordinary definitions can use exact institutional evidence without spending AI',async()=>{
 let calls=0;
 const r=await answerQuestion({text:'What is an earthquake?'},{autoLocal:true,useClassroom:false,retrieveFn:async()=>({sources:[{...source,title:'Earthquake'}]}),ai:async()=>{calls++;throw Error('unused')}});
 assert.equal(calls,0);assert.equal(r.references.length,1);
});
test('follow-up topics change when the subject changes',()=>{
 const a=enrichAnswer({text:'What is photosynthesis?',reply:'Answer',references:[]});
 const b=enrichAnswer({text:'What is democracy?',reply:'Answer',references:[]});
 assert.ok(a.suggestions.every(x=>/photosynthesis/i.test(x)));
 assert.ok(b.suggestions.every(x=>/democracy/i.test(x)));
 assert.notDeepEqual(a.suggestions,b.suggestions);
});
