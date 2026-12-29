import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {schoolPlatform} from '../lib/school-platform.mjs';
const origin='https://chat.scholinexus.com';
const body=JSON.stringify({action:'catalog',school:'alpha',text:'forest'});
const req=extra=>new Request(origin+'/school-platform',{method:'POST',body,headers:{origin,'content-type':'application/json',authorization:'Bearer fixture',cookie:'ignore=1',...extra}});
test('school request preserves scope, token and denial without browser cookies',async()=>{
 const r=await schoolPlatform(req({}),async(url,options)=>{
  assert.equal(url,'https://scholinexus.com/api/platform');
  assert.deepEqual(options.headers,{'content-type':'application/json',authorization:'Bearer fixture'});
  assert.equal(options.body,body);
  assert.equal(options.redirect,'error');
  return Response.json({ok:false},{status:403});
 });
 assert.equal(r.status,403);
 assert.match(r.headers.get('cache-control'),/no-store/);
});
test('foreign and absent origins cannot reach the platform',async()=>{
 for(const headers of [{origin:''},{origin:'https://example.org'},{'sec-fetch-site':'cross-site'}])
  assert.equal((await schoolPlatform(req(headers),()=>assert.fail())).status,403);
});
test('catalog search and existing librarian desk remain without extra dashboard buttons',()=>{
 const js=readFileSync('public/chat-access.js','utf8');
 assert.doesNotMatch(js,/schoolLibraryShortcut|schoolLibraryLink|deskBanner|Open school dashboard/);
 assert.match(js,/memberCatalog/);
 assert.match(js,/staffDesk/);
});
