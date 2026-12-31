import test from 'node:test';
import assert from 'node:assert/strict';
import {mechanisms} from '../public/robotics/robot-audio.mjs';
import {kit} from '../public/robotics/inventor.mjs';

test('sound model follows actual mechanisms and custom propeller dimensions',()=>{
  const drone=kit('Flying drone');
  const model=mechanisms(drone,'air');
  assert.equal(model.rotors,2);
  assert.equal(model.marine,false);
  drone[drone.findIndex(p=>p.type==='propeller')].sx*=2;
  assert.ok(mechanisms(drone,'air').pitch<model.pitch);
  assert.equal(mechanisms(kit('Robot boat'),'grid').marine,true);
  assert.equal(mechanisms(kit('Amphibious explorer'),'sea').marine,true);
  assert.equal(mechanisms(kit('Amphibious explorer'),'land').marine,false);
});
test('walking, arm and wing effects depend on installed parts',()=>{
  const walker=mechanisms(kit('Humanoid helper'),'land');
  assert.ok(walker.arms&&walker.legs&&!walker.wheels);
  const flyer=mechanisms(kit('Fantasy flyer'),'air');
  assert.ok(flyer.wings&&!flyer.rotors);
  assert.equal(mechanisms(kit('Land rover'),'grid').sensor,true);
});
