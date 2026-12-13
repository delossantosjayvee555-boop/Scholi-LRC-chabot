import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptMatchers } from '../lib/videolib/concepts.mjs';
import { cleanVideo, recommend, topicOf } from '../lib/videolib/core.mjs';
import { SEED_VIDEOS } from '../lib/videolib/seed.mjs';

const videos = SEED_VIDEOS.map(v => cleanVideo(v));
const questions = [
  ['Ano ang siklo ng tubig?', 'vD-ZwMjRDPU'],
  ['Why do puddles disappear in the sun?', 'vD-ZwMjRDPU'],
  ['How does water reach our faucets?', 'cGi4PugN4qY'],
  ['What are action words?', 'Mme3TG_5IG8'],
  ['What do we call equal parts of a whole?', 'I1u3pM9g9o8'],
  ['How can I repeat instructions in a program?', 'd7e48cYq7uc'],
  ['Aling mga planeta ang gawa sa bato?', 'joq-IUFNkrw'],
  ['How can a chart fool the reader?', 'E91bGT9BjYk'],
  ['Paano magsimula ng maliit na negosyo?', 'KWIbMwV1O14'],
  ['How can neighbors help each other?', '7PDsjaIZmpI'],
  ['How do I save my allowance?', 'Rd1ziaGYhTw'],
  ['Paano mag-ipon ng pera?', 'Rd1ziaGYhTw'],
  ['Which operation comes first, multiply or add?', 'xJBmbfs0R6M'],
  ['Which words replace nouns?', 'eKg7Fhoy7eg'],
  ['Which planets are made of gas?', 'SeC22-94PMw'],
  ['What is the value of a decimal digit?', 'KG6ILNOiMgM'],
];
for (const [question, id] of questions) {
  test(question, () => {
    for (const q of [question, topicOf(question)]) {
      assert.equal(recommend(videos, {q})[0]?.id, id);
    }
  });
}

test('semantic matches respect all eligibility filters', () => {
  const q = 'equal parts of a whole';
  for (const filter of [{grade:1}, {role:'faculty'}, {lang:'fil'}, {subject:'Science'}, {kind:'song'}]) {
    assert.deepEqual(recommend(videos,{q,...filter}), []);
  }
  for (const status of ['hidden','pending']) {
    assert.deepEqual(recommend([{...videos[0],status}],{q}), []);
  }
  assert.equal(recommend(videos,{q,grade:2})[0].stretch,true);
});

test('an exact new title wins over a related concept, even when added later', () => {
  const exact = cleanVideo({...videos[0],id:'abcdef12345',title:'Why puddles disappear'});
  assert.deepEqual(recommend([...videos,exact],{q:'Why puddles disappear'}).map(v=>v.id),[exact.id]);
});

test('browse preserves collection size and puts related lessons first', () => {
  const result = recommend(videos,{q:'siklo ng tubig',browse:true,limit:1});
  assert.equal(result.total,videos.length);
  assert.equal(result.items[0].id,'vD-ZwMjRDPU');
});

test('unrelated topics do not trigger concept expansion', () => {
  for (const q of ['life cycle of a butterfly','how do I save a file','repeat a song on piano','parts of a flower']) {
    assert.deepEqual(conceptMatchers(q),[]);
    assert.deepEqual(recommend(videos,{q}),[]);
  }
});
