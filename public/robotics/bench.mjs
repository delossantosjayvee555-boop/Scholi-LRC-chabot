import { DEVICES, JOBS, solve, estimate } from './engineering.mjs';
import { TYPES } from './design.mjs';
const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text) n.textContent = text; return n; };
const pinAt = (id) => { const [d, p] = id.split('.'), dev = DEVICES[d]; return [dev.at[0] + 12 + dev.pins.indexOf(p) * 26, dev.at[1] + 40]; };
const label = (id) => { const [d, p] = id.split('.'); return `${DEVICES[d].name} ${p}`; };
// Base width, height and depth of each part, matching the studio.
const SIZE = { body:[1.2,1.2,0.96], head:[0.8,0.8,0.64], eye:[0.24,0.24,0.24], arm:[0.25,1.1,0.25], leg:[0.3,0.9,0.3], wheel:[0.25,0.8,0.8], wing:[1.6,0.08,0.7], propeller:[1.3,0.06,0.18], motor:[0.4,0.36,0.36], battery:[0.8,0.45,0.35], board:[0.7,0.5,0.08], sensor:[0.6,0.25,0.2], light:[0.28,0.28,0.28] };
let wires = [], closed = false, from = null, job = 'Free wiring', history = [];
function draw() {
  const r = solve(wires, closed), svg = $('#circuit'), focused = document.activeElement?.dataset?.pin;
  svg.replaceChildren();
  const live = { motor: r.motor !== 'off', led: r.led, board: r.board, sensor: r.sensor };
  for (const [d, dev] of Object.entries(DEVICES)) svg.append(el('rect', { x: dev.at[0] - 4, y: dev.at[1], width: 110, height: 68, rx: 8, class: live[d] ? 'device on' : 'device' }), el('text', { x: dev.at[0] + 4, y: dev.at[1] + 17 }, dev.name));
  for (const [a, b] of wires) { const [x1, y1] = pinAt(a), [x2, y2] = pinAt(b); svg.append(el('line', { x1, y1, x2, y2, class: r.short ? 'wire bad' : 'wire' })); }
  for (const [d, dev] of Object.entries(DEVICES)) {
    for (const p of dev.pins) {
      const id = `${d}.${p}`, [cx, cy] = pinAt(id);
      const c = el('circle', { cx, cy, r: 10, class: from === id ? 'pin sel' : 'pin', tabindex: 0, role: 'button', 'aria-label': label(id), 'data-pin': id });
      c.onclick = () => connect(id); c.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); connect(id); } };
      svg.append(c, el('text', { x: cx, y: cy + 21, class: 'pinname' }, p));
    }
  }
  if (focused) svg.querySelector(`[data-pin="${focused}"]`)?.focus();
  $('#wires').replaceChildren(...wires.map((x, i) => { const b = document.createElement('button'); b.textContent = `✕ ${label(x[0])} to ${label(x[1])}`; b.onclick = () => { change(); wires.splice(i, 1); draw(); }; return b; }));
  $('#power').textContent = closed ? 'Switch is ON' : 'Switch is OFF';
  $('#power').setAttribute('aria-pressed', String(closed));
  $('#result').textContent = (r.short ? 'Short circuit! The battery + and - are joined. Remove that path.' : `Controller ${r.board ? 'on' : 'off'}. Motor ${r.motor}. LED ${r.led ? 'lit' : 'off'}. Sensor ${r.reading ? 'sending a signal' : r.sensor ? 'powered, not connected to IN' : 'off'}.`) + (JOBS[job].done(r, wires) ? ' ✅ Job complete!' : '');
  $('#undoWire').disabled = !history.length;
}
const change = () => history.push(wires.map((x) => [...x]));
function connect(id) {
  if (!from) from = id;
  else { if (from !== id && !wires.some((x) => x.includes(from) && x.includes(id))) { change(); wires.push([from, id]); } from = null; }
  draw();
}
function load(name) { job = name; wires = JOBS[name].start.map((x) => [...x]); history = []; from = null; closed = false; $('#goal').textContent = JOBS[name].goal; draw(); }
function diagnose() {
  const r = solve(wires, true), tips = [];
  if (r.short) tips.push('Follow the wires from battery + to battery -. Nothing is using the power on the way.');
  else {
    if (!closed) tips.push('The switch is off.');
    if (!r.board) tips.push('The controller needs VCC to the + side and GND to the - side.');
    if (r.motor === 'off') tips.push('The motor needs a complete loop: one pin to +, the other to -.');
    if (r.motor === 'backward') tips.push('The motor pins are swapped.');
  }
  $('#tips').textContent = tips.join(' ') || 'Power, controller and motor look fine.';
}
export function refreshBlueprint() {
  let parts = [], name = '';
  try { const d = JSON.parse(localStorage.getItem('rlab-design')); parts = d.parts; name = d.name; } catch {}
  const svg = $('#blueprint'); svg.replaceChildren();
  const spread = $('#spread').checked ? 1.5 : 1;
  for (const [title, ox, v] of [['Front view', 90, 'y'], ['Top view', 270, 'z']]) {
    svg.append(el('text', { x: ox, y: 14, class: 'pinname' }, title));
    parts.forEach((p, i) => {
      const x = ox + p.x * spread * 24, y = 110 + (v === 'y' ? -p.y : p.z) * spread * 24;
      const [w, h, d] = SIZE[p.type], bw = w * (p.sx ?? 1) * 24, bh = (v === 'y' ? h * (p.sy ?? 1) : d * (p.sz ?? 1)) * 24;
      const round=p.shape==='ball'||(v==='z'&&['cylinder','cone'].includes(p.shape));
      const box = el('rect', { x: x - bw / 2, y: y - bh / 2, width: bw, height: bh,
        rx:round?bw/2:1,ry:round?bh/2:1,fill:/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#59dafa',class:'outline' }); box.append(el('title', {}, TYPES[p.type]));
      svg.append(box, el('text', { x, y: y + 4, class: 'pinname' }, String(i + 1)));
    });
  }
  $('#legend').textContent = parts.length ? `${name || 'Your robot'}: ${parts.map((p, i) => `${i + 1} ${TYPES[p.type]}`).join(', ')}` : 'Build a robot in Construct to see its blueprint.';
  const e = estimate(parts);
  $('#stats').textContent = `Mass about ${e.grams} g. Speed score ${e.speed} of 100. Battery about ${e.minutes} minutes. Balance: ${e.stability}.`;
}
export function startBench() {
  $('#job').replaceChildren(...Object.keys(JOBS).map((k) => new Option(k, k)));
  $('#job').onchange = (e) => load(e.target.value);
  $('#power').onclick = () => { closed = !closed; draw(); };
  $('#undoWire').onclick = () => { wires = history.pop() ?? wires; draw(); };
  $('#resetWire').onclick = () => { load(job); $('#tips').textContent = ''; };
  $('#scan').onclick = diagnose; $('#spread').onchange = refreshBlueprint;
  load('Free wiring');
}
