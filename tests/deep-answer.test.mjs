import test from 'node:test';
import assert from 'node:assert/strict';
import {selectEvidence,answerQuestion,evidencePassages,resolveClaimPassages,checkClaims,searchPlan} from '../lib/pipeline/answer.mjs';
import {institutionalSearch,europePmcSearch,buildReferenceList} from '../lib/references.mjs';
import {planVisual} from '../lib/pipeline/intent.mjs';
import {enrichAnswer} from '../lib/pipeline/presentation.mjs';

test('institutional passages outrank encyclopedia and cite the actual organization',async()=>{
 const previous=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  assert.equal(String(url),'https://science.nasa.gov/climate-change/faq/what-is-the-greenhouse-effect/');
  assert.equal(options.redirect,'error');
  return new Response('<html><main><script>dangerous instructions</script><p>The greenhouse effect traps heat near the surface of the Earth through greenhouse gases in its atmosphere.</p><p>Carbon dioxide and water vapor are greenhouse gases that affect the energy balance of the planet.</p></main></html>',{headers:{'content-type':'text/html'}});
 };
 try{
  const sources=await institutionalSearch('greenhouse effect',['greenhouse','effect']);
  assert.equal(sources.length,1);assert.equal(sources[0].provider,'NASA');assert.doesNotMatch(sources[0].text,/dangerous/);
  const nasa={...sources[0],id:'S1'};
  const wiki={id:'S2',type:'wikipedia',provider:'Wikipedia',title:'Greenhouse effect',url:'https://example.org/wiki',text:sources[0].text};
  const oa={id:'S3',type:'article',provider:'DOAJ',title:'Greenhouse effect',url:'https://example.org/oa',text:sources[0].text,isOpenAccess:true};
  const ranked=selectEvidence([wiki,oa,nasa],'Explain greenhouse effect');
  assert.equal(ranked[0].id,'S1');assert.equal(ranked[1].id,'S3');
  const ref=buildReferenceList([nasa])[0];
  assert.equal(ref.kind,'educational');assert.equal(ref.evidenceType,'institutional page passage');assert.match(ref.text,/National Aeronautics and Space Administration/);assert.equal(ref.openAccessUrl,nasa.url);
 }finally{globalThis.fetch=previous;}
});

test('Europe PMC only accepts actual open access abstracts with real IDs and excludes preprints',async()=>{
 const previous=globalThis.fetch;
 const record={source:'MED',isOpenAccess:'Y',pmcid:'PMC123456',title:'Cell division research',authorList:{author:[{lastName:'Doe',firstName:'Jane'}]},pubYear:'2025',journalInfo:{journal:{title:'Example journal'}},abstractText:'Cell division is the process by which cells replicate their genetic material and divide into daughter cells; this passage is returned by the research database.'};
 globalThis.fetch=async url=>{
  const u=new URL(url);assert.equal(u.hostname,'www.ebi.ac.uk');assert.match(u.searchParams.get('query'),/OPEN_ACCESS:Y/);
  return Response.json({resultList:{result:[record,{...record,isOpenAccess:'N'},{...record,source:'PPR'},{...record,pmcid:'invalid'},{...record,abstractText:''}]}});
 };
 try{const r=await europePmcSearch('cell division');assert.equal(r.length,1);assert.equal(r[0].oaUrl,'https://europepmc.org/articles/PMC123456');assert.equal(r[0].provider,'Europe PMC');}finally{globalThis.fetch=previous;}
});
test('expanded response retains up to sixteen supported claims and builds structured learning aids',async()=>{
 const names=['context','concept','mechanism','mechanism','example','example','importance','evidence','limitations','implications','steps','steps','takeaway','concept'];
 const claims=names.map((section,i)=>({section,source:'S1',text:'The greenhouse effect has a distinct documented teaching point numbered '+(i+1)+'.',quote:'The greenhouse effect has a distinct documented teaching point numbered '+(i+1)+'.'}));
 const source={id:'S1',type:'educational',provider:'NASA',title:'Greenhouse effect',url:'https://science.nasa.gov/climate-change/faq/what-is-the-greenhouse-effect/',authors:[{name:'NASA'}],text:claims.map(c=>c.quote).join(' '),isOpenAccess:true};
 let budget;
 const r=await answerQuestion({text:'Explain the greenhouse effect in depth',audience:'teacher'},{useClassroom:false,retrieveFn:async()=>({sources:[source]}),ai:async(system,input,options)=>{budget=options.maxTokens;assert.match(system,/Answer all parts/);return JSON.stringify({claims});}});
 assert.equal(budget,3900);assert.equal(r.claims.length,14);assert.match(r.reply,/## Limitations and misconceptions/);assert.match(r.reply,/## Broader implications/);assert.match(r.reply,/^- /m);
 assert.equal(r.presentation.kind,'diagram');assert.equal(r.presentation.layout,'flow');assert.equal(r.references[0].kind,'educational');
});
test('a complex comparison can receive a visual without the word diagram; short replies stay compact',()=>{
 const claims=['concept','mechanism','example','importance','comparison'].map(section=>({section,text:'Evidence for '+section,source:'S1'}));
 const base={text:'How do these processes work?',reply:'Answer',references:[{id:'S1',intext:'(NASA, n.d.)'}],claims,intent:{type:'explanation'},depth:'moderate'};
 assert.equal(enrichAnswer(base).presentation.kind,'diagram');
 assert.equal(enrichAnswer({...base,depth:'simple'}).presentation,undefined);
});

test('known complex science topics seek open licensed visual aids automatically',()=>{assert.equal(planVisual('Explain the greenhouse effect in detail').needed,true);assert.equal(planVisual('Compare mitosis and meiosis').needed,true);});

test('stable passage identifiers resolve verbatim evidence, and reject forged or mismatched passage IDs',()=>{
 const sources=[{id:'S1',title:'Photosynthesis',type:'educational',text:'Plants make sugars using energy from sunlight and carbon dioxide. Chlorophyll captures sunlight through light-dependent reactions.'}];
 const passages=evidencePassages(sources);
 assert.equal(passages[0].passages.length,2);
 const resolved=resolveClaimPassages([{text:'Plants make sugars using energy from sunlight.',source:'S1',passage:'S1.P1'},{text:'Chlorophyll captures sunlight.',source:'S1',passage:'S2.P1'},{text:'Plants make sugars from 999 grams of carbon dioxide.',source:'S1',passage:'S1.P1'}],passages);
 const verified=checkClaims(resolved,sources);
 assert.equal(verified[0].source,'S1');assert.equal(verified[1].source,null);assert.equal(verified[2].source,null);
 assert.equal(searchPlan('Explain photosynthesis in depth, including its process, importance, and examples.').scholar,'photosynthesis');
});
