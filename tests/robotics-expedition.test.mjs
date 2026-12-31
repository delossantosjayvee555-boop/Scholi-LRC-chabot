import test from 'node:test';
import assert from 'node:assert/strict';
import {gates,elevation,reached} from '../public/robotics/expedition.mjs';
import {startPose,stepPose} from '../public/robotics/inventor.mjs';

for(const mode of ['air','sea','land']){
  test(mode+' expedition can navigate every gate and stops at the boundary',()=>{
    const p=startPose(mode==='air');
    for(const [i,[x,z,h]] of gates.entries()){
      assert.ok(Number.isFinite(elevation(mode,x,z)));
      assert.equal(reached(mode,p,i),false);
      for(let t=0;t<200&&!reached(mode,p,i);t++){
        p.yaw=Math.atan2(x-p.x,z-p.z);
        const input=new Set(['forward']);
        if(Math.abs(p.height-h)>.05)input.add(p.height<h?'up':'down');
        stepPose(p,input,.05,mode==='air',true);
      }
      assert.ok(reached(mode,p,i));
    }
    assert.equal(reached(mode,p,gates.length),false);
    p.yaw=Math.PI;stepPose(p,new Set(['forward']),20,false,true);
    assert.equal(p.z,-58);
  });
}
test('high air gates require altitude and sea stays level',()=>{
  const p={x:3,z:-20,height:0};
  assert.equal(reached('air',p,1),false);
  assert.equal(reached('sea',p,1),true);
  assert.equal(elevation('sea',0,-32),0);
  assert.ok(elevation('land',0,-32)>2);
});

import {weather} from '../public/robotics/expedition.mjs';
test('auto sky cycles through daylight, rain, night and dawn',()=>{
  assert.equal(weather('auto',0).day,1);
  assert.equal(weather('auto',90).day,0);
  assert.equal(weather('auto',180).day,1);
  assert.ok(weather('auto',40).rain>.95);
});
test('fixed weather overrides the clock',()=>{
  for(const t of [0,90,190]){
    assert.deepEqual(weather('storm',t),{day:0,rain:1});
    assert.deepEqual(weather('day',t),{day:1,rain:0});
    assert.deepEqual(weather('night',t),{day:0,rain:0});
    assert.deepEqual(weather('rain',t),{day:1,rain:1});
  }
});
