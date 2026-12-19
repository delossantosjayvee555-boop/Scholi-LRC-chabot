import {chatHeaders} from './chat-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {learningPreferences,stripLearningModifiers,structuredReply} from '../lib/pipeline/adaptive.mjs';
import {answerQuestion,prepare} from '../lib/pipeline/answer.mjs';
import {practiceFor} from '../lib/pipeline/practice.mjs';
import {makeDocument,findPassages,overview,csvRows,MAX_CHARS,MAX_PAGES} from '../public/scholi-document-core.mjs';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('learning preferences are allowlisted and grade requests override preference',()=>{
 assert.deepEqual(learningPreferences({level:'teacher-secret',language:'unknown'}),{level:'standard',language:'english'});
 assert.deepEqual(learningPreferences({level:'advanced',language:'english'},'Explain fractions for Grade 2 in Filipino'),{level:'primary',language:'filipino'});
 assert.equal(stripLearningModifiers('Explain fractions for grade 2 in Filipino?'),'Explain fractions?');
});
test('primary, intermediate, advanced and Filipino lesson modes preserve source and structure',async()=>{
 const q='Explain fractions';
 const basic=await answerQuestion({text:q,learning:{level:'primary'}});
 const intermediate=await answerQuestion({text:q,learning:{level:'intermediate'}});
 const advanced=await answerQuestion({text:q,learning:{level:'advanced'}});
 const localized=await answerQuestion({text:'Ipaliwanag ang fractions',learning:{language:'filipino'}});
 assert.ok(basic.reply.length<intermediate.reply.length);assert.match(intermediate.reply,/## Key concepts/);
 assert.match(advanced.reply,/Challenge yourself/);assert.match(localized.reply,/Ang fraction/);assert.match(localized.reply,/Halimbawa/);
 assert.equal(localized.references[0].url,intermediate.references[0].url);
 const natural=await answerQuestion({text:'Explain photosynthesis for grade 2 in Filipino'});
 assert.match(natural.reply,/Gumagamit ang mga halaman/);assert.equal(natural.learning.level,'primary');assert.equal(natural.practice.questions.length,3);
});
test('category cards use existing renderer and escape untrusted content',async()=>{
 const code=await readFile(new URL('../public/scholi-answer.js',import.meta.url),'utf8');const context=vm.createContext({});vm.runInContext(code,context);
 const text=structuredReply('Summary',[{title:'Key concepts',body:'<img src=x onerror=alert(1)>'}], 'Remember','Learning guide');
 assert.ok(context.ScholiAnswer.wants(text));const rendered=context.ScholiAnswer.render(text);
 assert.match(rendered,/gk-badge/);assert.match(rendered,/gk-card/);assert.match(rendered,/gk-take/);assert.doesNotMatch(rendered,/<img /);assert.match(rendered,/&lt;img/);
});
test('challenge follows practice for eight authored topics and contextual follow-up finds earlier topic',()=>{
 for(const q of ['fractions','decimals','percentages','photosynthesis','water cycle','food chain','primary sources','dewey']){
  const p=practiceFor('Quiz me on '+q,[],{level:'advanced'}).practice;
  assert.equal(p.questions.length,3,q);assert.equal(p.challenge.length,2,q);
  assert.ok(p.challenge.every(x=>x.options[x.correct]&&x.explanation));
 }
 const p=practiceFor('Quiz me on that',[{role:'user',content:'Explain fractions'},{role:'user',content:'Explain that in simpler terms.'}]);
 assert.equal(p.practice.topic,'Fractions');
});
test('private document retrieval returns verbatim text, locators and no fabricated result',()=>{
 const doc=makeDocument([{page:1,text:'Plants use sunlight for photosynthesis.\n\nWater supports plant growth.'},{page:2,text:'Parental involvement is measured using a survey.'}]);
 const hits=findPassages(doc,'What is photosynthesis?');assert.equal(hits.length,1);assert.equal(hits[0].locator,'Page 1');assert.equal(hits[0].text,'Plants use sunlight for photosynthesis.');
 assert.equal(findPassages(doc,'quantum physics').length,0);assert.ok(overview(doc).length);
 const plain=makeDocument([{text:'First paragraph.\n\nThis paragraph describes the research sample.'}]);assert.equal(findPassages(plain,'research sample')[0].locator,'Paragraph 2');
});
test('document input bounds pages, characters and safe CSV formula escaping',()=>{
 const doc=makeDocument(Array.from({length:MAX_PAGES+1},(_,i)=>({page:i+1,text:'A page of text.'})));assert.equal(doc.passages.length,MAX_PAGES);assert.equal(doc.truncated,true);
 const huge=makeDocument([{text:'x '.repeat(MAX_CHARS)}]);assert.equal(huge.chars,MAX_CHARS);assert.equal(huge.truncated,true);
 assert.match(csvRows([['=1+1','"quote"','normal'],['  @SUM(1)','+cmd','-1']]),/^"'=1\+1","""quote""","normal"\r\n"'  @SUM/);
});
function pdfFixture(){
 const stream='BT /F1 12 Tf 40 700 Td (Plants use sunlight for photosynthesis.) Tj ET';
 const obj=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let txt='%PDF-1.4\n',offsets=[0];obj.forEach((o,i)=>{offsets.push(txt.length);txt+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const xref=txt.length;
 txt+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new Uint8Array(Buffer.from(txt));
}
test('real PDF.js extracts a real PDF text page with local assets',async()=>{
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');const task=pdfjs.getDocument({data:pdfFixture(),isEvalSupported:false,standardFontDataUrl:new URL('../node_modules/pdfjs-dist/standard_fonts/',import.meta.url).href});
 try{const pdf=await task.promise;assert.equal(pdf.numPages,1);const content=await (await pdf.getPage(1)).getTextContent();const text=content.items.map(x=>x.str||'').join(' ');assert.match(text,/Plants use sunlight/);assert.equal(findPassages(makeDocument([{page:1,text}]),'photosynthesis')[0].locator,'Page 1');}finally{await task.destroy();}
});
test('gateway preferences and institutional routing remain independent',async(t)=>{
 const {POST}=await import('../api/gateway.mjs');const req=new Request('https://example.test/api/gateway?__p=ask',{method:'POST',headers:chatHeaders(t),body:JSON.stringify({messages:[{role:'user',content:'Explain fractions'}],learning:{level:'primary',language:'filipino'}})});
 const r=await POST(req);assert.equal(r.status,200);const j=await r.json();assert.match(j.reply,/Ang fraction/);assert.equal(j.learning.level,'primary');
 assert.equal(prepare({text:'What time is the library open?',learning:{level:'primary',language:'filipino'}}).intent.type,'library_info');
});
