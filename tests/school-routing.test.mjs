import test from 'node:test';
import assert from 'node:assert/strict';
import {aiText,providerOrder} from '../lib/ai-text.mjs';
import {workload,schoolRoute} from '../lib/school-routing.mjs';
import {metrics} from '../lib/metrics.mjs';

test('academic routing keeps simple study prompts on the capped Flash model',()=>{
 assert.equal(workload('Ihambing ang dalawang paraan'),'reasoning');
 assert.equal(workload('Find a research gap'),'research');
 assert.equal(workload('What is an atom?'),'routine');
 assert.equal(schoolRoute('routine',8100).tier,'document');
 assert.equal(schoolRoute('premium',1).model,'deepseek-v4.1-flash');
});
test('controlled primary uses price limits and reports costs without changing free-only access',async t=>{
 const old=process.env;
 t.after(()=>{process.env=old});
 process.env={SCHOLI_ROUTING_PROFILE:'school',OPENCHEAP_API_KEY:'fixture',NVIDIA_API_KEY:'fixture'};
 assert.deepEqual(providerOrder(),['opencheap','nvidia']);
 const posted=[];
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  posted.push(JSON.parse(init.body));
  return Response.json({choices:[{message:{content:'ok'}}],usage:{cost:4.83e-7}});
 });
 for(const task of ['routine','research'])await aiText('s','q',{task});
 assert.deepEqual(posted.map(x=>x.model),['deepseek-v4.1-flash','deepseek-v4-pro']);
 assert.deepEqual(posted.map(x=>x.provider.max_price.output),[0.1,1.2]);
 assert.equal(metrics.snapshot().counters['opencheap.costNanoUSD.routine'],483);
 process.env.SCHOLI_FREE_API_ONLY='on';
 assert.deepEqual(providerOrder(),['nvidia']);
});
