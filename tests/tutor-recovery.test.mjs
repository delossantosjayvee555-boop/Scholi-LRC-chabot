import test from 'node:test';
import assert from 'node:assert/strict';
import { passageAnswer } from '../lib/pipeline/passage-answer.mjs';
import { aiText } from '../lib/ai-text.mjs';

test('chat tries a second model after a model-specific limit and returns only final text', async t => {
  for (const k of Object.keys(process.env)) if (/^(GROQ|NVIDIA|SCHOLI_AI|OPENCHEAP|OPENAI)/.test(k)) delete process.env[k];
  process.env.NVIDIA_API_KEY = 'test';
  const models = [];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    models.push(JSON.parse(options.body).model);
    if (models.length === 1) return new Response('', {status:429});
    return Response.json({choices:[{message:{content:'<think>draft</think>Final answer'}}]});
  });
  const errors = [];
  assert.equal(await aiText('test','test',{tutor:true,onFailure:(name,status)=>errors.push([name,status])}), 'Final answer');
  assert.deepEqual(errors,[['nvidia-text',429]]);
  assert.equal(new Set(models).size, 2);
});

test('quotes relevant evidence without requiring every word in the question', () => {
  const question = 'Why do cats purr when they are happy?';
  const source = {id:'S1', title:'Purr', type:'wikipedia', url:'https://en.wikipedia.org/wiki/Purr',
    text:'Cats often purr when they feel content.'};
  const result = passageAnswer(question,[source]);
  assert.ok(result.reply.includes(source.text));
  assert.equal(result.references[0].id,'S1');
  assert.equal(passageAnswer(question,[{...source,text:'Cats have very sensitive hearing.'}]), null);
});

test('explanations remain available without a model or remote search', async () => {
  const { answerQuestion } = await import('../lib/pipeline/answer.mjs');
  for (const [text, expected] of [['Why do cats purr when they are happy?', /communicate/], ['How do airplanes stay in the air?', /lift/]]) {
    const result = await answerQuestion({text,history:[]}, {generalKnowledge:true,tutorMode:true,autoLocal:true,retrieveFn:async()=>({sources:[],failed:[]})});
    assert.match(result.reply,expected);
  }
});
