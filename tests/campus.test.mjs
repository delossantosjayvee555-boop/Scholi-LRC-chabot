import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {campus} from '../intranet/server.mjs';
import {publicSnapshot} from '../public/staff/catalog-editor.mjs';
import {request} from 'node:http';

test('public export excludes private fields',()=>{
 const row=publicSnapshot('demo',[{title:'Test',borrower:'private',id:1,available:3}]).books[0];
 assert.deepEqual(row,{title:'Test',author:'',subject:'',isbn:'',call_number:''});
 assert.throws(()=>publicSnapshot('demo',[{title:''}]));
});
test('campus serves one school and only sends tutor requests to loopback',async t=>{
 const dir=await mkdtemp(tmpdir()+'/scholi-'),file=dir+'/data.json';
 const origin='https://library.example',calls=[];
 const server=campus({school:'demo',file,origin,model:'local',generate:async(url,options)=>{
  calls.push([url,JSON.parse(options.body).prompt]);return Response.json({response:'ok'});
 }});
 t.after(async()=>{server.close();await rm(dir,{recursive:true,force:true})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 function get(path,headers={},body){
  return new Promise((resolve,reject)=>{
   const r=request({hostname:'127.0.0.1',port:server.address().port,path,method:body?'POST':'GET',headers:{host:'library.example','content-type':'application/json',...headers}},res=>{
    let text='';res.setEncoding('utf8');res.on('data',s=>text+=s);res.on('end',()=>resolve({status:res.statusCode,text,tag:res.headers.etag}));
   });r.on('error',reject);r.end(body);
  });
 }
 assert.match((await get('/')).text,/data-campus/);
 assert.equal((await get('/data.json')).status,404);
 assert.equal((await get('/',{host:'other.example'})).status,403);
 const save=async(school,title)=>{
  const data=publicSnapshot(school,[{title}]);data.books[0].borrower='private';await writeFile(file,JSON.stringify(data));
 };
 const path='/campus/catalog';
 await save('demo','One');const a=await get(path);assert.equal(a.status,200);assert.ok(!a.text.includes('private'));
 assert.equal((await get(path,{'if-none-match':a.tag})).status,304);
 await save('demo','Second');assert.match((await get(path,{'if-none-match':a.tag})).text,/Second/);
 await save('another','Other');assert.equal((await get(path)).status,503);
 const msg=JSON.stringify({text:'Piñata'});
 assert.equal((await get('/campus/tutor',{origin:'https://other.example'},msg)).status,403);
 assert.equal((await get('/campus/tutor',{origin},msg)).status,200);
 assert.deepEqual(calls,[['http://127.0.0.1:11434/api/generate','Piñata']]);
});
