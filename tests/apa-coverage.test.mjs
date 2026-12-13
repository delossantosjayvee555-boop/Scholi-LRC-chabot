import test from 'node:test';
import assert from 'node:assert/strict';
import {answerQuestion,prepare} from '../lib/pipeline/answer.mjs';
import {subjects} from '../lib/pipeline/academic-profile.mjs';
import {academicEvidence} from '../lib/pipeline/academic-citations.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Synthetic provider fixtures test routing and reference integrity, not live availability.
const topics=['prime number','glacier','nutrition','transformer','migration','Renaissance','alliteration','perspective','inflation','formative assessment','judicial review','indexing','intercoder agreement','cartography'];
const levels=['primary','intermediate','junior-high','senior-high','undergraduate','faculty','masters','doctoral'];
const chat={generalKnowledge:true,tutorMode:true,autoLocal:true};
for(const level of levels)for(const [i,subject] of subjects.slice(1).entries()){
  test(level+' / '+subject,async()=>{
    const title=topics[i];
    assert.ok(title);
    const url='https://example.org/'+subject;
    const source={id:'S1',type:'educational',title,authors:[{name:'Test Institute'}],year:2023,url,
      text:'The term '+title+' is a concept examined in this introductory subject guide. The chapter on '+title+' discusses its meaning and practical applications.'};
    let plan;
    const result=await answerQuestion({text:'What is '+title+'?',learning:{level,subject}},
      {...chat,retrieveFn:async p=>{plan=p;return {sources:[source],failed:[]}},
       ai:async()=> 'An unsupported generated response cannot stand in for evidence.'});
    assert.equal(result.learning.level,level);
    assert.equal(result.learning.subject,subject);
    assert.ok(plan?.scholar.includes(title.toLowerCase()));
    if(levels.indexOf(level)>=3)assert.equal(plan.includeScholarship,true);
    const ref=result.references.find(r=>r.url===url);
    assert.ok(ref, result.status);
    assert.ok(result.reply.includes(ref.intext));
    assert.ok(ref.text.includes('Test Institute')&&ref.text.includes('2023'));
  });
}
test('explicit levels are recognized and separated from the topic',()=>{
 for(const [suffix,level] of [['Grade 2','primary'],['Grade 6','intermediate'],['high school','junior-high'],['senior high school','senior-high'],['college','undergraduate'],['faculty','faculty'],["master’s",'masters'],['post grad','doctoral']]){
  const p=prepare({text:'Explain erosion for '+suffix});
  assert.equal(p.learning.level,level,suffix);
  assert.equal(p.topicText,'Explain erosion');
 }
 assert.equal(prepare({text:'Explain high school graduation rates'}).topicText,'Explain high school graduation rates');
});
test('additional academic prompts, privacy and creative exclusions',()=>{
 for(const q of ['Compare igneous and sedimentary rocks','Discuss plate tectonics','Paano nabubuo ang ulan?','How do clouds form?','Evaluate monetary policy'])
  assert.ok(academicEvidence(prepare({text:q}),false),q);
 for(const q of ['What is my student ID?','Write a poem about clouds','What is my address?'])
  assert.equal(academicEvidence(prepare({text:q}),false),false);
});
test('outage and retracted evidence never create references',async()=>{
 for(const sources of [[],[{id:'X',retracted:true,title:'Glacier',type:'educational',url:'https://example.org',text:'A glacier is a mass of ice that moves under its own weight.'}]]){
  const result=await answerQuestion({text:'What is a glacier?'},{...chat,retrieveFn:async()=>({sources,failed:['test provider']})});
  assert.equal(result.references.length,0);
 }
});
test('offline reviewed lessons display author and year in the answer',()=>{
 const window={};
 for(const file of ['scholi-offline-lessons','scholi-offline'])vm.runInNewContext(readFileSync('public/'+file+'.js','utf8'),{window,document:{getElementById:()=>null}});
 for(const l of window.SCHOLI_OFFLINE_LESSONS){
  const r=window.ScholiOffline.answer(l.title,'primary');
  assert.ok(r.references[0]?.intext,l.title);
  assert.ok(r.reply.includes(r.references[0].intext));
 }
});
test('reviewed explanations carry their specific in-text marks and references',async()=>{
  for (const text of ['Why do cats purr?','How do airplanes fly?','Why does metal feel colder than wood?','Why is the sky blue?','What is irony?','What caused the Philippine Revolution?','What is opportunity cost?']){
    const r=await answerQuestion({text},{...chat,retrieveFn:async()=>({sources:[],failed:[]})});
    assert.equal(r.references[0]?.id,'TUTOR',text);
    assert.ok(r.reply.includes(r.references[0].intext));
    assert.ok(r.references[0].text.includes(r.references[0].url));
  }
});
test('scholarly records reach advanced chat even without an explicit citation request',async()=>{
  for(const level of ['senior-high','undergraduate','faculty','masters','doctoral']){
    const source={id:'S1',type:'article',title:'Retrieval practice',authors:[{family:'Example',given:'A'}],year:2022,
      journal:'Fixture Journal',url:'https://example.org/study',text:'Retrieval practice improves later recall when students actively retrieve previously studied material.'};
    const result=await answerQuestion({text:'Explain retrieval practice',learning:{level}},
      {...chat,retrieveFn:async plan=>({sources:plan.includeScholarship?[source]:[],failed:[]})});
    assert.equal(result.references[0]?.url,source.url,level);
    assert.ok(result.reply.includes(result.references[0].intext));
  }
});
