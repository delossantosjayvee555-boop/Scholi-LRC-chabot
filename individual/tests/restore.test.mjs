import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../api/service.mjs';
import {readFileSync} from 'node:fs';
const get=p=>handle(new Request('https://chat.scholinexus.com/api/service?__p='+p));
test('original homepage controls and feature pages remain present',()=>{
 const controls=s=>[...s.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]);
 const html=readFileSync('public/index.html','utf8');
 const old=readFileSync('../public/index.html','utf8');
 assert.deepEqual(controls(old).filter(id=>!controls(html).includes(id)),[]);
 for(const [,link] of old.matchAll(/href="\/(.*?)\.html/g)){
  if(!/^[\w-]+$/.test(link))continue;
  assert(html.includes('/'+link+'.html'),link);
  readFileSync('public/'+link+'.html');
 }
});
test('personal gateway routes only to individual account service and public collection',async t=>{
 let email=null;
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(url,'https://scholi-nexus.vercel.app/api/individual');
  assert.equal(opts.headers['x-scholi-endpoint'],'account');
  return Response.json({email});
 });
 assert.equal((await get('catalog/search')).status,401);
 assert.equal((await get('config/')).status,200);
 assert.equal((await get('catalog/')).status,404);
 email='reader@example.org';
 for(const key of ['admin/settings','catalog','live','library/discover'])assert.equal((await get(key)).status,404);
 const result=await (await get('catalog/search&q=Austen')).json();
 assert(result.total>0);
 const record=await (await get('catalog/record&id='+result.items[0].id)).json();
 assert.match(record.sourceUrl,/^https:\/\/www.gutenberg.org\//);
 assert.deepEqual(record.copies,[]);
 for(const path of ['browse/','ask/'])assert.equal((await get(path)).status,200,path);
 assert.equal((await get('read/catalog&source=invalid')).status,400);
 const r=await handle(new Request('https://chat.scholinexus.com/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:'What are the library hours?'}]})}));
 assert.match((await r.json()).reply,/School Access/);
});
