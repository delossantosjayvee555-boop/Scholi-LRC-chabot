import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { run, MISSIONS } from '../public/robotics/program.mjs';
import { physicsWorld, specs, cannot } from '../public/robotics/sim.mjs';
import { TEMPLATES } from '../public/robotics/design.mjs';
await RAPIER.init();
const robots = { land: 'Land rover', water: 'Robot boat', air: 'Flying drone' };
const go = (p, x) => run(p, x, physicsWorld(RAPIER, x, specs(TEMPLATES[x.practice ?? robots[x.arena]]())));
const m = (id) => MISSIONS.find((x) => x.id === id);
const M = { op: 'move' }, R = { op: 'right' }, L = { op: 'left' }, num = (v) => ({ t: 'num', v });
const rep = (n, ...body) => ({ op: 'repeat', times: num(n), body });
const solutions = {
  pet: [M,M], sort: [M,{ op:'act' },M,{ op:'act' },M], ridge: [M,M,M], reef: [M,M], first: [rep(3, M)], corner: [M, M, R, M, M], loop: [rep(5, M)], ocean: [rep(4, M)],
  maze: [R, M, M, L, M, M], space: [M, M, M],
  farm: [M, { op: 'act' }, M, M, { op: 'act' }],
  home: [R, M, M, { op: 'act' }, L, M, M],
  city: [M, R, M, { op: 'act' }, M, L, M, M],
  sky: [R, M, M, L, M, M, M],
  rescue: [M, M, { op: 'if', test: { t: 'blocked' }, body: [R] }, rep(3, M)],
};
test('every mission has a working solution', () => { for (const x of MISSIONS.filter((m) => m.goal)) assert.equal(go(solutions[x.id], x).passed, true, x.id); });
test('required block is enforced', () => assert.equal(go([M, M, M, M, M], m('loop')).passed, false));
test('variables and operators', () => {
  const r = go([{ op: 'set', name: 'n', value: num(1) }, { op: 'change', name: 'n', value: num(2) }, { op: 'if', test: { t: '=', a: { t: 'var', name: 'n' }, b: num(3) }, body: [M], other: [R] }], m('first'));
  assert.equal(r.trace.filter((t) => t.say === "Move").length, 1);
});
test('endless and empty loops stop', () => {
  assert.equal(go([{ op: 'until', body: [] }], m('first')).stopped, true);
  assert.equal(go([rep(20, rep(20, { op: 'light' }))], m('first')).stopped, true);
});
test('template robots can work in their arena', () => { for (const [a, n] of Object.entries(robots)) assert.equal(cannot(specs(TEMPLATES[n]()), a), null, n); });
test('practice robots have what each mission needs', () => { for (const x of MISSIONS) assert.equal(cannot(specs(TEMPLATES[x.practice ?? robots[x.arena]]()), x.arena, x.needs), null, x.id); });
test('sandboxes move but never score', () => { for (const x of MISSIONS.filter((m) => !m.goal)) { const r = go([M], x); assert.equal(r.passed, false); assert.equal(r.bumps, 0, x.id); } });
test('climbing uses more energy and exhaustion stops the program', () => {
  assert.ok(go([M],m('ridge')).energy < go([M],m('first')).energy);
  const r = go([rep(20,M)],m('ridge'));
  assert.equal(r.energy,0);
  assert.ok(r.stopped && !r.passed);
});
test('each grade unlocks missions with available blocks', async () => {
  const {forGrade} = await import('../public/robotics/program.mjs');
  for (let grade=1; grade<=6; grade++) {
    const ids = forGrade(grade).map(m => m.id);
    assert.equal(ids.includes('loop'), grade>=3);
    assert.equal(ids.includes('rescue'), grade>=5);
    assert.equal(ids.includes('sort'), grade===6);
    assert.ok(ids.includes('first'));
  }
});
