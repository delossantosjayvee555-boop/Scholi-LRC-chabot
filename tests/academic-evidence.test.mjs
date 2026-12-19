import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {extract,studyRow,compare} from '../public/review-evidence.mjs';
import {matrixCsv} from '../public/rrl-review.mjs';
import {statistics} from '../public/research-stats.mjs';
import {review,validateReference} from '../lib/research/academic-review.mjs';
import {answerResearch} from '../lib/pipeline/research.mjs';
import {buildFramework,deepResearch} from '../lib/pipeline/deep-research.mjs';
import {runTool} from '../lib/tools.mjs';
import {__test} from '../api/academic.mjs';
import '../public/scholi-basket.js';
const B=globalThis.ScholiBasket;
const study='Objective: We examined reading comprehension. Methods: We used a randomized trial. Participants: 80 students. Results: Reading comprehension improved by 2.5 points. Limitations: A small sample limits generalization.';
const other='Results: We found no significant difference in reading comprehension.';
const rows=[study,other,'We investigated reading comprehension.'].map((text,i)=>studyRow({title:'Paper '+i,text},i));

test('all fields can be traced to their source and aims alone do not imply results',()=>{
 const evidence=extract(study);
 assert.equal(Object.keys(evidence).length,5);
 for(const {start,end,quote} of Object.values(evidence))assert.equal(study.slice(start,end),quote);
 assert.match(evidence.findings.quote,/2\.5 points/);
 assert.equal(extract('We hypothesized that reading comprehension improved.').findings,undefined);
 assert.equal(extract('We aimed to test whether reading comprehension improved.').findings,undefined);
 assert.equal(rows[2].fields.findings,undefined);
});
test('direction and citations follow screened evidence and omit unsupported conclusions',()=>{
 const result=compare(rows,'reading comprehension');
 assert.equal(result.count,2);
 assert.match(result.research_gap,/R1.*R2.*nonsignificant/);
 assert.deepEqual(result.missing,['[R3]']);
 assert.equal(compare(rows.slice(1)).themes.length,0);
 assert.doesNotMatch(compare(rows.slice(1)).draft_paragraph,/R1/);
 assert.equal(compare([rows[0],studyRow({text:'Results: Music engagement increased.'},1)]).themes.length,0);
 assert.match(matrixCsv([{...rows[0],title:' =1+2'}]),/"' =1\+2"/);
});
test('review retains abstract-only methods alongside licensed findings',()=>{
 const [r]=review([{id:'R1',text:other,originalAbstract:study,evidenceLevel:'full_text'}],new Map([['R1',{text:'reference'}]])).sources;
 assert.equal(r.fields.method.origin,'Abstract');
 assert.equal(r.fields.findings.quote,other);
 assert.match(matrixCsv([r]),/Full-text passage 1–/);
});
test('RRL path uses selected sources and reports a partial outage',async()=>{
 const report=await answerResearch({review:true,query:'reading comprehension',terms:['reading','comprehension'],philippine:true,synthesis:true,from:2020,to:2025},{
  discover:async(q,p)=>({failed:['ERIC'],records:p.philippine?[study,other].map((text,i)=>({title:q+' '+i,text,authors:[{family:'Santos',given:'A'}],year:2024,doi:'10.1234/x'+i,type:'article',provider:'OpenAlex'})):[]})
 });
 assert.equal(report.coverage,2);
 assert.match(report.sources[0].apa7,/Santos/);
 assert.deepEqual(report.failed,['ERIC']);
});
test('APA checks identifiers, calendar dates, authors and page order',()=>{
 const invalid=validateReference({doi:'bad',date:'2023-02-29',pages:'8–1',authors:['1234']},__test.apaReference);
 assert.match(invalid.warning,/author.*date.*DOI.*reversed/);
 assert.equal(invalid.metadata.year,null);
 const ok=validateReference({doi:'https://doi.org/10.1234/X',date:'2024-02-29',authors:[{family:'Cruz'}]},__test.apaReference);
 assert.equal(ok.metadata.doi,'10.1234/x');
 assert.equal(ok.metadata.year,2024);
});
test('matrix and quality review work without paid AI',async()=>{
 const {row}=await runTool('matrix',{text:study});
 assert.match(row.participants,/80 students/);
 assert.match(row.limitations,/small sample/);
 const report=await runTool('evaluate',{text:study.repeat(3)});
 assert.ok(report.local);
 assert.match(report.criteria.find(c=>c.name==='Evidence quality').quote,/2\.5/);
});
test('theoretical framework links supplied constructs to the topic',async()=>{
 const f=await buildFramework('Reading habits',{theory:'Social learning',constructs:'Modeling, observation'});
 assert.equal(f.nodes.length,4);
 assert.equal(f.edges.length,4);
 assert.ok(f.nodes.every(n=>n.id));
});
test('deep research issues distinct searches and handles a failed strand',async()=>{
 const searches=[];
 const result=await deepResearch('reading comprehension',{web:{},retrieveFn:async plan=>{
  searches.push(plan.scholar);
  if(searches.length===2)throw Error('offline');
  return {sources:[{id:'S1',title:'Reading comprehension',url:'https://example.org',text:study,type:'article'}]};
 }});
 assert.equal(new Set(searches).size,2);
 assert.ok(result.failed.length);
 assert.match(result.reply,/2\.5 points/);
});
test('basket matches DOI aliases and ignores tracking parameters',()=>{
 assert.equal(B.keyOf({doi:'doi: 10.1234/X'}),B.keyOf({url:'https://doi.org/10.1234/x'}));
 assert.equal(B.keyOf({url:'https://example.org/p?utm_source=x'}),B.keyOf({url:'https://example.org/p'}));
});
test('descriptive statistics and Pearson r use paired data and sample SD',()=>{
 const {x,r}=statistics('1, 2, 3, 4, 5','5 4 3 2 1');
 assert.equal(x.mean,3);assert.equal(x.median,3);assert.equal(x.sd,Math.sqrt(2.5));
 assert.ok(Math.abs(r+1)<1e-12);
 assert.equal(statistics('1 2 5 8').x.median,3.5);
 for(const values of ['1,,2','1 2,','1 NaN','2','1, ,3'])assert.throws(()=>statistics(values));
 assert.throws(()=>statistics('1 2 3','1 1 1'));
 assert.throws(()=>statistics('1 2 3','1 2'));
});
test('inline scripts on toolkit entry pages parse',()=>{
 for(const page of ['academic','framework','research-toolkit']){
  const html=readFileSync(new URL('../public/'+page+'.html',import.meta.url),'utf8');
  for(const m of html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g))new Script(m[1]);
 }
});
