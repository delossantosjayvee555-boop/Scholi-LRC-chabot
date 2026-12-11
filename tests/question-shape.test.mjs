import test from 'node:test';
import assert from 'node:assert/strict';
import {detectShape,requestedCount,subjectOf,shapeInstruction,SHAPES} from '../lib/pipeline/question-shape.mjs';
const hist=[{role:'user',content:'What is climate change?'}];
const cases=[
["What is photosynthesis?","definition"],["Who discovered penicillin?","who"],["When did the EDSA People Power Revolution happen?","when"],
["Where is the Chocolate Hills located?","where"],["Why is the sky blue?","why"],["How does a vaccine work?","how"],["Which planet is the largest?","which"],
["Is the Earth flat?","yes_no"],["Can plants grow without sunlight?","yes_no"],["Does exercise improve memory?","yes_no"],
["List the types of volcanoes","list"],["List 5 examples of renewable energy","list"],["Give me examples of metaphors","examples"],["Enumerate the parts of a cell","list"],["Name the seven continents","list"],
["Compare mitosis and meiosis","comparison"],["Difference between qualitative and quantitative research","comparison"],
["Pros and cons of social media for students","pros_cons"],["Advantages and disadvantages of online learning","pros_cons"],
["What if the moon disappeared?","scenario"],["Suppose a student is being bullied, what should the teacher do?","scenario"],
["Situation: a patron returns a damaged book. What should a librarian do?","scenario"],
["Give me interview questions for a librarian applicant","instrument"],["Make a questionnaire about reading habits of Grade 6 students","instrument"],
["Sample survey questions on library satisfaction","instrument"],["What are the types of interviews in qualitative research?","list"],
["What are the types of questionnaires?","list"],["Explain structured, semi-structured and unstructured interviews","what"],
["Likert scale examples","examples"],["True or false: Whales are fish","true_false"],["Multiple choice: Which is a mammal? a) shark b) dolphin c) trout","multiple_choice"],
["Summarize the causes of World War I","summary"],["Timeline of Philippine independence","timeline"],["Steps in the scientific method","steps"],
["How to write a thesis statement","steps"],["Tell me more","details"],["Additional details on climate change","details"],
["Elaborate on the greenhouse effect with RRL","details"],["Explain climate change with supporting studies and a table","what"],
["Synthesize the literature on reading comprehension and academic performance","synthesis"],
["Related literature on the effect of reading habits on academic achievement in the Philippines","synthesis"],
["What do you think about AI in schools?","opinion"],["How many bones are in the human body?","quantity"],["What percentage of the Earth is water?","quantity"],
["Ano ang photosynthesis?","definition"],["Bakit mahalaga ang pagbabasa?","why"],["Magbigay ng halimbawa ng pandiwa","examples"],["Ano ang pagkakaiba ng sanaysay at talumpati?","comparison"],
["Compare Dewey Decimal and Library of Congress Classification in a table","comparison"],["Sampling techniques list with examples","list"],
["Which is better, Python or Java for beginners?","comparison"],["Is it safe to drink coffee every day?","yes_no"],["Totoo ba na flat ang mundo?","yes_no"],
["Gawa ka ng questionnaire tungkol sa pagbabasa","instrument"],["Make a rubric for an essay","instrument"],["What is a questionnaire?","definition"],
["How do I validate a questionnaire?","steps"],["Narrate the life of Jose Rizal briefly","what"],["What are the five Ws?","list"],
["What are the advantages of reading?","list"],["History of the Dewey Decimal System","timeline"],["What does research say about sleep and grades?","synthesis"],
["Paano kung walang internet sa library?","scenario"],["Is a tomato a fruit or a vegetable?","yes_no"],
];
test('answer shape is detected for questionnaire, interview and everyday question types (English, Filipino, Taglish)',()=>{
  const bad=[];
  for(const [q,exp] of cases){const r=detectShape(q,/tell me more|additional details on|elaborate/i.test(q)?hist:[]);if(r.shape!==exp)bad.push(q+' -> '+r.shape+' (expected '+exp+')');}
  assert.deepEqual(bad,[]);
});
test('every detected shape is a declared shape',()=>{for(const [q] of cases)assert.ok(SHAPES.includes(detectShape(q).shape),q);});
test('requested counts and subjects are extracted without the request scaffolding',()=>{
  assert.equal(requestedCount('List 5 examples of renewable energy'),5);
  assert.equal(requestedCount('Give three ways to save water'),3);
  assert.equal(requestedCount('What is photosynthesis?'),0);
  assert.equal(subjectOf('Pros and cons of social media for students'),'social media for students');
  assert.equal(subjectOf('Explain climate change with supporting studies and a table'),'climate change');
  assert.equal(subjectOf('Elaborate on the greenhouse effect with RRL'),'greenhouse effect');
  assert.equal(subjectOf('Synthesize the literature on reading habits and academic achievement'),'reading habits and academic achievement');
});
test('secondary requests (table, examples, RRL, details) are kept beside the main shape',()=>{
  const s=detectShape('Elaborate on the greenhouse effect with RRL and a table');
  assert.ok(s.secondary.includes('synthesis')&&s.secondary.includes('table')&&s.secondary.includes('details'));
  assert.equal(detectShape('What are the types of questionnaires? Give examples').secondary.includes('examples'),true);
});
test('a model prompt gets an instruction that matches the requested form',()=>{
  assert.match(shapeInstruction(detectShape('List 5 examples of renewable energy')),/exactly 5 items/);
  assert.match(shapeInstruction(detectShape('Compare mitosis and meiosis')),/table/);
  assert.match(shapeInstruction(detectShape('Is the Earth flat?')),/YES\/NO/);
  assert.match(shapeInstruction(detectShape('Suppose a student is being bullied, what should the teacher do?')),/responsible adult/);
  assert.equal(shapeInstruction(detectShape('Why is the sky blue?')),'');
});
