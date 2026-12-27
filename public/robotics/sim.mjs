// Phase 7: classroom physics model on Rapier. Cell = 2 units. Not engineering-grade.
import { SIZE } from './program.mjs';
const G = 9.81, DT = 1 / 60, DENSITY = { plastic: 1, metal: 2.5, glass: 1.8, glow: 1 };
export function specs(parts) {
  const n = (t) => parts.filter((p) => p.type === t).length;
  const vol = (p) => p.sx * p.sy * p.sz;
  const total = parts.reduce((sum,p) => sum + vol(p), 0) || 1;
  const offset = Math.hypot(...['x','z'].map(axis => parts.reduce((sum,p) => sum + p[axis]*vol(p),0)/total));
  return { offset, wheels: n('wheel'), legs: n('leg'), props: n('propeller'), motors: n('motor'), arm: n('arm'), sensor: n('sensor'), battery: n('battery'),
    mass: Math.max(1, parts.reduce((m, p) => m + DENSITY[p.material] * vol(p) * (p.type === 'body' ? 2 : 0.3), 0)),
    float: parts.filter((p) => p.type === 'body').reduce((v, p) => v + 5 * vol(p), 0) };
}
/** Why this design cannot work in this arena, or null. */
export function cannot(s, arena, needs) {
  if (needs && !s[needs]) return `This mission needs ${needs === 'arm' ? 'an arm' : 'a sensor'}.`;
  if (!s.battery) return 'Your robot needs a battery.';
  if (['land','mountain'].includes(arena) && !s.wheels && !s.legs) return 'Land missions need wheels or legs.';
  if (['water','underwater'].includes(arena) && !s.props) return 'Water missions need a propeller.';
  if (arena === 'water' && s.float <= s.mass) return 'Your robot is too heavy to float. Use a bigger body or lighter material.';
  if (arena === 'air' && s.props < 2) return 'Flying needs at least two propellers.';
  if (arena === 'air' && s.props * 6 < s.mass) return 'Too heavy to lift. Add propellers or use lighter parts.';
  return null;
}
export function physicsWorld(R, mission, s, strength = 1) {
  const climb = mission.arena === 'mountain', dive = mission.arena === 'underwater';
  let energy = 100 * s.battery;
  const spend = units => { energy = Math.max(0, energy - Math.ceil(units * (1 + Math.min(s.offset,2) / 4))); };
  const world = new R.World({ x: 0, y: -G, z: 0 }), air = mission.arena === 'air', water = mission.arena === 'water';
  const box = (x, y, z, hx, hy, hz) => world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0));
  const far = SIZE * 2 - 1, mid = SIZE - 1;
  box(mid, water || dive ? -2.5 : -0.5, mid, SIZE, 0.5, SIZE);
  for (const [x, z, hx, hz] of [[-1.5, mid, 0.5, SIZE], [far + 0.5, mid, 0.5, SIZE], [mid, -1.5, SIZE, 0.5], [mid, far + 0.5, SIZE, 0.5]]) box(x, 2, z, hx, 5, hz);
  for (const w of mission.walls) { const [x, z] = w.split(',').map(Number); box(x * 2, 1, z * 2, 0.9, 3, 0.9); }
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, air ? 1.5 : 0.6, 0).enabledRotations(false, false, false).setCanSleep(false));
  world.createCollider(R.ColliderDesc.cuboid(0.55, 0.5, 0.55).setMass(s.mass).setFriction(0), body);
  const drive = Math.min(14, 4 + 30 * Math.max(1, s.motors) / s.mass);
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const tasks = new Set(mission.tasks);
  let dir = 0, target = { x: 0, z: 0 };
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  function step() {
    const p = body.translation(), v = body.linvel(), m = body.mass();
    let fx = m * clamp(8 * (target.x - p.x) - 5 * v.x, drive * (mission.grip ?? 1)), fz = m * clamp(8 * (target.z - p.z) - 5 * v.z, drive * (mission.grip ?? 1)), fy = 0;
    if (climb) fx -= m * (s.legs ? 0.4 : 1.2);
    if (dive) { fy = m * (G + 8 * (0.6 - p.y) - 5 * v.y); fx -= m*v.x; fz += m*(strength - v.z); }
    if (water) { fz += m * 4 * strength; fy = G * s.float * Math.max(0, Math.min(1, 0.5 - p.y)) - m * 4 * v.y; }
    if (air) { fx += m * 4 * strength; fy = Math.max(0, Math.min(s.props * 6 * G, m * (G + 8 * (1.5 - p.y) - 5 * v.y))); }
    body.resetForces(true); body.addForce({ x: fx, y: fy, z: fz }, true); world.step();
  }
  const pose = () => { const p = body.translation(); return [p.x, p.y, p.z, -dir * Math.PI / 2]; };
  const simulate = (frames) => { const out = []; for (let i = 1; i <= frames; i++) { step(); if (i % 5 === 0) out.push(pose()); } return out; };
  simulate(60);
  const cell = () => { const p = body.translation(); return [Math.round(p.x / 2), Math.round(p.z / 2)]; };
  return {
    energy: () => energy,
    exhausted: () => energy === 0,
    pose,
    left: () => tasks.size,
    act: () => tasks.delete(cell().join(',')),
    atGoal: () => !!mission.goal && cell().every((v, i) => v === mission.goal[i]),
    blocked() { const p = body.translation(); return !!world.castRay(new R.Ray(p, { x: D[dir][0], y: 0, z: D[dir][1] }), 2, true, undefined, undefined, undefined, body); },
    turn(d) { spend(1); dir = (dir + d + 4) % 4; return simulate(20); },
    move() {
      spend(climb ? (s.legs ? 5 : 8) : dive || air ? 6 : s.legs ? 4 : 3);
      const from = body.translation();
      target = { x: from.x + D[dir][0] * 2, z: from.z + D[dir][1] * 2 };
      const frames = simulate(90), p = body.translation();
      const bump = (p.x - from.x) * D[dir][0] + (p.z - from.z) * D[dir][1] < 1.2;
      target = { x: p.x, z: p.z };
      return { frames, bump };
    },
    free: () => world.free(),
  };
}
