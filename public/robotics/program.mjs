// Phases 6-8: block interpreter, arenas and missions (pure, no DOM). Grid is 6x6; y grows downward.
export const SIZE = 6, MAX_STEPS = 200;
export const ARENAS = Object.freeze({
  mountain: { name:'Mountains', note:'Uphill travel costs more energy. Legs grip better than wheels.' },
  underwater: { name:'Underwater', note:'Thrusters hold depth against drag. Adjust the current.' },
  land:  { name:'Land', note:'No drift.' },
  water: { name:'Water', note:'A current pushes your robot south.' },
  air:   { name:'Air', note:'Wind pushes your robot east.' },
});
export const MISSIONS = Object.freeze([
  { id:'first', title:'First steps', arena:'land', goal:[3,0], walls:[] },
  { id:'pet', title:'Robot pet: walk to your friend', arena:'land', practice:'Robot pet', goal:[2,0], walls:[] },
  { id:'sort', title:'Recycling sorter', arena:'land', practice:'Recycling robot', goal:[3,0], walls:[], tasks:['1,0','2,0'], needs:'arm' },
  { id:'ridge', title:'Mountain pass', arena:'mountain', goal:[3,0], walls:['2,1'], practice:'Land rover', floor:0xa89984 },
  { id:'reef', title:'Reef explorer', arena:'underwater', goal:[2,0], walls:['1,1'], practice:'Robot boat', floor:0x0284c7 },
  { id:'corner', title:'Around the corner', arena:'land', goal:[2,2], walls:['3,0'] },
  { id:'loop', title:'Loop the path', arena:'land', goal:[5,0], walls:[], must:'repeat' },
  { id:'ocean', title:'Ocean cleaner', arena:'water', goal:[4,1], walls:[] },
  { id:'sky', title:'Sky delivery', arena:'air', goal:[4,2], walls:['2,1'] },
  { id:'rescue', title:'Rescue rover', arena:'land', goal:[2,3], walls:['3,0'], must:'blocked' },
  { id:'free-land', title:'Free sandbox: land', arena:'land', goal:null, walls:[] },
  { id:'free-water', title:'Free sandbox: water', arena:'water', goal:null, walls:[] },
  { id:'free-air', title:'Free sandbox: air', arena:'air', goal:null, walls:[] },
  { id:'maze', title:'Maze runner', arena:'land', goal:[2,2], walls:['1,0','1,1'] },
  { id:'space', title:'Space rover (low grip)', arena:'land', goal:[3,0], walls:[], grip:0.35, floor:0x94a3b8, practice:'Space rover' },
  { id:'farm', title:'Farm: water the plants', arena:'land', goal:[3,0], walls:[], tasks:['1,0','3,0'], needs:'arm', floor:0xd9a066, practice:'Farm planter' },
  { id:'home', title:'Smart home: pick up a toy', arena:'land', goal:[2,2], walls:[], tasks:['0,2'], needs:'arm', floor:0xfde68a, practice:'Rescue robot' },
  { id:'city', title:'Smart city: check the air', arena:'land', goal:[3,2], walls:['2,0','2,1'], tasks:['1,1'], needs:'sensor', floor:0xcbd5e1, practice:'Recycling robot' },
]);
const value = (e, c) => {
  if (!e) throw Object.assign(new Error('A block has an empty space. Fill it in.'), { block: null });
  if (e.t === 'num') return e.v;
  if (e.t === 'var') return c.vars[e.name] ?? 0;
  if (e.t === 'blocked') return c.blocked();
  if (e.t === 'goal') return c.atGoal();
  if (e.t === 'not') return !value(e.a, c);
  const a = value(e.a, c), b = value(e.b, c);
  return { '+': () => a + b, '-': () => a - b, '>': () => a > b, '<': () => a < b, '=': () => a === b, and: () => a && b, or: () => a || b }[e.t]();
};
/** Runs a tree of {op,id,...} nodes against a physics world. No eval: student programs are only data. */
export function run(program, mission, world) {
  const used = new Set();
  let steps = 0, bumps = 0, stopped = false;
  const vars = Object.create(null), trace = [];
  const c = { vars, blocked: () => (used.add('blocked'), world.blocked()), atGoal: world.atGoal };
  const log = (say, id, frames = []) => trace.push({ say, id, frames });
  const tick = () => { if (world.exhausted?.() || ++steps > MAX_STEPS) stopped = true; return !stopped; };
  const exec = (nodes) => {
    for (const n of nodes) {
      if (!tick()) return;
      used.add(n.op);
      if (n.op === 'repeat') { const k = value(n.times, c); for (let i = 0; i < k && tick(); i++) exec(n.body); }
      else if (n.op === 'until') { while (!c.atGoal() && tick()) exec(n.body); }
      else if (n.op === 'if') exec(value(n.test, c) ? n.body : n.other ?? []);
      else if (n.op === 'move') { const r = world.move(); if (r.bump) bumps++; log(r.bump ? 'Bump! Something is in the way.' : 'Move', n.id, r.frames); }
      else if (n.op === 'left' || n.op === 'right') log(`Turn ${n.op}`, n.id, world.turn(n.op === 'left' ? -1 : 1));
      else if (n.op === 'set' || n.op === 'change') { vars[n.name] = (n.op === 'change' ? vars[n.name] ?? 0 : 0) + value(n.value, c); log(`${n.name} is ${vars[n.name]}`, n.id); }
      else if (n.op === 'act') log(world.act() ? 'Task done' : 'Nothing to do here', n.id);
      else log(n.op === 'light' ? 'Light on' : 'Beep', n.id);
    }
  };
  exec(program);
  const reached = c.atGoal();
  const missing = mission.must && !used.has(mission.must) ? { repeat: 'a repeat block', blocked: 'the blocked-ahead sensor' }[mission.must] : null;
  return { energy: world.energy?.(), trace, reached, bumps, left: world.left(), passed: reached && !world.left() && !missing && !stopped, missing, stopped };
}

const minimumGrade = { corner:2, home:2, loop:3, maze:3, farm:3, ocean:3, sky:4, space:4, ridge:4, reef:4, rescue:5, city:5, sort:6 };
export const forGrade = grade => MISSIONS.filter(m => grade >= (minimumGrade[m.id] ?? 1));
