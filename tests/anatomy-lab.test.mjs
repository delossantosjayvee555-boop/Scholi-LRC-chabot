import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {systems,guide} from '../public/anatomy/guide.mjs';
import {model,renderer,bounds} from '../public/anatomy/render.mjs';
const file=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');

test('anatomy entry is lazy and opens only after sign-in, with relevant chat prompts',()=>{
  const home=file('index.html');
  assert.match(home,/id="pan-learn".*id="anatomyLab"/);
  assert.match(home,/ScholiAnatomy\?\.attach\(row,text\)/);
  assert.doesNotMatch(home,/\.bin["']/);
  const buttons=[],window={},row={querySelector:()=>({append:b=>buttons.push(b)})};
  const tile={addEventListener(name,fn){this.fn=fn}};
  const document={getElementById:()=>tile,createElement:()=>({}),documentElement:{classList:{contains:()=>true}}};
  runInNewContext(file('anatomy-launch.js'),{document,window,location:{hash:''}});
  tile.fn();
  for(const q of ['Show the diaphragm','How do lungs work?','human skeleton','What is a femur?','What does the heart do?','How do kidneys work?','digestion'])window.ScholiAnatomy.attach(row,q);
  assert.equal(buttons.length,7);
  window.ScholiAnatomy.attach(row,'How do I cite an article?');
  assert.equal(buttons.length,7);
});
test('every 3D structure has indexed geometry, a study note, and a source for the system',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
  const keys=[];
  for(const name of Object.keys(systems)){
    assert.match(systems[name][4],/^https:\/\/www\..*\.gov\//);
    const parts=await model(name);
    for(const p of parts){
      keys.push(p.id);assert.ok(guide[p.id][1].length>45);
      assert.ok(p.indices.length>500&&p.indices.every(i=>i<p.points.length/3));
      assert.ok(p.normals.every(Number.isFinite));
    }
  }
  assert.deepEqual(keys.sort(),Object.keys(guide).sort());
  assert.match(file('anatomy/credits.txt'),/CC Attribution-Share Alike/);
});
test('a rendered diaphragm responds to rotation, zoom and breathing, with correct picking',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
  const saved=globalThis.window;
  globalThis.window={devicePixelRatio:1};
  t.after(()=>{if(saved===undefined)delete globalThis.window;else globalThis.window=saved});
  const parts=(await model('breathing')).filter(p=>p.id==='diaphragm');
  const {center}=bounds(parts);
  let pixels;
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>{pixels=img.data.slice()}};
  const canvas={clientWidth:240,clientHeight:300,getContext:()=>ctx};
  const r=renderer(canvas);
  const view={yaw:0,pitch:0,zoom:1,cx:0,cy:0,center,span:[250,240],selected:'diaphragm',breath:0};
  const draw=()=>r.draw(parts,{diaphragm:[255,170,100]},view,false);
  draw();assert.equal(r.pick(80,120),'diaphragm');assert.equal(r.pick(1,1),undefined);
  for(const patch of [{breath:1},{yaw:.75},{zoom:1.5}]){
    const before=pixels;Object.assign(view,patch);draw();assert.notDeepEqual(before,pixels);
  }
});
