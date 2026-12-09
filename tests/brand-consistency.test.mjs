import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
test('all public pages share the canonical SCHOLINEXUS favicon and visible logo',()=>{
  for(const page of readdirSync(new URL('../public/',import.meta.url)).filter(x=>x.endsWith('.html'))){
    const source=read(page);
    assert.match(source,/<link\b[^>]*rel="icon"[^>]*href="\/favicon\.svg"/,page);
    if(page==='index.html')assert.match(source,/<svg class="logo"[^>]*>/,page);
    else if(page==='arcade.html')assert.match(read('arcade-fx.css'),/nav\[aria-label="Main"\][^\n]*url\("\/favicon\.svg"\)/,page);
    else assert.match(source,/<img\b[^>]*src="\/favicon\.svg"/,page);
  }
});
