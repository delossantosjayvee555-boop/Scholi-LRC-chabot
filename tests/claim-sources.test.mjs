import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedSources} from '../lib/knowledge/reviewed-pages.mjs';
import {checkAnswer} from '../lib/post-references.mjs';

const cases=[
 ['Who is the father of economics?', 'Adam Smith is commonly called the father of modern economics.', 'Adam Smith, the 18th-century British economist widely hailed as the father of modern economics.', 'Adam Smith is commonly called the father of modern economics.'],
 ['What did he write?', 'Adam Smith wrote "The Wealth of Nations" in 1776, a book that is considered a foundational text of modern economics.', 'The Wealth of Nations was written by the eighteenth-century Scotsman Adam Smith, the “father of modern economics.”','Adam Smith wrote "The Wealth of Nations"'],
 ['How did photosynthesis change the atmosphere?', 'Photosynthesis in early cyanobacteria gradually released oxygen as a by-product, and over hundreds of millions of years that oxygen built up in the atmosphere.', 'Cyanobacteria perform photosynthesis that splits water and results in oxygen gas.', 'Photosynthesis in early cyanobacteria gradually released oxygen']
];
for(const [question,claim,quote,checked] of cases)test('bind only supported words for '+question,async()=>{
 const r=await checkAnswer({question,statements:[claim]},{
  library:async()=>[],web:async()=>[{title:'Retrieved title',url:'https://example.edu/article',type:'educational',authors:[],text:quote}],
  ai:async(_,input)=>{
   const {sources,claims}=JSON.parse(input);
   assert.equal(claims[0].claim,checked);
   assert.equal(sources[0].sentences[0].sentence,quote);
   return JSON.stringify({citations:[{n:1,source:'S1',sentence:1,quote:'Invented text',title:'Invented title'}]});
  }
 });
 assert.equal(r.citations[0][0]?.quote,quote);
 assert.equal(r.citations[0][0].claim,checked);
 assert.equal(r.references[0].record.title,'Retrieved title');
});
test('fixed reviewed destinations, no redirects, no script content or user-controlled URLs',async()=>{
 const seen=[];
 const results=await reviewedSources('Adam Smith https://example.org/',async(url,opts)=>{
  seen.push(new URL(url).hostname);
  assert.equal(opts.redirect,'error');
  return new Response('<title>School &amp; Economics</title><script><p>Do not include this script text.</p></script><p>Retrieved body of the school article.</p>',{headers:{'content-type':'text/html'}});
 });
 assert.deepEqual(seen.sort(),['civics.asu.edu','research.open.ac.uk']);
 assert.equal(results[0].title,'School & Economics');
 assert.equal(results[0].text,'Retrieved body of the school article.');
});
test('invalid evidence index and qualified claims fail closed',async()=>{
 const claim='Adam Smith did not write The Wealth of Nations in 1776.';
 const r=await checkAnswer({question:'Who?',statements:[claim]},{
  library:async()=>[],web:async()=>[{title:'Smith',type:'educational',url:'https://example.edu/1',text:cases[1][2]}],
  ai:async()=>JSON.stringify({citations:[{n:1,source:'S1',sentence:42,quote:cases[1][2]},{n:1,source:'S1',sentence:1}]})
 });
 assert.equal(r.references.length,0);
});

test('anonymous image posts cannot consume the shared generation budget',async()=>{
 const {default:images}=await import('../api/images.mjs');
 const res={setHeader(){},end(){}};
 await images({method:'POST',headers:{},body:{prompt:'Water cycle'}},res);
 assert.equal(res.statusCode,401);
});
