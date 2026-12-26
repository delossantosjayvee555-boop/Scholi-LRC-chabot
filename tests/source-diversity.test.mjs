import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,selectEvidence} from '../lib/pipeline/answer.mjs';
import {composeLocal} from '../lib/pipeline/local-composer.mjs';
import {institutionalSearch,retrieve,buildReferenceList} from '../lib/references.mjs';

const topic='urban heat islands';
const page=(id,type,provider,text,extra={})=>({id,type,provider,title:'Urban heat islands',url:'https://example.org/'+id,text,...extra});
const wiki=page('W','wikipedia','Wikipedia','Urban heat islands develop because dark surfaces absorb sunlight and retain heat.');
const paper=page('P','article','DOAJ','Urban heat islands develop because built surfaces retain heat and vegetation is reduced.',{isOpenAccess:true,oaUrl:'https://example.org/P',authors:[{family:'Reyes'}],journal:'Example Journal',year:2024});
const institution=page('I','educational','Public university','Urban heat islands develop because paved surfaces absorb and release heat.');
const q='Why do urban heat islands develop?';

test('production general knowledge opts into scholarly retrieval without changing the intent to literature review',async()=>{
  let plan;
  const r=await answerQuestion({text:q},{useClassroom:false,autoLocal:true,tutorMode:true,generalKnowledge:true,retrieveFn:async p=>{plan=p;return {sources:[wiki,paper],failed:[]}}});
  assert.equal(plan.includeScholarship,true);
  assert.notEqual(r.intent.type,'research');
  assert.ok(r.references.some(ref=>ref.id==='P'));
  assert.ok(r.claims.some(c=>c.source==='P'&&paper.text.includes(c.quote)));
  assert.doesNotMatch(r.reply,/Supplementary RRL/);
});
test('source selection ranks relevant open-access and institutional records before Wikipedia, rejects metadata only',()=>{
  const got=selectEvidence([wiki,paper,institution,{...paper,id:'M',text:''}],q);
  assert.equal(got[0].id,'I');
  assert.ok(got.findIndex(s=>s.id==='P')<got.findIndex(s=>s.id==='W'));
  assert.ok(!got.some(s=>s.id==='M'));
});
test('no-AI direct evidence prefers an institutional passage, retains Wikipedia for outage fallback',()=>{
  const p={text:q,resolved:{text:q},learning:{level:'standard'}},plan={topics:[topic],scholar:topic};
  assert.equal(composeLocal(p,[wiki,institution],plan).claims[0].source,'I');
  assert.equal(composeLocal(p,[wiki],plan).claims[0].source,'W');
  assert.equal(composeLocal(p,[{...paper,text:'A paper about an unrelated subject.'}],plan),null);
});
test('light crawler asks DOAJ even if OpenAlex fails and does not fabricate metadata evidence',async()=>{
  const old=globalThis.fetch,calls=[];
  globalThis.fetch=async u=>{const host=new URL(u).hostname;calls.push(host);
    if(host==='doaj.org')return Response.json({results:[{id:'a'.repeat(32),bibjson:{title:'Urban heat islands',author:[{name:'Ana Reyes'}],year:2024,journal:{title:'Example Journal'},abstract:paper.text+' The retrieved source examines how vegetation and surfaces affect urban temperatures.'}},{id:'b'.repeat(32),bibjson:{title:'Metadata only'}}]});
    if(host==='api.openalex.org')return new Response('',{status:503});
    if(host==='api.ies.ed.gov')return Response.json({response:{docs:[]}});
    return Response.json({query:{pages:[]}});
  };
  try{const r=await retrieve({topics:[topic],scholar:topic,includeScholarship:true,light:true},['urban','heat','islands']);
    assert.ok(calls.includes('doaj.org')&&calls.includes('api.ies.ed.gov'));
    assert.ok(r.failed.includes('OpenAlex'));assert.equal(r.sources.length,1);
    assert.equal(r.sources[0].provider,'DOAJ');
    assert.equal(buildReferenceList(r.sources)[0].evidenceType,'abstract');
  }finally{globalThis.fetch=old;}
});
test('reviewed source lookup extends beyond the existing science topics',async()=>{
  const calls=[];
  const r=await institutionalSearch('primary sources',['primary','sources'],async u=>{calls.push(u);return new Response('<main><p>Primary sources are original records from the period under study and can be documents or objects used to investigate history.</p></main>',{headers:{'content-type':'text/html'}})});
  assert.equal(r[0].provider,'Library of Congress');
  assert.ok(calls.every(u=>new URL(u).hostname==='www.loc.gov'));
  assert.equal(r[0].type,'educational');
});
test('actual full-text excerpts are labeled differently from abstract evidence',()=>{
  assert.equal(buildReferenceList([{...paper,evidenceLevel:'full_text'}])[0].evidenceType,'full-text passage');
});
test('existing offline purring lesson keeps its explanation and cites a reviewed independent source',async()=>{
  const r=await answerQuestion({text:'Why do cats purr when they are happy?'},{generalKnowledge:true,tutorMode:true,autoLocal:true,retrieveFn:async()=>assert.fail('offline lesson should remain independent of remote search')});
  assert.match(r.reply,/communicate/);
  assert.ok(r.references[0].url.startsWith('https://www.loc.gov/'));
});
