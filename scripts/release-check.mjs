// Read-only production smoke test. No provider calls or credentials.
import assert from 'node:assert/strict';
const origin='https://chat.scholinexus.com';
async function check(path,expected){
 const r=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(12000)});
 assert.equal(r.status,expected,path);
 return r;
}
assert.match(await (await check('/',200)).text(),/<title>SCHOLINEXUS/i);
const health=await (await check('/api/ask',200)).json();
assert.equal(health.routing,'adaptive-v2');
assert.ok(health.providers.includes('opencheap'));
await check('/api/ask?allocation=1',403);
console.log('Production homepage, routing configuration and anonymous report denial passed.');
if(process.argv.includes('--discovery')){
 const data=await (await check('/api/library/discover?q=OpenStax',200)).json();
 assert.ok(data.items.some(item=>item.title==='OpenStax'&&item.url.startsWith('https://openstax.org/')));
 console.log('Directory passed.');
}
