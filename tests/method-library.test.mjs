import test from 'node:test';
import assert from 'node:assert/strict';
import {METHODS,REFS,methodCard,renderMethodCard,methodReferences,buildQuestionnaire,buildInterviewGuide,buildRubric,buildChecklist,buildInstrument} from '../lib/pipeline/method-library.mjs';

test('every curated reference has an APA-style text, a year, an in-text form and a DOI link when it has a DOI',()=>{
  for(const [k,r] of Object.entries(REFS)){
    assert.match(r.text,/\(\d{4}\)\./,k);assert.match(r.intext,/^\(.+, \d{4}\)$/,k);
    if(r.doi){assert.match(r.doi,/^10\.\d{4,9}\/\S+$/,k);assert.equal(r.url,'https://doi.org/'+r.doi,k);assert.ok(r.text.includes(r.url),k);}
  }
});
test('every card cites only references that exist, and its text only uses in-text citations of its own references',()=>{
  for(const m of METHODS){
    assert.ok(m.rrl.every(k=>REFS[k]),m.id);
    const body=renderMethodCard(m,{shape:'what',wantsRRL:true,wantsExamples:true});
    const cited=[...body.matchAll(/\(([A-Z][^()]*?, \d{4})\)/g)].flatMap(x=>x[1].split('; '));
    const allowed=new Set(m.rrl.map(k=>REFS[k].intext.slice(1,-1)));
    for(const c of cited)assert.ok(allowed.has(c)||[...Object.values(REFS)].some(r=>r.intext==='('+c+')'),m.id+' cites '+c);
    assert.ok(cited.some(c=>allowed.has(c)),m.id+' has no citation to its own references');
  }
});
test('method questions match the right card',()=>{
  const want={'What are the types of questionnaires?':'questionnaire-types','What are the types of interviews in qualitative research?':'interview-types','Likert scale examples':'likert-scale','How do I validate a questionnaire?':'validity-reliability','Cronbach alpha acceptable value':'validity-reliability',"Explain slovin's formula":'slovin','Sampling techniques list with examples':'sampling','Difference between qualitative and quantitative research':'qual-quant','What is a literature review?':'rrl-writing','How do I make a questionnaire?':'questionnaire-design','Explain thematic analysis':'thematic-analysis'};
  for(const [q,id] of Object.entries(want))assert.equal(methodCard(q)?.id,id,q);
  for(const q of ['What is photosynthesis?','Who discovered penicillin?','Why is the sky blue?'])assert.equal(methodCard(q),null,q);
});
test("Slovin's worked example is arithmetically right",()=>{
  const body=renderMethodCard(methodCard('slovin'));
  assert.equal(Math.round(1200/(1+1200*0.05**2)),300);assert.match(body,/\*\*300\*\*/);
  assert.equal(Math.round(500/(1+500*0.05**2)),222);assert.equal(Math.round(2000/(1+2000*0.05**2)),333);
});
test('the Likert interpretation table divides 1–5 into five equal intervals',()=>{
  const body=renderMethodCard(methodCard('Likert scale'),{shape:'what'});
  for(const r of ['4.21 – 5.00','3.41 – 4.20','2.61 – 3.40','1.81 – 2.60','1.00 – 1.80'])assert.ok(body.includes(r));
});
test('a requested form changes the rendering',()=>{
  const ex=renderMethodCard(methodCard('Likert scale examples'),{shape:'examples',count:2});
  assert.match(ex,/## Examples\n1\. .*\n2\. /);assert.doesNotMatch(ex,/## Examples\n1\. .*\n2\. .*\n3\. /);
  assert.match(renderMethodCard(methodCard('interview types'),{shape:'comparison'}),/## Comparison\n\| Type \|/);
});
test('questionnaire builder produces parts, numbered Likert items, interpretation and pre-use checks',()=>{
  const q=buildQuestionnaire('Make a questionnaire about reading habits of Grade 6 students');
  assert.match(q.reply,/Part I\. Respondent profile/);assert.match(q.reply,/Part II\. Reading habits/);assert.match(q.reply,/Part III\. Open-ended/);
  assert.equal(q.items,16);assert.match(q.reply,/4\.21 – 5\.00 \| Strongly Agree/);assert.match(q.reply,/Cronbach/);assert.match(q.reply,/Data Privacy Act of 2012/);
  assert.match(q.reply,/among Grade 6 students/);assert.ok(q.references.length>=3);
  assert.ok(buildQuestionnaire('Create a survey about teachers use of AI tools').items>=12);
  assert.match(buildQuestionnaire('Questionnaire on bullying in school').reply,/anonymous/);
});
test('Filipino requests get a Filipino reading-habits questionnaire',()=>{
  const q=buildQuestionnaire('Gawa ka ng questionnaire tungkol sa pagbabasa');
  assert.match(q.reply,/Talatanungan/);assert.match(q.reply,/Lubos na Sumasang-ayon/);assert.equal(q.items,16);
});
test('interview builder separates a job interview from a research interview',()=>{
  const job=buildInterviewGuide('Give me interview questions for a librarian applicant');
  assert.equal(job.job,true);assert.match(job.reply,/Dewey Decimal/);assert.match(job.reply,/Listen for/);assert.match(job.reply,/Avoid questions about age, marital/);
  const research=buildInterviewGuide('Make a semi-structured interview guide on online learning for teachers');
  assert.equal(research.job,undefined);assert.match(research.reply,/Probes you can use/);assert.match(research.reply,/informed consent/);assert.match(research.reply,/online learning\b/);assert.doesNotMatch(research.reply,/online learning for teachers\?/);
  assert.match(buildInterviewGuide('structured interview schedule on library use for pupils').reply,/same order and wording/);
});
test('rubric and checklist builders return tables',()=>{
  assert.match(buildRubric('Make a rubric for an essay').reply,/Evidence and sources/);
  assert.match(buildRubric('Make a rubric for a science project').reply,/Use of resources/);
  assert.match(buildChecklist('Make an observation checklist for group work').reply,/\| # \| Behavior \|/);
  assert.equal(buildInstrument('quiz','make a quiz'),null);
});
test('methodReferences exposes id, text, in-text and url',()=>{
  for(const r of methodReferences(methodCard('Likert scale')))assert.ok(r.id&&r.text&&r.intext);
});
