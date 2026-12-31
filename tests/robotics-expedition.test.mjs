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
