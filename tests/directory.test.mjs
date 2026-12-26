import test from 'node:test';
import assert from 'node:assert/strict';
import {GET,POST} from '../api/gateway.mjs';
test('resource directory has direct links, bounded searches and protected school access',async t=>{
 const old=process.env;
 process.env={SCHOLI_PHASE9_PLATFORM:'off'};
 t.after(()=>{process.env=old});
 const req=q=>new Request('https://school.test/api/library/discover'+q);
 const all=await (await GET(req(''))).json();
 assert.ok(all.items.length>20);
 assert.ok(all.items.every(x=>x.url.startsWith('https://')));
 const result=await (await GET(req('?q=OpenStax&type=research'))).json();
 assert.equal(result.items[0].title,'OpenStax');
 assert.equal((await GET(req('?type=private'))).status,400);
 assert.equal((await GET(req('?q='+'x'.repeat(161)))).status,400);
 assert.equal((await POST(new Request(req(''),{method:'POST'}))).status,405);
 process.env.SCHOLI_PHASE9_PLATFORM='on';
 assert.equal((await GET(req(''))).status,401);
});
