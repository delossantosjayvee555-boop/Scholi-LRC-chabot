import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from '../lib/launch.mjs';

function post(body, usage = true, origin = 'https://school.test') {
  return launch(new Request('https://school.test/api/test', {
    method:'POST', headers:{origin,'content-type':'application/json'}, body:JSON.stringify(body)
  }),usage);
}

test('rejects foreign origins, arbitrary fields, invalid searches and oversized bodies', async () => {
  assert.equal((await post({event:'home'},true,'https://outside.test')).status,403);
  assert.equal((await post({event:'home',question:'test'})).status,400);
  assert.equal((await post({event:'unknown'})).status,400);
  assert.equal((await post({query:'  '},false)).status,400);
  assert.equal((await post({query:'a'.repeat(600)},false)).status,413);
});

test('Studio searches use server credentials and return only bibliographic fields',async t=>{
  const old = process.env;
  process.env = {...old, OPENALEX_API_KEY:'example-key', CORE_API_KEY:''};
  t.after(()=>{process.env=old});
  assert.doesNotMatch(readFileSync('public/study-studio.js','utf8'),/api_key=|kCORE|kOA/);
  let key;
  t.mock.method(globalThis,'fetch',async u=>{
    key = new URL(u).searchParams.get('api_key');
    return Response.json({results:[{title:'Water cycle',id:'https://openalex.org/W1',private:'example-key'}]});
  });
  const result = await post({query:'water cycle'},false);
  assert.equal(key,'example-key');
  const data=await result.json();
  assert.equal(data.records[0].title,'Water cycle');
  assert.doesNotMatch(JSON.stringify(data),/example-key/);
});

test('daily counts expire and reads require a librarian PIN',async t=>{
  const old=process.env;
  process.env={...old,ADMIN_PIN:'test-only',UPSTASH_REDIS_REST_URL:'https://example.test',UPSTASH_REDIS_REST_TOKEN:'test'};
  t.after(()=>{process.env=old});
  const commands=[];
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    const command=JSON.parse(options.body);
    commands.push(command);
    return Response.json({result:command[0]==='HMGET'?[1,null,2,3]:0});
  });
  assert.equal((await post({event:'home'})).status,200);
  assert.match(commands[0][1],/EXPIRE.*2592000/);
  const read = pin=>launch(new Request('https://school.test/api/usage-counts',{headers:{'x-admin-pin':pin}}),true);
  assert.equal((await read('')).ok,false);
  assert.equal((await (await read('test-only')).json()).videos,2);
});
