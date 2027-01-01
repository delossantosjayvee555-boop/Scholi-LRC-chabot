import test from 'node:test';
import assert from 'node:assert/strict';
import {account} from '../lib/chat-access.mjs';
test('owner monitor and signed-in presence fail closed',async t=>{
 const req=b=>new Request('https://chat.scholinexus.com/api/chat/account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
 assert.equal((await account(req({action:'presence'}))).status,401);
 assert.equal((await account(req({action:'monitorProof'}))).status,403);
 t.mock.method(globalThis,'fetch',async()=>Response.json({ok:false},{status:403}));
 assert.equal((await account(req({action:'monitorProof',view:'live',offset:0,time:Date.now(),signature:'b'.repeat(64)}))).status,403);
});
