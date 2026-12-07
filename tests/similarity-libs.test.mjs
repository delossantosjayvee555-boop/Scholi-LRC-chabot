import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {ratio,partialRatio,tokenSortRatio,tokenSetRatio,extract} from '../public/scholi-fuzzy.mjs';
import {MinHash,MinHashLSH,optimalParams} from '../public/scholi-minhash.mjs';
import {shingles,jaccardSimilarity,containment,alignLocal} from '../public/scholi-reuse.mjs';
import {fuzzySentenceMatches,sentenceSpans} from '../public/scholi-sentences.mjs';
import {analyzeSimilarity,similarityReport} from '../public/scholi-integrity-core.mjs';
const fx=JSON.parse(fs.readFileSync(new URL('./fixtures/parity.json',import.meta.url),'utf8'));
const SRC='Photosynthesis is the process by which green plants use sunlight to convert carbon dioxide and water into glucose and oxygen. The chloroplasts inside leaf cells contain chlorophyll which absorbs light energy for this reaction. Plants then store the glucose as starch and use it to grow throughout the year.';
const EDIT='Photosynthesis is the process through which green plants utilise sunlight in order to change carbon dioxide and water into glucose and oxygen gas. Chloroplasts found within leaf cells hold chlorophyll that absorbs light energy for such a reaction. Then plants keep the glucose as starch and use it for growing across the whole year.';
const UNREL='The Philippine archipelago consists of more than seven thousand islands that are grouped into three main island groups called Luzon, Visayas and Mindanao. Each region has its own languages, festivals and traditional foods that attract many visitors every year.';

test('RapidFuzz parity: ratio, partial_ratio, token_sort_ratio, token_set_ratio match the real library on every fixture pair',()=>{
 let n=0;for(const p of fx.pairs){
  const got={ratio:ratio(p.a,p.b),ratio_processed:ratio(p.a,p.b,{processor:true}),partial_ratio:partialRatio(p.a,p.b),partial_ratio_processed:partialRatio(p.a,p.b,{processor:true}),
   token_sort_ratio:tokenSortRatio(p.a,p.b),token_set_ratio:tokenSetRatio(p.a,p.b),token_sort_ratio_processed:tokenSortRatio(p.a,p.b,{processor:true}),token_set_ratio_processed:tokenSetRatio(p.a,p.b,{processor:true})};
  for(const k of Object.keys(got)){n++;assert.ok(Math.abs(got[k]-p[k])<1e-6,k+' differs for '+JSON.stringify(p.a)+' / '+JSON.stringify(p.b)+': js '+got[k]+' vs rapidfuzz '+p[k]);}
 }
 assert.ok(n>=130);
});
test('fuzzy scores: bounds, symmetry of ratio, extract ordering, and long input does not hang',()=>{
 assert.equal(ratio('same','same'),100);assert.equal(ratio('abc','xyz'),0);assert.equal(ratio('',''),100);assert.equal(ratio('a',''),0);
 assert.equal(ratio('kitten sitting','sitting kitten'),ratio('sitting kitten','kitten sitting'));
 const best=extract('reading comprehension',['typhoon safety','Reading comprehension skills','math'],{limit:1});assert.equal(best[0].index,1);
 const long='lorem ipsum dolor sit amet '.repeat(400);const t0=Date.now();const v=partialRatio(long,long.slice(10)+'x');assert.ok(v>90&&Date.now()-t0<3000);
});
test('Datasketch parity: LSH band/row parameters equal the real library for 15 threshold/permutation settings',()=>{
 for(const q of fx.lsh_params){const [b,r]=optimalParams(q.threshold,q.numPerm);assert.deepEqual([b,r],[q.b,q.r],JSON.stringify(q));}
});
test('MinHash: estimates Jaccard within sampling error, is deterministic, and rejects mismatched signatures',()=>{
 const A=Array.from({length:200},(_,i)=>'w'+i),B=Array.from({length:200},(_,i)=>'w'+(i+50)); // true Jaccard = 150/250 = 0.6
 const a=MinHash.from(A,256),b=MinHash.from(B,256);assert.ok(Math.abs(a.jaccard(b)-0.6)<0.12,'estimate '+a.jaccard(b));
 assert.equal(a.jaccard(MinHash.from(A,256)),1);assert.deepEqual([...MinHash.from(A,64).h],[...MinHash.from(A,64).h]);
 assert.equal(MinHash.from(A,256).jaccard(MinHash.from(Array.from({length:200},(_,i)=>'z'+i),256))<0.05,true);
 assert.throws(()=>a.jaccard(MinHash.from(A,64)));assert.throws(()=>new MinHash(1));
});
test('MinHashLSH: finds a near-duplicate among hundreds of items, skips unrelated ones, supports remove',()=>{
 const lsh=new MinHashLSH({threshold:0.5,numPerm:128});const sets=[];
 for(let k=0;k<300;k++){const s=Array.from({length:60},(_,i)=>'d'+k+'_'+i);sets.push(s);lsh.insert('doc'+k,MinHash.from(s,128));}
 const q=sets[123].slice(0,50).concat(['x1','x2','x3','x4','x5']);const hit=lsh.query(MinHash.from(q,128));
 assert.ok(hit.includes('doc123'));assert.ok(hit.length<=5,'candidates should be few, got '+hit.length);
 assert.equal(lsh.remove('doc123'),true);assert.ok(!lsh.query(MinHash.from(q,128)).includes('doc123'));assert.equal(lsh.size,299);assert.throws(()=>lsh.insert('doc1',MinHash.from(sets[1],128)));
});
test('Textreuse-style measures: Jaccard, containment (directional) and local alignment',()=>{
 const a=shingles('the cat sat on the mat today'.split(' '),3),b=shingles('the cat sat on the mat and slept'.split(' '),3);
 assert.equal(a.size,5);assert.equal(jaccardSimilarity(a,b),4/7);assert.equal(containment(a,b),0.8);assert.equal(containment(b,a),4/6);assert.equal(jaccardSimilarity(new Set(),new Set()),0);
 const al=alignLocal('x y the cat sat on the mat z'.split(' '),'q the cat sat on a mat r'.split(' '));
 assert.equal(al.matches,5);assert.deepEqual([al.aStart,al.aEnd,al.bStart,al.bEnd],[2,8,1,7]);
 assert.equal(alignLocal(['a'],['b']).score,0);assert.equal(alignLocal(new Array(3000).fill('a'),['a']).skipped,true);
});
test('sentence matcher: finds lightly edited sentences, ignores unrelated text, honours its time budget',()=>{
 const toks=(t)=>[...t.matchAll(/[\p{L}\p{N}]+/gu)].map(m=>({a:m.index,b:m.index+m[0].length,v:m[0].toLowerCase()}));
 const e=fuzzySentenceMatches(EDIT,toks(EDIT),[{text:SRC}],()=>false);assert.equal(e.matches.length,2,'two of the three edited sentences score 87.7 and 81.8; the third (75.8) is too different at the default threshold');assert.ok(e.matches.every(m=>m.score>=80));
 assert.equal(fuzzySentenceMatches(EDIT,toks(EDIT),[{text:SRC}],()=>false,{threshold:70}).matches.length,3);
 assert.equal(fuzzySentenceMatches(UNREL,toks(UNREL),[{text:SRC}],()=>false).matches.length,0);
 const cut=fuzzySentenceMatches(EDIT,toks(EDIT),[{text:SRC}],()=>false,{budgetMs:-1});assert.equal(cut.stats.truncated,true);
 assert.equal(sentenceSpans('One two. Three four!\nFive').length,3);
});
test('similarity engine: edited sentences are now reported as near matches; exact and unrelated results are unchanged',()=>{
 const off=analyzeSimilarity(EDIT,[{title:'S',text:SRC}],{fuzzy:false}),on=analyzeSimilarity(EDIT,[{title:'S',text:SRC}]);
 assert.ok(on.nearPercent>off.nearPercent+15,'fuzzy pass should add near matches ('+off.nearPercent+' -> '+on.nearPercent+')');assert.ok(on.totalPercent<=100);
 assert.equal(on.exactWords+on.nearWords,on.sources.reduce((a,s)=>a+s.matchedWords,0));
 assert.equal(analyzeSimilarity(UNREL,[{title:'S',text:SRC}]).totalPercent,0);
 const ex=analyzeSimilarity(SRC,[{title:'S',text:SRC}]);assert.equal(ex.exactPercent,100);assert.equal(ex.sources[0].containment,100);assert.equal(ex.sources[0].jaccard,100);
 assert.ok(on.sources[0].containment>0&&on.topAlignment&&on.topAlignment.matches>=10);
 assert.match(similarityReport(on,[]),/Jaccard/);assert.match(similarityReport(on,[]),/Longest aligned passage/);
});
test('similarity engine: worst-case input (60,000 characters against 15 sources) finishes within a bounded time',()=>{
 const vocab='school library student reading research book catalog learning teacher classroom resource knowledge answer question topic subject grade science history language writing paper source citation reference quality method result analysis'.split(' ');
 let seed=7;const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/2**32;
 const gen=(n)=>{const o=[];for(let i=0;i<n;i++){const s=[],L=8+Math.floor(rnd()*14);for(let j=0;j<L;j++)s.push(vocab[Math.floor(rnd()*vocab.length)]);o.push(s.join(' ')+'.');}return o.join(' ');};
 const t0=Date.now(),r=analyzeSimilarity(gen(900).slice(0,60000),Array.from({length:15},()=>({text:gen(900).slice(0,60000)})));
 assert.equal(r.status,'ok');assert.ok(Date.now()-t0<8000,'took '+(Date.now()-t0)+'ms');
});
