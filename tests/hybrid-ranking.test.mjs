import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSearchQuery,bm25Scores,philippineBoost} from '../lib/research/hybrid-ranking.mjs';
import {searchPlan,selectEvidence,answerQuestion} from '../lib/pipeline/answer.mjs';
test('controlled typo repair and bilingual aliases preserve unknown names',()=>{
 assert.equal(normalizeSearchQuery('What is photosyntheis?'),'What is photosynthesis?');
 assert.equal(normalizeSearchQuery('Ano ang siklo ng tubig?'),'water cycle?');
 assert.deepEqual(searchPlan('Pagkakaiba ng mitosis at meiosis').topics,['mitosis','meiosis','mitosis meiosis']);
 assert.equal(normalizeSearchQuery('Research at Ateneo on Zorblax'),'Research at Ateneo on Zorblax');
});
test('BM25 rewards specific matching titles over noisy abstracts',()=>{
 const docs=[{title:'Reading fluency',text:'reading fluency and speech'},{title:'General education',text:'reading '+ 'background '.repeat(100)},{title:'Geology',text:'rocks'}];
 const scores=bm25Scores(docs,['reading','fluency']);assert.equal(scores[0],1);assert.ok(scores[1]<scores[0]);assert.equal(scores[2],0);
});
test('Philippine metadata preference is query-specific, not inferred from author surnames',()=>{
 assert.equal(philippineBoost({countryCode:'PH'},'Philippine literacy'),.06);
 assert.equal(philippineBoost({authors:[{family:'Santos'}]},'Philippine literacy'),0);
 assert.equal(philippineBoost({countryCode:'PH'},'literacy'),0);
});
test('metadata-only, irrelevant, insecure and explicitly retracted records cannot enter evidence',()=>{
 const base={type:'article',provider:'Crossref',url:'https://example.org/source',title:'Reading fluency',text:'Reading fluency means accurate reading.'};
 const results=selectEvidence([{...base,id:'good'},{...base,id:'retracted',retractionStatus:'retracted'},{...base,id:'metadata',text:''},{...base,id:'unrelated',title:'Rocks',text:'Rocks and stones.'},{...base,id:'unsafe',url:'http://example.org'}],'reading fluency');
 assert.deepEqual(results.map(x=>x.id),['good']);
});
test('typo query retrieves a real cited excerpt without generative AI',async()=>{
 const source={id:'S1',type:'educational',provider:'OpenStax',title:'Photosynthesis',url:'https://openstax.org/books/biology-2e/pages/8-1-overview-of-photosynthesis',text:'Photosynthesis converts light energy into chemical energy stored in sugars. Photosynthesis occurs in plants and algae.'};
 const result=await answerQuestion({text:'What is photosyntheis?'},{useClassroom:false,retrieveFn:async plan=>{assert.equal(plan.scholar,'photosynthesis');return {sources:[source],failed:[]};}});
 assert.match(result.reply,/Photosynthesis/);assert.equal(result.references[0].id,'S1');
});
test('query-only BM25 frequency storage preserves the original scoring formula',()=>{
 const docs=Array.from({length:80},(_,i)=>({title:i%3?'reading fluency':'different words',text:('reading '.repeat(i%7))+'fluency '+('noise '.repeat(i%11))}));
 const terms=['reading','fluency','absent'];const toks=s=>s.toLowerCase().match(/[a-z0-9]+/g)||[];
 const lists=docs.map(d=>[...toks(d.title),...toks(d.title),...toks(d.title),...toks(d.text)]),avg=lists.reduce((s,a)=>s+a.length,0)/lists.length;
 const raw=lists.map(list=>terms.reduce((s,t)=>{const tf=list.filter(w=>w===t).length,df=lists.filter(l=>l.includes(t)).length;if(!tf)return s;return s+Math.log(1+(lists.length-df+.5)/(df+.5))*(tf*2.2)/(tf+1.2*(.25+.75*list.length/avg));},0));
 const max=Math.max(...raw);assert.deepEqual(bm25Scores(docs,terms),raw.map(x=>x/max));
});
test('bounded preferred list preserves provider ordering and educational priority',()=>{
 const base={title:'Reading literacy',text:'Reading literacy is a skill.',url:'https://example.org',type:'article',isOpenAccess:true};
 const docs=Array.from({length:40},(_,i)=>({...base,id:'p'+i,provider:'Provider '+(i%4)}));
 docs.push({...base,id:'intro',type:'educational',provider:'Textbook'});
 const found=selectEvidence(docs,'reading literacy');
 assert.equal(found[0].id,'intro');assert.deepEqual(found.slice(1,5).map(r=>r.id),['p0','p1','p2','p3']);assert.equal(found.length,9);
});
