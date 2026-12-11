#!/usr/bin/env node
/** Offline question battery: runs ~70 questions of every form through the real pipeline with fixture sources and prints
 *  the detected shape, the answer status and the first line, so you can eyeball routing after any change.
 *      node scripts/question-battery.mjs          (no network, no API keys needed)
 */
import { answerQuestion } from '../lib/pipeline/answer.mjs';
const wiki = (id, title, text) => ({ id, type: 'wikipedia', provider: 'Wikipedia', title, url: 'https://en.wikipedia.org/w/index.php?title=' + title.replace(/ /g, '_') + '&oldid=1', date: { year: 2026, month: 1, day: 1 }, text });
const DB = [
  wiki('S1', 'Volcano', "A volcano is an opening in a planet's crust that allows hot lava, ash and gases to escape. Volcanoes are commonly classified into several types, including shield volcanoes, stratovolcanoes, cinder cones and calderas."),
  wiki('S2', 'Online learning', 'Online learning offers flexibility and wider access to education. However, online learning can create isolation and distraction among students. Reliable internet access is a challenge for many online learners.'),
];
const retrieveFn = async () => ({ sources: DB, failed: [] });
const Q = ['What is photosynthesis?', 'Who discovered penicillin?', 'List the types of volcanoes', 'Pros and cons of online learning', 'Is online learning effective?', 'What do you think about online learning?', 'Suppose a student is being bullied, what should the teacher do?', 'Make a questionnaire about reading habits of Grade 6 students', 'Give me interview questions for a librarian applicant', 'What are the types of questionnaires?', 'Explain slovin\'s formula', 'How do I validate a questionnaire?', 'Gawa ka ng questionnaire tungkol sa pagbabasa', 'Make a rubric for an essay', 'Tell me more', 'Compare Dewey Decimal and Library of Congress Classification', 'Do you have Harry Potter?', 'What time does the library open?'];
for (const q of Q) {
  const r = await answerQuestion({ text: q, history: [] }, { retrieveFn, autoLocal: true, generalKnowledge: true });
  console.log(q.padEnd(70), '|', String(r.shapeName || r.shape?.shape).padEnd(12), '|', (r.status || '').slice(0, 70).padEnd(70), '|', String(r.reply).split('\n')[0].slice(0, 70));
}
