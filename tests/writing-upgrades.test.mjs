import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSimilarity,similarityReport,analyzeWriting} from '../public/scholi-integrity-core.mjs';
import {sections,pastedSources} from '../public/scholi-writing-sections.mjs';
import {literatureEvidence,writing} from '../lib/writing.mjs';

const passage='Independent reading develops vocabulary and comprehension through repeated exposure to unfamiliar words across a wide variety of interesting academic texts.';
test('late source, directional containment and one-based source coordinates',()=>{
 const sources=Array.from({length:16},(_,i)=>({text:'unrelated '.repeat(25)+i}));
 sources.push({text:'Opening paragraph. '+passage});
 const result=analyzeSimilarity(passage,sources);
 assert.equal(result.exactPercent,100);
 assert.equal(result.sources[16].containment,100);
 assert.ok(result.sources[16].sourceContainment<100);
 assert.match(similarityReport(result),/Source 17 \(source words 3–22\)/);
});
test('long alignment reaches past the initial 2500 words',()=>{
 const r=analyzeSimilarity('preface '.repeat(3000)+passage,[{text:'background '.repeat(3100)+passage}]);
 assert.equal(r.topAlignment.matches,20);
});
test('only similarity requests expand abstract coverage',async()=>{
 const discover=async()=>({records:Array.from({length:18},(_,i)=>({
  title:'Reading comprehension',authors:['Lee'],doi:'10.1234/'+i,text:i?passage:''
 }))});
 assert.equal((await literatureEvidence('reading comprehension',{discover})).sources.length,6);
 assert.equal((await literatureEvidence('reading comprehension',{discover,similarity:true})).sources.length,17);
});
test('sections preserve content within provider request bounds',()=>{
 const input=(passage+'\n\n').repeat(340);
 const chunks=sections(input);
 assert.ok(chunks.length>1&&chunks.every(c=>c.trim().length>=30&&c.length<=12000));
 assert.equal(chunks.join(''),input);
 assert.equal(pastedSources('one\r\n---\r\ntwo').length,2);
});
test('contextual feedback skips quoted and reference material',()=>{
 const findings=analyzeWriting('These results shows improvement. “This study show”\nReferences\nLots of books.').findings;
 assert.ok(findings.some(f=>f.text.includes('plural verb')));
 assert.ok(!findings.some(f=>/singular agreement|countable/.test(f.text)));
});
test('reject paraphrases that alter evidence',async()=>{
 const text='Reading increased by 14% (Reyes, 2021) [3].';
 for(const answer of [text,text.replace('14','15'),text.replace('Reyes','Smith'),text.replace('[3]','')]){
  const request=new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'paraphrase',text,consent:true})});
  const res=await writing(request,{configured:()=>true,ai:async()=>answer,admission:async()=>({ok:true,release(){}})});
  assert.equal(res.status,answer===text?200:422);
 }
});

test('a short deletion still finds the edited source sentence',()=>{
 const draft='Researchers carefully reviewed all published articles before inclusion.';
 const source='Researchers reviewed all published articles before inclusion. '+passage;
 const r=analyzeSimilarity(draft,[{text:source}],{shingle:8});
 assert.equal(r.nearWords,8);
 assert.match(r.segments[0].location,/source characters 1/);
});
test('print and Word specify Letter paper, inch margins and 1.5 spacing',async()=>{
 await import('../public/scholi-export.js');
 const el={cloneNode:()=>({querySelectorAll:()=>[],childNodes:[],innerHTML:''})};
 const print=globalThis.ScholiExport.toHtmlDoc(el,'Report');
 const doc=Buffer.from(globalThis.ScholiExport.toDocxBytes(el,'Report')).toString();
 assert.match(print,/size:letter;margin:1in/);
 assert.match(print,/12pt\/1.5/);
 assert.match(doc,/w:w="12240" w:h="15840"/);
 assert.match(doc,/w:top="1440"/);
 assert.match(doc,/w:line="360"/);
});
