import test from 'node:test';
import assert from 'node:assert/strict';
import {tutor} from '../lib/robotics/tutor.mjs';
const ask=(generate,id='first')=>tutor(new Request('https://example.org/api/robotics/tutor',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({grade:2,id,notes:'private'})}),generate);
test('only built-in lessons reach the optional tutor, with offline fallback',async()=>{
 let input;
 const r=await ask(async (_,text)=>{input=text;return 'How many squares?';});
 assert.equal((await r.json()).ai,true);
 assert.ok(!input.includes('private'));
 assert.equal((await ask(null,'custom')).status,400);
 assert.equal((await (await ask(()=>{throw Error();})).json()).ai,false);
});
