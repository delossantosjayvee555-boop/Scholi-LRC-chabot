import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {model,renderer,bounds} from '../public/anatomy/render.mjs';
import {systems,guide} from '../public/anatomy/guide.mjs';
import {lesson,chapters} from '../public/anatomy/lesson.mjs';
import {periods,cycle,paths,hinge} from '../public/anatomy/motion.mjs';
import {speaker,englishVoices} from '../public/anatomy/speech.mjs';

test('every structure appears once in its own system with three narrative sections',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
  for(const name of Object.keys(systems)){
    assert.deepEqual([...chapters[name]].sort(),(await model(name)).map(x=>x.id).sort());
    for(const key of chapters[name]){
      const lines=lesson(name,key);
      assert.ok(lines[0].startsWith(guide[key][0]));
      assert.equal(lines[1],guide[key][1]);
      assert.ok(lines[2].length>45);
    }
  }
  assert.equal(Object.values(chapters).flat().length,39);
});
test('all systems show changing phases and bounded route markers',()=>{
  for(const [name,ids] of Object.entries(chapters)){
    assert.ok(periods[name]>0);
    for(const id of ids){
      assert.notEqual(cycle(name,id,.1).label,cycle(name,id,.91).label);
    }
    for(let i=0;i<=100;i++){
      for(const line of paths(name,i/100)){
        assert.ok(line.progress>=0&&line.progress<=2);
        assert.ok(line.points.every(p=>p.length===3&&p.every(Number.isFinite)));
      }
    }
  }
  assert.ok(cycle('breathing','',.5).breath===1);
  assert.ok(cycle('circulation','',.2).beat===1);
  assert.ok(cycle('urinary','',.8).fill===1);
  assert.equal(paths('skeleton',.1).length,0);
  assert.deepEqual(hinge('ulna',{elbow:1}),hinge('hand',{elbow:1}));
  assert.deepEqual(hinge('fibula',{knee:1}),hinge('foot',{knee:1}));
});
test('3D demonstration changes geometry and survives a canvas reset at identical dimensions',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
  const previous=globalThis.window;
  globalThis.window={devicePixelRatio:1};
  t.after(()=>{if(previous===undefined)delete globalThis.window;else globalThis.window=previous});
  let pix;
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:i=>{pix=i.data.slice()}};
  const canvas={clientWidth:240,clientHeight:240,getContext:()=>ctx};
  const scene=renderer(canvas);
  for(const [system,id] of [['breathing','diaphragm'],['skeleton','jaw'],['skeleton','ulna'],['skeleton','tibia'],['skeleton','ribs'],['circulation','ventricles'],['digestion','stomach'],['urinary','bladder']]){
    const parts=(await model(system)).filter(p=>p.id===id);
    const {center,size}=bounds(parts);
    const draw=t=>{
      const motion=cycle(system,id,t);
      scene.draw(parts,{[id]:[190,130,120]},{center,span:[size[0],size[1]],pitch:0,yaw:.52,zoom:.7,cx:0,cy:0,motion,breath:motion.breath},true);
    };
    draw(0);const start=pix,width=canvas.width;
    canvas.width=1;draw(.2);
    assert.equal(canvas.width,width);
    assert.ok(pix.some((x,i)=>x!==start[i]),id);
  }
});
test('voice prefers natural English and falls back to captions after synthesis errors',t=>{
  const v=[{name:'English',lang:'en-US'},{name:'Natural',lang:'fr-FR'},{name:'Ava Natural',lang:'en-PH'}];
  assert.deepEqual(englishVoices(v).map(x=>x.name),['Ava Natural','English']);
  const elems={'#rate':{value:'0.8'},'#voice':{replaceChildren(){},append(){}},'#notice':{}};
  let u,cancels=0,done=0;
  const env={document:{createElement:()=>({})},speechSynthesis:{getVoices:()=>v,speak:x=>{u=x},cancel:()=>{cancels++}},SpeechSynthesisUtterance:class{constructor(text){this.text=text}}};
  const n=speaker(q=>elems[q],env);
  t.after(()=>n.dispose());
  n.read(['First'],true,()=>{},()=>done++);
  const old=u;
  n.read(['Second'],true,()=>{},()=>done++);
  old.onend();assert.equal(done,0);assert.equal(cancels,1);
  assert.equal(u.voice.name,'Ava Natural');assert.equal(u.rate,.8);assert.equal(u.text,'Second');
  u.onerror();assert.match(elems['#notice'].textContent,/unavailable/);
  n.stop();
});

test('hologram shading keeps pick targets and restores original pixels for all systems',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
  const previous=globalThis.window;
  globalThis.window={devicePixelRatio:1};
  t.after(()=>{if(previous===undefined)delete globalThis.window;else globalThis.window=previous});
  let pixels;
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:i=>{pixels=i.data.slice()}};
  const canvas={clientWidth:200,clientHeight:220,getContext:()=>ctx};
  const scene=renderer(canvas);
  for(const system of Object.keys(systems)){
    const parts=await model(system);
    const colors=Object.fromEntries(parts.map(p=>[p.id,[175,110,85]]));
    const {center,size}=bounds(parts);
    const view={system,center,span:size,yaw:.3,pitch:0,zoom:1,cx:0,cy:0,phase:0,breath:0};
    const samples=()=>Array.from({length:400},(_,i)=>scene.pick(i%20*10,Math.floor(i/20)*11));
    scene.draw(parts,colors,view,false);
    const original=pixels,targets=samples();
    assert.ok(targets.some(Boolean),system);
    scene.draw(parts,colors,{...view,hologram:true},false);
    assert.ok(pixels.some((v,i)=>v!==original[i]),system);
    assert.deepEqual(samples(),targets,system);
    scene.draw(parts,colors,view,false);
    assert.deepEqual(pixels,original,system);
  }
});
