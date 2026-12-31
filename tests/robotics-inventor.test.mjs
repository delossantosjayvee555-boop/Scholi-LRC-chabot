import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, check } from '../public/robotics/design.mjs';
import { specs, cannot } from '../public/robotics/sim.mjs';
import { kits, kit, airworthy, startPose, stepPose } from '../public/robotics/inventor.mjs';

test('each named kit has four distinct editable variations with intact mission capabilities',()=>{
  for(const [name,make] of Object.entries(TEMPLATES)){
    const original=make();
    if(!original.length)continue;
    const versions=Object.keys(kits).map(style=>kit(name,style));
    assert.deepEqual(versions[0],original);
    assert.equal(new Set(versions.map(v=>JSON.stringify(v))).size,4);
    for(const parts of versions){
      assert.deepEqual(check(parts),[],name);
      assert.equal(airworthy(parts),['Flying drone','Fantasy flyer','Airship'].includes(name));
      for(const arena of ['air','land','water','underwater']){
        if(!cannot(specs(original),arena))assert.equal(cannot(specs(parts),arena),null,name+' '+arena);
      }
      parts[0].color='#000000';
    }
    assert.deepEqual(make(),original);
  }
  assert.equal(cannot(specs(kit('Fantasy flyer','Orbit')),'air'),null);
});
test('manual flight lifts, climbs, steers within bounds and lands',()=>{
  const p=startPose(true);
  const tick=(...keys)=>stepPose(p,new Set(keys),1,true);
  tick();
  assert.equal(p.height,1.6);
  tick('up','forward');
  assert.equal(p.height,3.6);
  assert.ok(p.z<0);
  tick('left','forward');
  assert.ok(p.x<0);
  for(let i=0;i<20;i++)tick('forward','down');
  assert.equal(p.height,0);
  assert.ok(Math.abs(p.x)<=5.8&&Math.abs(p.z)<=4);
});
test('ground steering ignores altitude and supports reversing',()=>{
  const p=startPose(false);
  stepPose(p,new Set(['up','back']),.5,false);
  assert.equal(p.height,0);
  assert.ok(p.z>0);
});

test('ship variations have distinct structures and pass their own mission checks',()=>{
  for(const [name,arena] of [['Watership','water'],['Airship','air'],['Landship','land']]){
    const shapes=new Set();
    for(const style of Object.keys(kits)){
      const parts=kit(name,style);
      assert.equal(cannot(specs(parts),arena),null,name+' '+style);
      shapes.add(JSON.stringify(parts.map(({color,...geometry})=>geometry)));
    }
    assert.equal(shapes.size,4);
  }
});
