import '../public/scholi-answer.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,searchPlan} from '../lib/pipeline/answer.mjs';

const chat={autoLocal:true,tutorMode:true,generalKnowledge:true};
const climate='What are the causes and effects of climate change';
const topic='What are the causes and effects of soil erosion?';
const intro='Soil erosion is the loss of soil from the land surface.';
const cause='Heavy rainfall causes soil erosion on bare slopes.';
const effect='Soil erosion reduces the amount of fertile topsoil on farms.';
const service=(text)=>async()=>({sources:[{id:'S1',title:'Soil erosion',type:'educational',authors:[{name:'Test Institute'}],url:'https://example.org/soil',year:2024,text}],failed:[]});

test('climate overview adapts by level without losing the local evidence or takeaway',async()=>{
  const lengths=[];
  for(const [level,check] of [['Grade 2',/usual weather/],['Grade 5',/Follow the water/],['Grade 8',/Weather and climate/],['Grade 11',/identify the cause/],['college',/Interpreting the evidence/],['faculty',/Classroom investigation/],['master’s',/Attribution and uncertainty/],['post grad',/Counterfactuals/]]){
    const r=await answerQuestion({text:climate+' for '+level+'?'},{...chat,retrieveFn:service('')});
    assert.match(r.reply,check);
    assert.match(r.reply,/Natural influences/);
    assert.match(r.reply,/1951 to 2010/);
    assert.match(globalThis.ScholiAnswer.render(r.reply),/Key takeaway/);
    assert.equal(r.references.length,5);
    for(const ref of r.references)assert.ok(ref.text.includes(ref.url));
    lengths.push(r.reply.length);
  }
  assert.ok(lengths[0]<lengths[7]);
});

test('focused climate questions retain only the references they use',async()=>{
  const r=await answerQuestion({text:'What are the causes of climate change?'},chat);
  assert.deepEqual(r.references.map(ref=>ref.id),['ipcc','nasa']);
  assert.doesNotMatch(r.reply,/flooded road/);
});

test('paired question searches and answers both directions when AI is offline',async()=>{
  assert.deepEqual(searchPlan(topic).topics,['soil erosion','causes of soil erosion','effects of soil erosion']);
  const r=await answerQuestion({text:topic},{...chat,retrieveFn:service(cause+' '+effect)});
  assert.match(r.reply,/Causes and contributing factors[\s\S]+rainfall[\s\S]+Effects and consequences[\s\S]+topsoil/);
  assert.ok(r.reply.includes(r.references[0].intext));
  const partial=await answerQuestion({text:topic},{...chat,retrieveFn:service(cause)});
  assert.match(partial.reply,/Evidence gaps[\s\S]*effects/i);
});

test('synthesis preserves verified causes, effects and takeaway and drops a fabricated number',async()=>{
  const takeaway='Soil erosion affects the productivity of farms through topsoil loss.';
  let prompt;
  const r=await answerQuestion({text:topic},{...chat,retrieveFn:service([intro,cause,effect,takeaway].join(' ')),
    ai:async system=>{
      prompt??=system;
      return JSON.stringify({claims:[intro,cause,effect,takeaway,effect+' 999'].map((text,i)=>({
        text,source:'S1',passage:'S1.P'+[1,2,3,4,3][i],section:['concept','cause','effect','takeaway','effect'][i]
      }))});
    }});
  assert.match(prompt,/Answer BOTH parts/);
  assert.doesNotMatch(prompt,/learner wants a LIST/);
  assert.match(globalThis.ScholiAnswer.render(r.reply),/Causes[\s\S]*Effects[\s\S]*Key takeaway/);
  assert.doesNotMatch(r.reply,/999|Evidence gaps/);
  assert.equal(r.references.length,1);
});
