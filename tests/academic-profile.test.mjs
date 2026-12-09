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
 assert.equal(calls,1);assert.ok(r.references.length);assert.match(r.reply,/No additional sufficiently relevant passages/);assert.match(r.reply,/study methods/);
});
test('faculty, graduate, and secondary activities differ without model or fabricated claims',async()=>{
 for(const level of ['faculty','doctoral','junior-high','senior-high']){
  const r=await answerQuestion({text:'Explain photosynthesis',learning:{level,approach:'visual'}},{autoLocal:true,retrieveFn:async()=>({sources:[],failed:[]})});
  assert.ok(r.references.length);assert.ok(r.reply.includes(academicProfiles[level].prompt));assert.match(r.reply,/Sketch relationships/);
 }
});
