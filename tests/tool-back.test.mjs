import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');

test('every school page and the generated reader template include Back once',()=>{
  const pages=readdirSync('public').filter(f=>f.endsWith('.html')).map(f=>'public/'+f);
  for(const file of [...pages,'read-studio/src/template.html']){
    const head=read(file).split('</head>')[0];
    for(const resource of ['scholi-back.js','scholi-back.css'])
      assert.equal(head.split('"/'+resource+'"').length,2,file+' '+resource);
  }
});
test('offline tools include both Back resources',()=>{
  const sw=read('public/scholi-offline-sw.js');
  for(const resource of ['scholi-back.js','scholi-back.css']) assert.ok(sw.includes("'/"+resource+"'"));
});
