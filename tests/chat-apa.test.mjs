import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';

const chat={generalKnowledge:true,tutorMode:true,autoLocal:true};

test('climate overview carries APA references before the browser renders it',async()=>{
  for(const ai of [undefined,async()=>{throw Error('unavailable')}]) {
    const result=await answerQuestion({text:'What are the causes and effects of climate change?'},{...chat,ai});
    assert.match(result.reply,/IPCC, 2023, Section A\.1/);
    assert.match(result.reply,/IPCC, 2023, Section A\.2/);
    assert.deepEqual(result.references.map(ref=>ref.id),['ipcc','nasa','pagasa','bank','who']);
    assert.equal(result.references[0].url,'https://doi.org/10.59327/IPCC/AR6-9789291691647.001');
    assert.ok(result.references[0].runs.some(r=>r.i));
    assert.ok(!result.deviceTutor);
  }
});

test('ordinary chat uses retrieved passages before accepting an uncited model answer',async()=>{
  const source={id:'S1',title:'Glacier',provider:'USGS',type:'educational',authors:[{name:'USGS'}],
    url:'https://www.usgs.gov/',text:'A glacier is a large mass of ice that moves slowly over land under its own weight.'};
  let searched=false;
  const result=await answerQuestion({text:'What is a glacier?'},{...chat,
    retrieveFn:async()=>{searched=true;return {sources:[source],failed:[]}},
    ai:async()=> 'An unverified model explanation should never replace the cited passage.'});
  assert.ok(searched);
  assert.equal(result.references[0].url,source.url);
  assert.ok(result.reply.includes(result.references[0].intext));
});

test('a narrower question cannot inherit the general climate reference',async()=>{
  const r=await answerQuestion({text:'What are the effects of climate change on my neighborhood?'},{...chat,
    ai:async()=> 'Local impacts vary. Check the local climate assessment for your neighborhood.',
    retrieveFn:async()=>({sources:[],failed:[]})});
  assert.ok(!r.references.some(ref=>ref.id==='IPCC-AR6-SPM'));
});
