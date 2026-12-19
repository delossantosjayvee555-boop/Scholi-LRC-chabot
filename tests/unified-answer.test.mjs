import {chatHeaders} from './chat-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,answerQuestion,selectEvidence,checkClaims} from '../lib/pipeline/answer.mjs';
import {normalizeLicense,isAllowed} from '../lib/images/license.mjs';

test('curriculum intent separate from catalog and history',()=>{
 assert.equal(prepare({text:'What is photosynthesis?'}).intent.type,'definition');
 assert.equal(prepare({text:'What is an ISBN?'}).intent.type,'explanation');
 assert.equal(prepare({text:'Find books about dinosaurs'}).intent.type,'catalog');
 assert.equal(prepare({text:'What are your library hours?'}).intent.type,'library_info');
 const p=prepare({text:'Can you show me a diagram?',history:[{role:'user',content:'What is photosynthesis?'}]});assert.match(p.resolved.topic,/photosynthesis/);
 assert.equal(p.visual.topicId,'photosynthesis');
});
test('free curated lessons and DDC do not go to legacy catalog',async()=>{
 const dd=await answerQuestion({text:'What are the ten main classes of Dewey Decimal Classification?'});
 assert.match(dd.reply,/000/);assert.match(dd.reply,/900/);
 const h=await answerQuestion({text:'Explain human evolution'});
 assert.match(h.reply,/common ancestor/);assert.match(h.reply,/300,000/);assert.ok(h.consulted.length);
 const r=await answerQuestion({text:'Explain the Philippine Revolution'});
 assert.match(r.reply,/1896/);assert.match(r.reply,/June 12, 1898/);
 const p=await answerQuestion({text:'What is photosynthesis?'});
 assert.match(p.reply,/chloroplast/);
});
test('campus answers use scoped callbacks only',async()=>{
 const c=await answerQuestion({text:'Do you have books about plants?'},{catalogSearch:async()=>[{title:'Plants'}],ai:()=>{throw Error('Do not call AI');}});
 assert.equal(c.books[0].title,'Plants');
 const d=await answerQuestion({text:'What are your library hours?'},{schoolSearch:async()=>[{title:'Hours',content:'7 AM to 4 PM'}]});assert.match(d.reply,/7 AM/);
});
test('unknown or invented citations are dropped; real retrieved phrase linked',async()=>{
 const src={id:'S1',type:'wikipedia',provider:'Wikipedia',title:'Photosynthesis',url:'https://en.wikipedia.org/wiki/Photosynthesis',text:'Plants use sunlight and carbon dioxide to produce sugar.',date:{year:2025,month:1,day:1}};
 const a=await answerQuestion({text:'What is photosynthesis?'},{useClassroom:false,retrieveFn:async()=>({sources:[src]}),ai:async()=>JSON.stringify({claims:[{text:'Plants use sunlight to produce sugar.',source:'S1',quote:'Plants use sunlight and carbon dioxide to produce sugar.'},{text:'Invented claim',source:'S2',quote:'fictitious claim'}]})});
 assert.equal(a.references.length,1);assert.doesNotMatch(a.reply,/Unverified|Invented claim/i);assert.equal(a.claims.length,1);assert.equal(a.claims[0].source,'S1');
 assert.equal(checkClaims([{text:'unsupported',source:'S1',quote:'invented words do not appear here'}],[src])[0].source,null);
});
test('license excludes unversioned CC BY, misleading URL, NC, ND and NASA guidelines alone',()=>{
 assert.equal(normalizeLicense('CC BY'),null);
 assert.equal(normalizeLicense('https://bad.example/creativecommons.org/licenses/by/4.0'),null);
 assert.equal(normalizeLicense('NASA media usage guidelines'),null);
 assert.equal(isAllowed(normalizeLicense('CC BY-NC 4.0'),{allowNc:false}),false);
 assert.equal(isAllowed(normalizeLicense('CC BY-ND 4.0'),{allowNc:false}),false);
 assert.equal(normalizeLicense('https://creativecommons.org/licenses/by-sa/4.0/').url,'https://creativecommons.org/licenses/by-sa/4.0/');
});
test('new gateway endpoint answers curriculum without legacy bundle',async(t)=>{
 const {POST}=await import('../api/gateway.mjs');
 const r=await POST(new Request('https://example.test/api/gateway?__p=ask',{method:'POST',headers:chatHeaders(t),body:JSON.stringify({messages:[{role:'user',content:'What is photosynthesis?'}]})}));
 assert.equal(r.status,200);const j=await r.json();assert.match(j.reply,/chloroplast/);
});

test('live regression: natural opening and closing questions route to institutional data',async()=>{
 for (const text of ['What time is the library open?','When does the library close?','What time will your library open?','When do you open?']) {
  assert.equal(prepare({text}).intent.type,'library_info',text);
  const a=await answerQuestion({text},{schoolSearch:async()=>[{title:'Hours',content:'7 AM to 4:30 PM'}],ai:()=>{throw Error('Not an AI question');}});
  assert.match(a.reply,/7 AM/);
 }
});
test('live regression: all ten Dewey classes are answered with AI configured',async()=>{
 const a=await answerQuestion({text:'What are the ten main classes of the Dewey Decimal Classification system?'},{ai:()=>{throw Error('Should use curated lesson');},retrieveFn:()=>{throw Error('Should not retrieve');}});
 for(let i=0;i<10;i++)assert.match(a.reply,new RegExp('(?:^|\\n)'+i+'00 —'));
 assert.match(a.references[0].text,/OCLC/);
});
test('live regression: visual-answer text does not negate the visual pipeline',async()=>{
 const a=await answerQuestion({text:'Explain photosynthesis and show me a labeled diagram.'},{useClassroom:false,retrieveFn:async()=>({sources:[{id:'S1',type:'wikipedia',title:'Photosynthesis',url:'https://en.wikipedia.org/wiki/Photosynthesis',text:'Plants use light energy to make sugars.'}]}),ai:async()=>JSON.stringify({claims:[{text:'Plants use light energy to make sugars.',source:'S1',quote:'Plants use light energy to make sugars.'},{text:"I'm just a chatbot, so I can't draw or show pictures."}]})});
 assert.match(a.reply,/Plants use light/);assert.doesNotMatch(a.reply,/can't draw/);
});

test('live regression: named science topic switches away from previous library question',async()=>{
 const history=[{role:'user',content:'What time is the library open?'},{role:'assistant',content:'7 AM'}];
 const text='Explain photosynthesis and show me a labeled diagram.';
 const p=prepare({text,history});
 assert.equal(p.resolved.resolved,false);assert.equal(p.intent.type,'visual');assert.equal(p.visual.topicId,'photosynthesis');
 const a=await answerQuestion({text,history});
 assert.match(a.reply,/chloroplast/);
 const next=prepare({text:'Can you show me a diagram?',history:[{role:'user',content:text},{role:'assistant',content:'Plants make sugars.'}]});
 assert.equal(next.resolved.resolved,true);assert.equal(next.visual.topicId,'photosynthesis');
});

test('source-based classroom answers cite authoritative educational readings',async()=>{
 for(const [question,domain] of [['What is photosynthesis?','openstax.org'],['Explain the water cycle','usgs.gov'],['Describe the solar system','nasa.gov'],['Explain a plant cell','openstax.org']]){
  const a=await answerQuestion({text:question},{retrieveFn:async()=>({sources:[]}),ai:()=>{throw Error('Should use reviewed source notes')}});
  assert.match(a.references[0].url,new RegExp(domain));assert.equal(a.references[0].kind,'educational');
 }
});
test('citation evidence rejects unrelated academic paper and conflicting claims',()=>{
 const src={id:'S1',title:'Photosynthesis',text:'Plants use sunlight to produce sugar. Plants release oxygen.',url:'https://example.org/photo',type:'wikipedia'};
 const other={id:'S2',title:'Quantum gravity',text:'Black holes and gravitational waves',url:'https://example.org/paper',doi:'10.1234/test',type:'article'};
 assert.deepEqual(selectEvidence([other,src],'Explain photosynthesis and show me a diagram').map(s=>s.id),['S1']);
 for(const text of ['Plants use sunlight to produce 100 sugar.','Plants do not use sunlight to produce sugar.','Dinosaurs lived in ancient oceans.']){
  assert.equal(checkClaims([{text,source:'S1',quote:'Plants use sunlight to produce sugar.'}],[src])[0].source,null);
 }
});

test('simple follow-up genuinely shortens the classroom explanation',async()=>{
 const text='Explain the water cycle and show me a labeled diagram.';
 const first=await answerQuestion({text});
 const next=await answerQuestion({text:'Explain that in simpler terms.',history:[{role:'user',content:text},{role:'assistant',content:first.reply}]});
 assert.ok(next.reply.length<first.reply.length);assert.match(next.reply,/Rain falls/);assert.equal(next.references[0].url,first.references[0].url);
});
