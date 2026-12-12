import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
test('isolated built-in desk accepts anonymous questions and PIN-protected replies',async()=>{
 for(const k of Object.keys(process.env))if(/REDIS|KV_REST|BLOB|LIVE_CHAT/.test(k))delete process.env[k];
 process.env.LIVE_CHAT='on';
 process.env.ADMIN_PIN=randomBytes(16).toString('hex');
 const gateway=await import('../api/gateway.mjs');
 async function call(path,body,staff=false){
  const method=body?'POST':'GET';
  const r=await gateway[method](new Request('https://example.test/api/gateway?__p='+path.replace('?','&'),{method,headers:{'content-type':'application/json',...(staff?{'x-admin-pin':process.env.ADMIN_PIN}:{})},body:body?JSON.stringify(body):undefined}));
  return {status:r.status,...await r.json()};
 }
 const {roomId}=await call('live/join',{aud:'learner'});
 assert.ok(roomId);
 assert.ok((await call('live/send',{roomId,text:'Can I renew this book?'})).ok);
 assert.equal((await call('admin/live/queue')).status,401);
 const {queue}=await call('admin/live/queue',null,true);
 assert.ok(queue.some(r=>r.roomId===roomId));
 const take=await call('admin/live/take',{roomId},true);
 assert.ok(take.history.some(m=>m.text==='Can I renew this book?'));
 assert.ok((await call('admin/live/send',{roomId,text:'Please bring it to the desk.'},true)).ok);
 const result=await call('live/poll?roomId='+roomId+'&since=0');
 assert.ok(result.msgs.some(m=>m.text==='Please bring it to the desk.'));
 assert.ok((await call('admin/live/close',{roomId},true)).ok);
});
