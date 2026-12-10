import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {composeLocal} from '../lib/pipeline/local-composer.mjs';
const study={id:'S1',title:'Photosynthesis under different light conditions',text:'Research findings show photosynthesis increases when light is available.',type:'scholarly',isOpenAccess:true,url:'https://example.org/paper'};
test('curated knowledge with supporting research retains separate evidence citations without AI',async()=>{
 const r=await answerQuestion({text:'Explain photosynthesis with supporting research studies'},{autoLocal:true,ai:()=>assert.fail('AI invoked'),retrieveFn:async()=>({sources:[study]})});
 assert.match(r.reply,/Plants use light energy/);assert.match(r.reply,/Supporting evidence and related literature/);assert.match(r.reply,/Research findings/);assert.equal(r.references.length,2);
});
test('curated explanation survives missing supporting literature',async()=>{
 const r=await answerQuestion({text:'Explain photosynthesis with supporting evidence'},{autoLocal:true,retrieveFn:async()=>({sources:[],failed:['offline']})});
 assert.match(r.reply,/No additional sufficiently relevant/);assert.equal(r.references.length,1);
});
test('options are not labeled as ordered steps',()=>{
 const r=composeLocal({text:'How can we reduce urban flooding?',resolved:{}},[{id:'S1',type:'educational',title:'Urban flooding',text:'Urban flooding can be reduced by maintaining drainage channels and improving water retention.',url:'https://example.org/flooding'}],{topics:['urban flooding']});
 assert.equal(r.claims[0].section,'example');
});
test('requested map includes foundational explanation as well as supporting evidence',async()=>{
 const r=await answerQuestion({text:'Explain photosynthesis with supporting research studies and a concept map'},{autoLocal:true,retrieveFn:async()=>({sources:[study]})});
 assert.equal(r.presentation.kind,'diagram');assert.ok(r.presentation.nodes.some(n=>n.label==='Foundational explanation'));
});

test('homepage general questions prefer educational knowledge and do not request RRL',async()=>{
 const {prepare}=await import('../lib/pipeline/answer.mjs');
 const {researchRequest}=await import('../lib/pipeline/research.mjs');
 for(const q of ['How do research studies differ from experiments?','Explain the importance of journals','Why do scholarly articles have abstracts?']){
  assert.equal(researchRequest(q),null,q);
  assert.notEqual(prepare({text:q}).intent.type,'research',q);
 }
 const intro={id:'S2',type:'educational',title:'Volcanoes',text:'Volcanoes form when molten rock rises through openings in the crust. Volcanoes can erupt when pressure builds beneath the surface.',url:'https://example.org/volcanoes'};
 const r=await answerQuestion({text:'How do volcanoes form?'},{autoLocal:true,retrieveFn:async plan=>{assert.equal(plan.includeScholarship,false);return {sources:[intro,{...study,title:'Volcanoes',text:'Research findings show volcanoes form under unusual conditions.'}]}}});
 assert.match(r.reply,/molten rock/);assert.doesNotMatch(r.reply,/related literature|Research findings|abstract/i);assert.deepEqual(r.references.map(x=>x.id),['S2']);
 assert.ok(researchRequest('Find research articles about volcanoes'));
});
