import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,searchPlan,checkClaims} from '../lib/pipeline/answer.mjs';
import {retrieve,doajSearch,ericSearch,buildReferenceList} from '../lib/references.mjs';

test('comparison searches the subjects, not formatting instructions',()=>{
  const p=searchPlan('Explain the difference between mitosis and meiosis, with credible sources and a comparison table.');
  assert.deepEqual(p.topics.slice(0,2),['mitosis','meiosis']);
  assert.equal(p.scholar,'mitosis meiosis');
});
test('server retrieves academic evidence even without an explicit citation request',async()=>{
  let plan;
  const sources=[
    {id:'S1',title:'Mitosis',url:'https://example.org/mitosis',type:'article',provider:'DOAJ',text:'Mitosis produces two daughter cells with identical chromosome numbers. Mitosis is a type of cell division.'},
    {id:'S2',title:'Meiosis',url:'https://example.org/meiosis',type:'article',provider:'ERIC',text:'Meiosis produces four cells with reduced chromosome numbers. Meiosis involves two successive divisions.'}
  ];
  const r=await answerQuestion({text:'Compare mitosis and meiosis in a table',audience:'teacher'},{
    retrieveFn:async p=>(plan=p,{sources,failed:[]}),
    ai:async()=>JSON.stringify({claims:[
      {text:'Mitosis is a type of cell division.',source:'S1',quote:'Mitosis is a type of cell division.',section:'concept'},
      {text:'Mitosis produces two daughter cells with identical chromosome numbers.',source:'S1',quote:'Mitosis produces two daughter cells with identical chromosome numbers.',section:'comparison',label:'Mitosis'},
      {text:'Meiosis produces four cells with reduced chromosome numbers.',source:'S2',quote:'Meiosis produces four cells with reduced chromosome numbers.',section:'comparison',label:'Meiosis'},
      {text:'Meiosis involves two successive divisions.',source:'S2',quote:'Meiosis involves two successive divisions.',section:'mechanism'},
      {text:'Meiosis produces 99 cells.',source:'S2',quote:'Meiosis produces four cells with reduced chromosome numbers.',section:'comparison'},
      {text:'Fabricated unsupported statement.',source:'S3',quote:'Fabricated unsupported statement.'}
    ]})
  });
  assert.equal(plan.scholar,'mitosis meiosis');
  assert.match(r.reply,/## Comparison\n\| Subject \| Evidence-based explanation/);
  assert.match(r.reply,/## How it works/);
  assert.doesNotMatch(r.reply,/99 cells|Fabricated|unverified/i);
  assert.equal(r.references.length,2);
  assert.equal(r.references.find(x=>x.id==='S1').record.source,'DOAJ');
  assert.ok(r.claims.every(x=>x.source));
});
test('unrelated fabricated quotes, altered numbers and metadata-only sources are rejected',()=>{
  const evidence=[{id:'S1',text:'The plant grows 10 leaves in the experiment.'}];
  assert.equal(checkClaims([{text:'The plant grows 20 leaves in the experiment.',source:'S1',quote:evidence[0].text}],evidence)[0].source,null);
  assert.equal(checkClaims([{text:'The plant grows 10 leaves in the experiment.',source:'S1',quote:'This quote is not in the retrieved record.'}],evidence)[0].source,null);
});
test('provider records come from actual response fields, with no fabricated abstracts',async()=>{
  const original=globalThis.fetch;
  const calls=[];
  globalThis.fetch=async url=>{
    calls.push(String(url));
    const host=new URL(url).hostname;
    if(host==='doaj.org')return Response.json({results:[
      {id:'a'.repeat(32),bibjson:{title:'Reading fluency',author:[{name:'Jane Doe'}],year:2023,journal:{title:'Education Journal'},abstract:'Reading fluency develops through repeated practice and feedback in structured classroom reading activities.'}},
      {id:'b'.repeat(32),bibjson:{title:'Metadata only'}}
    ]});
    if(host==='api.ies.ed.gov')return Response.json({response:{docs:[{id:'EJ123456',title:'Reading fluency',author:['Jane Doe'],publicationdateyear:2023,source:'Education Journal',description:'Reading fluency develops through repeated practice and feedback in structured classroom reading activities.'}]}});
    if(host==='api.openalex.org')return new Response('',{status:503});
    if(host==='api.crossref.org')return Response.json({message:{items:[]}});
    if(host==='en.wikipedia.org')return Response.json({query:{search:[]}});
    throw new Error('Unexpected endpoint');
  };
  try{
    assert.equal((await doajSearch('reading fluency')).length,1);
    assert.equal((await ericSearch('reading fluency'))[0].url,'https://eric.ed.gov/?id=EJ123456');
    const r=await retrieve({topics:['reading fluency'],scholar:'reading fluency'},['reading','fluency']);
    assert.equal(r.sources.length,1);
    assert.equal(r.sources[0].provider,'DOAJ');
    assert.deepEqual(r.failed,['OpenAlex']);
    assert.equal(buildReferenceList(r.sources)[0].evidenceType,'abstract');
    assert.ok(calls.some(x=>x.includes('api.crossref.org')));
  }finally{globalThis.fetch=original;}
});

test('teacher comparison fallback uses reviewed OpenStax notes if scholarly results are too specialized',async()=>{
  const r=await answerQuestion({text:'Explain the difference between mitosis and meiosis, with credible sources and a comparison table.',audience:'teacher'},{
    retrieveFn:async()=>({sources:[],failed:['Wikipedia']}),
    ai:async()=>JSON.stringify({claims:[]})
  });
  assert.match(r.reply,/Comparison at a glance/);
  assert.match(r.reply,/\| Nuclear divisions \| One \| Two \|/);
  assert.equal(r.references.length,2);
  assert.ok(r.references.every(x=>x.url.startsWith('https://openstax.org/')));
  assert.match(r.status,/reviewed teaching notes/);
});

test('named general knowledge topic overrides unrelated context and requests relevant retrieval', async()=>{
  const history=[{role:'user',content:'Compare mitosis and meiosis.'},{role:'assistant',content:'Mitosis preserves chromosome number.'}];
  let plan;
  const sources=[{id:'S1',title:'Greenhouse effect',url:'https://example.org/greenhouse',type:'wikipedia',text:'The greenhouse effect occurs when atmospheric gases absorb and emit infrared radiation.'}];
  const r=await answerQuestion({text:'Explain the greenhouse effect, why it matters, and show a diagram.',history},{
    retrieveFn:async p=>(plan=p,{sources,failed:[]}),
    ai:async()=>JSON.stringify({claims:[{text:'Atmospheric gases absorb and emit infrared radiation.',source:'S1',quote:sources[0].text}]})
  });
  assert.equal(r.resolved.resolved,false);
  assert.equal(plan.scholar,'greenhouse effect');
  assert.match(r.reply,/infrared radiation/);
  assert.match(r.visual.queries[0],/greenhouse effect/i);
  assert.doesNotMatch(r.visual.queries[0],/mitosis/i);
});

test('failed synthesis can return a direct, accurately attributed introductory excerpt',async()=>{
 const t='The greenhouse effect occurs when atmospheric gases absorb and emit infrared radiation.';
 const r=await answerQuestion({text:'Explain the greenhouse effect',audience:'teacher'},{
  retrieveFn:async()=>({sources:[{id:'S1',title:'Greenhouse effect',type:'wikipedia',provider:'Wikipedia',url:'https://en.wikipedia.org/wiki/Greenhouse_effect',text:t}],failed:[]}),
  ai:async()=>JSON.stringify({claims:[{text:'Invented statement',source:'S1',quote:'A made up quotation that never appeared in evidence.'}]})
 });
 assert.match(r.reply,/directly retrieved passage/);assert.ok(r.reply.includes(t));assert.equal(r.references.length,1);
 assert.doesNotMatch(r.reply,/Invented statement|unverified/i);
});

test('direct source retrieval works even with no AI provider',async()=>{
 const t='The greenhouse effect occurs when atmospheric gases absorb and emit infrared radiation.';
 const r=await answerQuestion({text:'Explain the greenhouse effect'},{
  retrieveFn:async()=>({sources:[{id:'S1',title:'Greenhouse effect',type:'wikipedia',url:'https://en.wikipedia.org/wiki/Greenhouse_effect',text:t}],failed:[]})
 });
 assert.equal(r.references.length,1);assert.match(r.reply,/infrared radiation/);
});
