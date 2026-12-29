// Network smoke test for the live public pages. No AI key or private data.
import {checkAnswer} from '../lib/post-references.mjs';
import assert from 'node:assert/strict';
const cases=[
 ['Who is the father of economics?', 'Adam Smith is commonly called the father of modern economics.',/Adam Smith.*father of modern economics/i],
 ['Who is the father of economics? What did he write?', 'Adam Smith wrote "The Wealth of Nations" in 1776, a book that is considered a foundational text of modern economics.',/wealth of nations was written by .*adam smith/i],
 ['In one sentence, how did photosynthesis change the atmosphere of early Earth?', 'Photosynthesis in early cyanobacteria gradually released oxygen as a by-product, and over hundreds of millions of years that oxygen built up in the atmosphere — the Great Oxidation Event, roughly 2.4 billion years ago — transforming it from an oxygen-poor mix into the oxygen-rich air that later supported complex life.',/photosynthesis .*oxygen gas: cyanobacteria/i]
];
await Promise.all(cases.map(async ([question,statement,pattern])=>{
 const data=await checkAnswer({question,statements:[statement]},{
  library:async()=>[],
  ai:async(_,payload)=>{
   const {sources}=JSON.parse(payload);
   const citations=sources.flatMap(({id,sentences})=>sentences.filter(s=>pattern.test(s.sentence)).map(s=>({n:1,source:id,sentence:s.n})));
   return JSON.stringify({citations});
  }
 });
 assert.match(data.citations[0][0]?.quote||'',pattern,question);
 console.log(question,data.references[0].url);
}));
