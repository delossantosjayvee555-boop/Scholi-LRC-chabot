import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdmission} from '../lib/admission.mjs';

test('bounded FIFO transfers slots once, handles overflow, cancellation and expiry',async()=>{
 const active=new Map(),env={SCHOLI_INSTANCE_CONCURRENCY:'1',SCHOLI_QUEUE_MS:'250'};
 const admit=createAdmission({env,active,localBuckets:new Map()});
 const req=new Request('https://school.test/');
 const first=await admit(req);
 const second=admit(req);
 const abort=new AbortController();
 const third=admit(new Request(req,{signal:abort.signal}));
 assert.equal((await admit(req)).status,503);
 abort.abort();
 assert.equal((await third).status,503);
 first.release();first.release();
 const next=await second;
 assert.equal(next.ok,true);
 env.SCHOLI_QUEUE_MS='10';
 assert.equal((await admit(req)).status,503);
 next.release();
 assert.equal([...active.values()][0],0);
});
