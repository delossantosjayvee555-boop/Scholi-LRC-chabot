import test from 'node:test';
import assert from 'node:assert/strict';
import {learningPreferences,stripLearningModifiers} from '../lib/pipeline/adaptive.mjs';
import {academicProfiles,subjects,approaches} from '../lib/pipeline/academic-profile.mjs';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
test('academic preferences accept each educational level, discipline and approach',()=>{
 for(const level of Object.keys(academicProfiles))for(const subject of subjects.slice(1))for(const approach of approaches.slice(1)){
  assert.deepEqual(learningPreferences({level,subject,approach}),{level,language:'english',subject,approach});
 }
 assert.equal(learningPreferences({},'Explain cells for Grade 10').level,'junior-high');
 assert.equal(learningPreferences({},'Explain cells for Grade 12').level,'senior-high');
 assert.equal(stripLearningModifiers('Explain cells for Grade 12'),'Explain cells');
 assert.deepEqual(learningPreferences({subject:'untrusted',approach:'invalid'}),{level:'standard',language:'english'});
});
test('graduate requests retrieve evidence without AI while preserving reviewed foundation',async()=>{
 let calls=0;
 const r=await answerQuestion({text:'Explain photosynthesis',learning:{level:'masters',subject:'natural-sciences',approach:'inquiry'}},{autoLocal:true,retrieveFn:async()=>{calls++;return {sources:[],failed:[]}}});
 assert.equal(calls,1);assert.ok(r.references.length);assert.doesNotMatch(r.reply,/Supporting literature|related literature/i);assert.match(r.reply,/study methods/);
});
test('faculty, graduate, and secondary activities differ without model or fabricated claims',async()=>{
 for(const level of ['faculty','doctoral','junior-high','senior-high']){
  const r=await answerQuestion({text:'Explain photosynthesis',learning:{level,approach:'visual'}},{autoLocal:true,retrieveFn:async()=>({sources:[],failed:[]})});
  assert.ok(r.references.length);assert.ok(r.reply.includes(academicProfiles[level].prompt));assert.match(r.reply,/Sketch relationships/);
 }
});
test('question-driven academic adaptation without selector or inferred identity',async()=>{
 const cases=[
 ['Explain fractions for Grade 2','primary'],
 ['What is erosion for Grade 5','intermediate'],
 ['Explain the periodic table','junior-high'],
 ['Explain stoichiometry','senior-high'],
 ['Explain algorithmic complexity','undergraduate'],
 ['Design a lesson plan on photosynthesis','faculty'],
 ['Explain the theoretical framework of constructivism','masters'],
 ['Critique methodological rigor in a systematic review','doctoral'],
 ['What is the universe?','standard'],
 ['What is a dog?','standard']
 ];
 const {inferAcademicLevel}=await import('../lib/pipeline/academic-profile.mjs');
 await import('../public/scholi-academic.js');
 for(const [q,expected] of cases){
  assert.equal(learningPreferences({},q).level,expected,q);
  assert.equal(globalThis.ScholiAcademic.inferAcademicLevel(q),expected,q);
  assert.equal(inferAcademicLevel(q),expected,q);
 }
});
test('homepage has no extra academic selectors and automatically bypasses the introductory fast path for advanced questions',async()=>{
 const {readFileSync}=await import('node:fs');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/id="study-(?:level|subject|approach)"/);
 assert.match(html,/ScholiAcademic\?\.inferAcademicLevel\(text\)/);
 await import('../public/scholi-home-retrieval.js');
 const home=globalThis.ScholiHomeRetrieval;
 const engine=home.create({lesson:()=>({reply:'Intro',answerStatus:'Reviewed lesson',references:[{}]}),search:async()=>({})});
 assert.equal(await engine.localResult(home.plan('Explain biochemical mechanisms'),{level:'undergraduate'}),null);
 assert.equal((await engine.localResult(home.plan('Explain biochemical mechanisms'),{level:'undergraduate',online:false})).answerStatus.includes('introductory coverage'),true);
});
