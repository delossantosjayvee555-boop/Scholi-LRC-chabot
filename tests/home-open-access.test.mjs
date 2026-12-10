import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverScholarly} from '../lib/references.mjs';
import {answerResearch,researchRequest} from '../lib/pipeline/research.mjs';
import {buildVisuals} from '../lib/pipeline/visuals.mjs';
import {readFileSync} from 'node:fs';
test('homepage discovery uses existing Philippine and international indexes in parallel',async()=>{
 const old=globalThis.fetch, calls=[];
 globalThis.fetch=async u=>{
  const url=new URL(u);calls.push(url);
  if(url.hostname==='api.openalex.org'&&url.searchParams.get('filter')?.includes('authorships.institutions.country_code:PH')){
   return Response.json({results:[{id:'https://openalex.org/W123',title:'Philippine education research',doi:'https://doi.org/10.1234/ph',publication_year:2024,open_access:{is_oa:true,oa_url:'https://example.edu/paper'},authorships:[{author:{display_name:'Ana Reyes'},institutions:[{country_code:'PH',display_name:'University of the Philippines'}]}],primary_location:{source:{display_name:'Journal'},landing_page_url:'https://doi.org/10.1234/ph'},abstract_inverted_index:{Philippine:[0],education:[1],research:[2]}}]});
  }
  return Response.json({results:[],message:{items:[]},response:{docs:[]}});
 };
 try{
  const r=await discoverScholarly('Philippine education',{homepage:true,openAccessOnly:true});
  assert.ok(calls.some(u=>u.hostname==='doaj.org'));
  assert.ok(calls.some(u=>u.hostname==='api.ies.ed.gov'));
  assert.ok(calls.some(u=>u.searchParams.get('filter')?.includes('primary_location.source.country_code:PH')));
  assert.ok(r.records.some(x=>x.countryCode==='PH'&&x.isOpenAccess));
 }finally{globalThis.fetch=old;}
});
test('open access research and abstract synthesis stay useful with a failed paid provider',async()=>{
 const plan=researchRequest('Find open access research articles on Philippine education');
 assert.equal(plan.openAccessOnly,true);
 const record={title:'Philippine education research',doi:'10.1234/ph',authors:[{family:'Reyes',given:'Ana'}],year:2024,url:'https://doi.org/10.1234/ph',provider:'DOAJ',isOpenAccess:true,text:'Philippine education research identifies classroom learning outcomes in the sample.'};
 const r=await answerResearch({...plan,synthesis:true},{discover:async()=>({records:[record,{...record,doi:'10.1234/closed',isOpenAccess:false}],failed:[]}),checkClaims:()=>[],ai:async()=>{throw Object.assign(Error('unavailable'),{status:402})}});
 assert.equal(r.research.length,1);assert.match(r.reply,/independent of AI/);assert.equal(r.references.length,1);
});
test('no paid AI mode never checks generation capability and keeps visual route enabled',async()=>{
 let called=0;
 const r=await buildVisuals({text:'Explain photosynthesis with a diagram',noAI:true,generationStatusFn:async()=>{called++;return {available:true}}});
 assert.equal(called,0);assert.ok(r.diagram);assert.equal(r.generate,null);
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/options.online && window.ScholiVisuals/);assert.match(html,/noAI:options.noAI\|\|j.local===true/);
});
