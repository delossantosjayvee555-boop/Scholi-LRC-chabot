import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
const at=p=>new URL('../public/'+p,import.meta.url);

test('manifest ships installable icons and the homepage loads the install prompt',async()=>{
  const manifest=JSON.parse(await readFile(at('manifest.webmanifest'),'utf8'));
  for(const size of ['192x192','512x512'])assert.ok(manifest.icons.some(i=>i.sizes===size&&i.type==='image/png'));
  for(const icon of manifest.icons)await stat(at(icon.src.slice(1)));
  for(const s of manifest.shortcuts)await stat(at(s.url.slice(1)));
  const home=await readFile(at('index.html'),'utf8');
  assert.match(home,/scholi-install\.js/);
  assert.match(home,/apple-touch-icon/);
});
