import { bandFor, BANDS, competenciesFor } from './curriculum.mjs';
import { viewFromHash, MISSIONS } from './views.mjs';
import { PARTS, byId, blocker } from './components.mjs';
import { startHologram } from './hologram.mjs';
const $ = (s) => document.querySelector(s);
const store = { get: (k, d) => { try { return localStorage.getItem('rlab-' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('rlab-' + k, v); } catch {} } };
const grade = $('#grade'), calm = $('#calm'), quality = $('#quality');
grade.value = store.get('grade', '1');
calm.checked = store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0') === '1';
quality.value = store.get('quality',store.get('low','0') === '1' ? 'low' : 'medium');
let holo;
function render() {
  const g = Number(grade.value), band = bandFor(g);
  document.body.classList.toggle('calm', calm.checked);
  $('#band').textContent = `${band[0].toUpperCase() + band.slice(1)} level. Blocks for this level: ${BANDS[band].blocks.join(', ')}.`;
  const list = (el, items) => el.replaceChildren(...items.map(([h, p]) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = h; li.append(b, p); return li; }));
  list($('#missionList'), MISSIONS.filter((m) => m.band === band).map((m) => [m.title, m.goal]));
  const c = competenciesFor(g);
  list($('#compList'), c.length ? c.map((x) => [x.id + ': ' + x.summary, x.lab]) : [['Supplementary activity', 'The MATATAG EPP guide starts at Grade 4.']]);
}
let studio, bench, coder, portfolio, teacher;
function route() {
  const hashView = viewFromHash(location.hash), view = hashView === 'simulate' ? 'code' : hashView;
  if (view === 'missions') portfolio ??= import('./portfolio.mjs').then((m) => m.startPortfolio()).catch(() => { portfolio = undefined; document.querySelector('#saveNote').textContent = 'Saving is not available in this browser.'; });
  if (view === 'teacher') teacher ??= import('./teacher.mjs').then((m) => m.startTeacher()).catch(() => { teacher = undefined; });
  if (view === 'code') coder ??= import('./coder.mjs').then((m) => m.startCoder()).catch(() => { coder = undefined; document.querySelector('#runNote').textContent = 'The programming studio could not start. Reload the page.'; });
  if (view === 'build') studio ??= import('./studio.mjs').then((m) => m.startStudio()).catch(() => { studio = undefined; document.querySelector('#checks').textContent = 'The studio could not start. 3D graphics may not be available on this device.'; });
  if (view === 'bench') { bench ??= import('./bench.mjs').then((m) => { m.startBench(); return m; }); bench.then((m) => m.refreshBlueprint()); }
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== view && !(view === 'code' && s.dataset.view === 'simulate');
  for (const a of document.querySelectorAll('nav a[href^="#"]')) a.hash === '#' + hashView ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current');
}
grade.onchange = () => { store.set('grade', grade.value); render(); };
calm.onchange = () => { store.set('calm', calm.checked ? '1' : '0'); render(); };
quality.onchange = () => { store.set('quality',quality.value); holo?.resize(); };
addEventListener('hashchange', route);
render(); route();
const fitted = new Set(PARTS.map((p) => p.id));
let part = null;
const hush = () => window.ScholiVoice?.stop();
function press(id, on) { $(id).setAttribute('aria-pressed', String(on)); }
function pick(id) {
  hush(); part = id; const p = byId(id);
  holo?.select(id); press('#demo', false); press('#solo', false); holo?.solo(false);
  $('#info').hidden = false; $('#partName').textContent = p.name; $('#partText').textContent = `${p.what} ${p.does}`;
  refresh();
}
function refresh() {
  for (const b of $('#partList').children) { b.setAttribute('aria-pressed', String(b.dataset.id === part)); b.classList.toggle('off', !fitted.has(b.dataset.id)); }
  if (part) $('#fit').textContent = fitted.has(part) ? 'Remove part' : 'Add part';
  $('#why').textContent = '';
}
$('#partList').replaceChildren(...PARTS.map((p) => { const b = document.createElement('button'); b.textContent = p.name; b.dataset.id = p.id; b.onclick = () => pick(p.id); return b; }));
$('#say').onclick = () => { const text = `${$('#partName').textContent}. ${$('#partText').textContent}`; if (window.ScholiVoice) ScholiVoice.speak(text, { style: 'natural', onstate: (state, message) => { if (state === 'error') $('#why').textContent = message || 'This device could not read the text aloud.'; } }); };
$('#demo').onclick = () => { if (!fitted.has(part)) { $('#why').textContent = 'Add the part to see it move.'; return; } press('#demo', holo?.demo($('#demo').getAttribute('aria-pressed') !== 'true') ?? false); };
$('#solo').onclick = () => { const on = $('#solo').getAttribute('aria-pressed') !== 'true'; press('#solo', on); holo?.solo(on); };
$('#fit').onclick = () => {
  const why = blocker(part, fitted); if (why) { $('#why').textContent = why; return; }
  if (!fitted.delete(part)) fitted.add(part);
  holo?.demo(false); press('#demo', false); holo?.fit(fitted); refresh();
};
$('#projection').onclick=()=>{
  const on=$('#projection').getAttribute('aria-pressed')!=='true';
  holo.projection(on);
  press('#projection',on);
};
$('#hin').onclick = () => holo?.zoom(-0.7); $('#hout').onclick = () => holo?.zoom(0.7);
$('#explode').oninput = (e) => holo?.explode(Number(e.target.value));
addEventListener('hashchange', hush); addEventListener('pagehide', hush);
$('.skip').onclick = e => {e.preventDefault();$('#workspace').focus();};
let loading=false;
function showLab(){
 if(loading || viewFromHash(location.hash)!=='lab') return;
 loading=true;
 startHologram($('#holo'), { calm: () => calm.checked, pick })
  .then((h) => { holo = h; $('#projection').disabled=false; h.fit(fitted); h.explode(Number($('#explode').value)); if (part) h.select(part); $('#holoNote').textContent = 'Tap a part. Drag to rotate, scroll or use plus and minus to zoom.'; })
  .catch(() => { $('#holoNote').textContent = '3D view is not available on this device. Part descriptions still work.'; });

}
addEventListener('hashchange',showLab); showLab();

const manual = $('.fieldGuide');
const projects = {
  beginner: ['Light up a rover', 'Choose Land rover. Add an LED light. Tap Run my robot. Can you find all three stars?'],
  intermediate: ['Make a square', 'Build a rover. In Program, repeat a move and a right turn four times. Pick an open space. Does the rover return to the start?'],
  advanced: ['Teach a rover to avoid walls', 'Use the rover’s sensor. In Program, add If blocked and a right turn. Add Else and a move. Repeat the test. How few turns can you use?']
};
function updateGuide() {
  const [title, task] = projects[bandFor(Number(grade.value))];
  $('#guideLevel').textContent = 'Grade ' + grade.value;
  $('#projectTitle').textContent = title;
  $('#projectTask').textContent = task;
}
updateGuide();
grade.addEventListener('change',updateGuide);
manual.addEventListener('click', e => {
  if (e.target.closest('a')) manual.open = false;
});
$('#readGuide').onclick = () => {
  const text = ['#projectTitle','#projectTask','.manualBody ol'].map(s => $(s).textContent).join('. ');
  window.ScholiVoice?.speak(text,{style:'natural'});
};

document.querySelector('#journey').onclick=async()=>{
  const routed=new Promise(resolve=>addEventListener('hashchange',resolve,{once:true}));
  location.hash='build';
  await routed;
  await studio;
  if(location.hash!=='#build')return;
  const pilot=document.querySelector('#pilotRobot');
  if(pilot.disabled)document.querySelector('#checks').scrollIntoView({block:'center'});
  else pilot.click();
};
