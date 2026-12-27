import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, part, check } from '../public/robotics/design.mjs';

test('robotics: every template passes its own build checks', () => {
  for (const [name, make] of Object.entries(TEMPLATES)) if (name !== 'Free invention') assert.deepEqual(check(make()), [], name);
});
test('robotics: build checks catch common mistakes', () => {
  const problems = check([part('wheel'), part('sensor', [3, 3, 3])]).join(' ');
  for (const word of ['body', 'battery', 'microcontroller', 'motor', 'floating']) assert.match(problems, new RegExp(word));
});
test('robotics: sizes and positions stay inside limits', () => {
  const p = part('body', [99, -99, 0], { sx: 100 });
  assert.deepEqual([p.x, p.y, p.sx], [3, -3, 2.5]);
  assert.throws(() => part('laser'), RangeError);
});
test('robotics: rotation is limited and older saved eyes stay round', async () => {
  const { greeting } = await import('../public/robotics/design.mjs');
  assert.equal(part('arm', [0, 0, 0], { rz: 999 }).rz, 180);
  assert.equal(part('eye', [0, 0, 0], { shape: 'box' }).shape, 'ball');
  assert.equal(part('eye', [0, 0, 0], { shape: 'box', rx: 0 }).shape, 'box');
  assert.match(greeting(' ', 'Nope', ''), /your robot\. How can I help/);
});
test('gallery accepts templates and rejects unrecognised blocks',async()=>{
  const {validProject}=await import('../public/robotics/validate.mjs');
  const {TEMPLATES}=await import('../public/robotics/design.mjs');
  for(const [name,template] of Object.entries(TEMPLATES)){
    const project={name,design:{parts:template()}};
    assert.equal(validProject(project),project.design.parts.length>0,name);
    assert.ok(!validProject({...project,blocks:{type:'unknown'}}));
  }
});
