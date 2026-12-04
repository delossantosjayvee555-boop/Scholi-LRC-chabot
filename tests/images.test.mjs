import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/images.mjs';
const mk=()=>({headers:{},statusCode:0,body:null,setHeader(k,v){this.headers[k]=v},end(b){this.body=JSON.parse(b)}});
const call=async(body,ip=String(Math.random()))=>{const res=mk();await handler({method:'POST',headers:{'x-forwarded-for':ip},body},res);return res};
test('rejects too-short prompts',async()=>{process.env.OPENAI_API_KEY='k';assert.equal((await call({prompt:'hi'})).statusCode,400)});
test('refuses cleanly without an API key',async()=>{delete process.env.OPENAI_API_KEY;assert.equal((await call({prompt:'water cycle diagram'})).statusCode,503)});
test('returns base64 PNG and rejects unknown sizes',async()=>{process.env.OPENAI_API_KEY='k';let sent;const real=globalThis.fetch;globalThis.fetch=async(u,o)=>{sent=JSON.parse(o.body);return{ok:true,json:async()=>({data:[{b64_json:'AAAA'}]})}};try{const r=await call({prompt:'water cycle diagram',size:'9999x9999'});assert.equal(r.statusCode,200);assert.equal(r.body.image_data,'AAAA');assert.equal(sent.size,'1024x1024')}finally{globalThis.fetch=real}});
test('rate limit blocks the 4th request in a minute',async()=>{process.env.IMAGE_RATE_PER_MIN='3';process.env.OPENAI_API_KEY='k';const real=globalThis.fetch;globalThis.fetch=async()=>({ok:true,json:async()=>({data:[{b64_json:'AAAA'}]})});try{const ip='9.9.9.9';for(let i=0;i<3;i++)assert.equal((await call({prompt:'water cycle diagram'},ip)).statusCode,200);assert.equal((await call({prompt:'water cycle diagram'},ip)).statusCode,429)}finally{globalThis.fetch=real}});
