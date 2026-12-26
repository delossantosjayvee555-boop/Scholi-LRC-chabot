import test from 'node:test';
import assert from 'node:assert/strict';
import {openCheapChat,selectModel} from '../lib/ai.mjs';
import {aiText,providerOrder} from '../lib/ai-text.mjs';
import {metrics} from '../lib/metrics.mjs';

test('configured primary, routing, bounded calls, sanitized failures and recovery',async t=>{
  const prior=process.env;
  process.env={OPENCHEAP_API_KEY:'fixture',NVIDIA_API_KEY:'fixture',SCHOLI_AI_ORDER:'opencheap,nvidia',
    OPENCHEAP_DEFAULT_MODEL:'basic',OPENCHEAP_LONG_CONTEXT_MODEL:'long',OPENCHEAP_RESEARCH_MODEL:'academic',
    AI_MAX_CONCURRENT_REQUESTS:'1'};
  t.after(()=>{process.env=prior});
  assert.deepEqual(providerOrder(),['opencheap','nvidia']);
  assert.equal(selectModel('research',9000),'long');
  assert.equal(selectModel('unknown',10),'basic');
  let finish;
  const fetch=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(JSON.parse(init.body).model,'academic');
    return new Promise(resolve=>{finish=resolve});
  });
  const first=aiText('s','q',{task:'research'});
  await assert.rejects(openCheapChat('s',[]),{status:429});
  finish(Response.json({choices:[{message:{content:'ok'}}],usage:{total_tokens:17}}));
  assert.equal(await first,'ok');
  assert.equal(metrics.snapshot().counters['opencheap.total_tokens'],17);
  fetch.mock.mockImplementation(async()=>new Response('private detail',{status:502}));
  await assert.rejects(openCheapChat('s',[]),{message:'Gateway request failed',status:502});
  process.env.OPENCHEAP_ENABLED='off';
  assert.deepEqual(providerOrder(),['nvidia']);
  await assert.rejects(openCheapChat('s',[]),{status:503});
  assert.equal(fetch.mock.callCount(),2);
});
