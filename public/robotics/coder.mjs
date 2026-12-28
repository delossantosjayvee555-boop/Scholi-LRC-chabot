import { customMissions } from './teacher.mjs';
import { LEARN, feedback } from './coach.mjs';
import { loadBlockly, toTree } from './blocks.mjs';
import { ARENAS, MISSIONS, forGrade, run } from './program.mjs';
import { physicsWorld, specs, cannot } from './sim.mjs';
import { startView } from './view3d.mjs';
import { TEMPLATES, part } from './design.mjs';
import { bandFor, BANDS } from './curriculum.mjs';
const $ = (s) => document.querySelector(s);
const read = (k) => { try { return JSON.parse(localStorage.getItem('rlab-' + k)) ?? []; } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem('rlab-' + k, JSON.stringify(v)); } catch {} };
export async function startCoder() {
  const R = await import('/vendor/rapier/rapier.mjs'); await R.init();
  const view = startView($('#arena')), B = await loadBlockly(), ws = B.workspace;
  let timer, pending = null, at = 0, hint = 0, tries = (() => { const t = read('tries'); return Array.isArray(t) ? {} : t; })();
  const all = () => [...forGrade(Number($('#grade').value)), ...customMissions()];
  const learn = (m) => LEARN[m.id] ?? { goal: m.objective || 'Reach the goal.', hints: ['Plan the route square by square.', 'Press Step and watch each block.'] };
  const mission = () => all().find((m) => m.id === $('#mission').value) ?? MISSIONS[0];
  const button = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; return b; };
  function robot() {
    try { const d = JSON.parse(localStorage.getItem('rlab-design')); if (d?.parts?.length) return { parts: d.parts.map((p) => part(p.type, [p.x, p.y, p.z], p)) }; } catch {}
    const name = mission().practice ?? { land: 'Land rover', water: 'Robot boat', air: 'Flying drone' }[mission().arena];
    return { parts: TEMPLATES[name](), practice: name };
  }
  const world = () => physicsWorld(R, mission(), specs(robot().parts), Number($('#strength').value));
  function draw(running = false) { const w = world(); view.load(mission(), robot().parts, w.pose(), running); w.free(); }
  let worker;
  const stop = () => { clearTimeout(timer); worker?.terminate(); worker = null; };
  const reset = () => { stop(); pending = null; ws.highlightBlock(null); draw(); };
  try { const saved = read('blocks'); if (saved.blocks) B.load(saved); } catch { ws.clear(); B.start(); }
  ws.addChangeListener((e) => { if (!e.isUiEvent) { write('blocks', B.save()); stop(); pending = null; } });
  const stack = [];
  const position = document.createElement('span');
  position.setAttribute('role', 'status');
  const where = () => {
    position.textContent = stack.length ? stack.map(({parent, branch}) =>
      parent.type.slice(2) + (branch === 'ELSE' ? ' else' : ' body')).join(' / ') : 'Main sequence';
  };
  function append(type, inputs) {
    if (stack.some(s => s.parent.isDisposed())) stack.length = 0;
    const {parent, branch} = stack.at(-1) ?? {};
    const block = B.append(type, inputs, parent, branch);
    if (block.getInput('DO')) stack.push({parent:block, branch:'DO'});
    where();
  }
  function palette() {
    const band = bandFor(Number($('#grade').value));
    B.toolbox(band);
    stack.length = 0;
    where();
    const number = document.createElement('input');
    number.type = 'number'; number.min = 0; number.max = 20; number.value = 3;
    number.setAttribute('aria-label', 'Count or counter value');
    const amount = () => ({block:{type:'r_num',fields:{N:Math.max(0,Math.min(20,Math.floor(Number(number.value))))}}});
    const extra = [];
    if (band !== 'beginner') {
      extra.push('Count', number, button('Repeat count', () => append('r_repeat',{TIMES:amount()})));
      if (band === 'advanced') extra.push(
        button('Repeat until goal', () => append('r_until')),
        button('If blocked', () => append('r_if',{TEST:{block:{type:'r_blocked'}}})),
        button('Else', () => {
          const group = stack.at(-1);
          if (group?.parent.type !== 'r_if') { position.textContent = 'Open an If block first.'; return; }
          group.branch = 'ELSE'; where();
        }),
        button('Set counter', () => append('r_set',{VALUE:amount()})),
        button('Change counter', () => append('r_change',{VALUE:amount()})),
        button('Repeat counter', () => append('r_repeat',{TIMES:{block:{type:'r_var'}}})));
      extra.push(button('End group', () => { stack.pop(); where(); }), position);
    }
    $('#quick').replaceChildren(...actions, ...extra);
  }
  function choose() {
    const lesson = learn(mission());
    $('#walkthrough').replaceChildren(...['Read the goal and point to the destination.', ...lesson.hints, 'Use Step to check each block. Change one thing and run again.'].map(text => {
      const li = document.createElement('li'); li.textContent = text; return li;
    }));
     hint = 0; reset(); const r = robot(); const m = mission(), a = ARENAS[m.arena]; $('#strength').disabled = ['land','mountain'].includes(m.arena); $('#objective').textContent = `Objective: ${learn(m).goal} Success: ${m.goal ? 'reach the yellow spot' : 'explore freely'}${m.tasks ? ' and use your tool on every green marker' : ''}${m.must ? ' using the required block' : ''}.`; $('#runNote').textContent = `${a.name}: ${m.goal ? 'reach the yellow spot.' : 'free play, no goal.'} ${a.note}${r.practice ? ` Practice robot: ${r.practice}. Build your own in Construct.` : ''}${m.must ? ' Use: ' + ({ repeat: 'repeat', blocked: 'blocked ahead?' }[m.must] ?? m.must) + '.' : ''}`; }
  function marks() {
    const done = read('done'), keep = $('#mission').value;
    $('#mission').replaceChildren(...all().map((m) => new Option(`${done.includes(m.id) ? '✔ ' : ''}${m.title}`, m.id)));
    if (all().some(m => m.id === keep)) $('#mission').value = keep;
  }
  function prepare(auto) {
    if (pending) return pending;
    let w;
    try {
      const why = cannot(specs(robot().parts), mission().arena, mission().needs); if (why) throw new Error(why);
      const { tree, loose } = toTree(ws); if (!tree.length) throw new Error('Snap blocks under "when run" first.');
      draw(true);
      if (window.Worker) {
        worker = new Worker(new URL('./physics-worker.mjs',import.meta.url),{type:'module'});
        worker.onmessage = ({data}) => {
          stop(); pending = {...data, loose}; at = 0; next(auto);
        };
        worker.onerror = () => { stop(); $('#runNote').textContent = 'Simulation failed. Reload to retry.'; };
        worker.postMessage({mission:mission(),tree,design:specs(robot().parts),strength:Number($('#strength').value)});
        return null;
      }
      w = world(); pending = { ...run(tree, mission(), w), loose }; at = 0; return pending;
    } catch (e) { $('#runNote').textContent = e.message; if (e.block) ws.highlightBlock(e.block); return null; }
    finally { w?.free(); }
  }
  let audio;
  function beep() {
    try { audio ??= new AudioContext(); const o = audio.createOscillator(), v = audio.createGain(); v.gain.value = 0.1; o.connect(v).connect(audio.destination); o.frequency.value = 660; o.start(); o.stop(audio.currentTime + 0.2); } catch {}
  }
  function next(auto) {
    const r = pending, s = r.trace[at++];
    if (s) {
      ws.highlightBlock(s.id); $('#runNote').textContent = s.say;
      let i = $('#calm').checked ? Math.max(0, s.frames.length - 1) : 0;
      if (s.say === 'Beep') { beep(); $('#runNote').textContent = 'Beep (sound)'; }
      view.flash(s.say === 'Light on');
      const frame = () => { if (i < s.frames.length) { view.place(s.frames[i++]); timer = setTimeout(frame, 80 / Number($('#speed').value)); } else if (auto) timer = setTimeout(() => next(true), 250 / Number($('#speed').value)); };
      return frame();
    }
    pending = null; ws.highlightBlock(null);
    const id = mission().id; tries[id] = (tries[id] ?? 0) + 1; write('tries', tries);
    $('#runNote').textContent = !mission().goal ? 'Program finished. What will you try next?' : (r.passed ? 'Mission complete! ' : '') + feedback(r, tries[id]) + (r.loose ? ' Some blocks are not connected, so they did not run.' : '');
    $('#runNote').textContent += ' Energy left: ' + r.energy + ' units.';
    if (r.passed) { write('done', [...new Set([...read('done'), mission().id])]); marks(); }
  }
  $('#run').onclick = () => { stop(); pending = null; if (prepare(true)) next(true); };
  $('#step').onclick = () => { stop(); if (prepare(false)) next(false); };
  $('#hint').onclick = () => { const h = learn(mission()).hints; $('#runNote').textContent = h[Math.min(hint++, h.length - 1)]; };
  $('#tutor').onclick = async () => {
    const m = mission(), grade = Number($('#grade').value);
    if (!LEARN[m.id]) return $('#hint').click();
    $('#tutor').disabled = true;
    try {
      const response = await fetch('/api/robotics/tutor', {method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({id:m.id,grade}),signal:AbortSignal.timeout(8500)});
      const result = await response.json();
      if (!response.ok || !result.hint) throw Error();
      if (m.id === mission().id && !pending && !worker) $('#runNote').textContent = (result.ai?'AI hint: ':'Hint: ')+result.hint;
    } catch { if (m.id === mission().id && !pending && !worker) $('#hint').click(); }
    finally { $('#tutor').disabled = false; }
  };
  $('#quality').addEventListener('change', () => view.resize());
  $('#camera').onclick = () => view.camera();
  $('#strength').oninput = reset;
  $('#stop').onclick = reset;
  $('#clear').onclick = () => { stack.length = 0; where(); ws.clear(); B.start(); reset(); };
  $('#mission').onchange = choose;
  $('#grade').addEventListener('change', () => { palette(); marks(); choose(); });
  addEventListener('hashchange', () => { stop(); requestAnimationFrame(() => { B.resize(); if (location.hash === '#code' || location.hash === '#simulate') { reset(); view.resize(); } }); });
  const actions = [...[['r_move', 'Add move'], ['r_left', 'Add left turn'], ['r_right', 'Add right turn'], ['r_act', 'Add use tool'], ['r_light', 'Add light'], ['r_sound', 'Add beep']].map(([type, label]) => button(label, () => append(type))), button('Remove last', () => { stack.length = 0; B.removeLast(); where(); })];
  addEventListener('rlab-missions', marks);
  marks(); palette(); choose(); B.resize(); view.resize();
}
