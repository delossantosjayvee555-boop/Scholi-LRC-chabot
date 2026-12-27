// Invention studio model: plain data, validation and templates. No DOM, no 3D.
export const TYPES = Object.freeze({ body:'Body', head:'Head', eye:'Eye', arm:'Arm', leg:'Leg', wheel:'Wheel', wing:'Wing', propeller:'Propeller', motor:'Motor', battery:'Battery', board:'Microcontroller', sensor:'Sensor', light:'LED light' });
export const SHAPES = ['box','ball','cylinder','cone'], MATERIALS = ['plastic','metal','glass','glow'], PATTERNS = ['plain','stripes','dots'];
export const HOME = { body:[0,0,0], head:[0,1,0], eye:[0.25,1.1,0.5], arm:[1,0,0], leg:[0.4,-1,0], wheel:[0.95,-0.7,0], wing:[1.5,0.2,0], propeller:[0,1.7,0], motor:[0.65,-0.7,0], battery:[0,0,-0.65], board:[0,0,0.6], sensor:[0,1.5,0.35], light:[0,0.35,0.65] };
export const SHAPEABLE = ['body','head','eye','arm','leg','wing','sensor','light'];
export const PERSONALITIES = Object.freeze({ Helpful:'How can I help you today?', Curious:'I wonder what we will discover.', Brave:'I am ready for a hard mission.', Cheerful:'What a great day to invent!', Calm:'Let us take it one step at a time.' });
export const greeting = (name, personality, purpose) => `Hello, I am ${String(name).trim() || 'your robot'}. ${PERSONALITIES[personality] ?? PERSONALITIES.Helpful}${String(purpose).trim() ? ` My job: ${String(purpose).trim()}` : ''}`;
const round = ['eye','light'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
export function part(type, pos = HOME[type], extra = {}) {
  if (!TYPES[type]) throw new RangeError('Unknown part');
  const p = { type, x:pos[0], y:pos[1], z:pos[2], color:'#38bdf8', material:'plastic', pattern:'plain', shape:round.includes(type) ? 'ball' : 'box', sx:1, sy:1, sz:1, rx:0, ry:0, rz:0, ...extra };
  // Designs saved before rotation existed stored 'box' for round parts.
  if (round.includes(type) && extra.shape === 'box' && extra.rx === undefined) p.shape = 'ball';
  for (const k of ['rx','ry','rz']) p[k] = clamp(p[k], -180, 180);
  for (const k of ['x','y','z']) p[k] = clamp(p[k], -3, 3);
  for (const k of ['sx','sy','sz']) p[k] = clamp(p[k], 0.4, 2.5);
  return p;
}
/** Friendly build checks. An empty list means the design passes. */
export function check(parts) {
  const n = (t) => parts.filter((p) => p.type === t).length, out = [];
  if (!n('body')) out.push('Add a body to hold your parts.');
  if (['motor','sensor','light','board','propeller'].some(n) && !n('battery')) out.push('Add a battery: electric parts need power.');
  if (n('sensor') && !n('board')) out.push('Add a microcontroller so the sensor has something to tell.');
  if (n('wheel') + n('propeller') > n('motor')) out.push('Give each wheel and propeller its own motor.');
  if (parts.some((p) => p.type !== 'body' && !parts.some((q) => q !== p && Math.hypot(p.x-q.x, p.y-q.y, p.z-q.z) < 2))) out.push('A part is floating far from the others. Move it closer.');
  return out;
}
const pair = (t, [x,y,z], e) => [part(t, [-x,y,z], e), part(t, [x,y,z], e)];
const core = (color, extra) => [part('body', HOME.body, { color, ...extra }), part('battery'), part('board')];
const wheels = () => [...pair('wheel', [0.95,-0.7,0], { color:'#334155' }), ...pair('motor', [0.65,-0.7,0])];
const face = (color) => [part('head', HOME.head, { color }), ...pair('eye', [0.25,1.1,0.5], { color:'#0f172a' })];
const rotor = (x) => [part('propeller', [x,1,0]), part('motor', [x,0.6,0])];
export const TEMPLATES = Object.freeze({
  'Land rover': () => [...core('#38bdf8'), ...wheels(), part('sensor', [0,0.7,0.35])],
  'Flying drone': () => [...core('#a78bfa', { sy:0.5 }), ...rotor(-1.2), ...rotor(1.2)],
  'Robot boat': () => [...core('#0ea5e9', { sx:1.6, sy:0.5, sz:1.4 }), ...rotor(0)],
  'Amphibious explorer': () => [...core('#14b8a6', { shape:'cylinder' }), ...wheels(), ...rotor(0)],
  'Home cleaner': () => [...core('#f472b6', { shape:'cylinder', sx:1.5, sy:0.5 }), ...wheels(), part('sensor', [0,0.4,0.5])],
  'Robot pet': () => [...core('#fbbf24', { sz:1.4 }), ...face('#fbbf24'), ...pair('leg', [0.45,-0.9,0.5]), ...pair('leg', [0.45,-0.9,-0.5])],
  'Humanoid helper': () => [...core('#60a5fa'), ...face('#e2e8f0'), ...pair('arm', [1,0,0]), ...pair('leg', [0.4,-1,0])],
  'Factory arm': () => [...core('#f97316', { sy:0.5, sx:1.5 }), part('arm', [0,0.9,0], { sy:1.8 })],
  'Farm planter': () => [...core('#65a30d'), ...wheels(), part('arm', [0,0.8,0.3])],
  'Recycling robot': () => [...core('#16a34a', { sy:1.4 }), ...wheels(), ...pair('arm', [1,0.2,0.2]), part('sensor', [0,1,0.35])],
  'Space rover': () => [...core('#cbd5e1', { material:'metal', sx:1.3 }), ...wheels(), part('sensor', [0,1,0.35]), ...pair('wing', [1.6,0.3,0], { color:'#1e3a8a' })],
  'Rescue robot': () => [...core('#ef4444'), ...wheels(), part('arm', [1,0.2,0]), part('light', [0,0.65,0.4], { color:'#fde047', material:'glow' })],
  'Fantasy flyer': () => [...core('#c084fc', { shape:'ball' }), ...face('#f9a8d4'), ...pair('wing', [1.5,0.3,0], { material:'glass' })],
  'Free invention': () => [],
});
