// Phase 10: custom challenges, lesson sheets and progress for this device.
import { SIZE, MISSIONS } from './program.mjs';
import { competenciesFor } from './curriculum.mjs';
import { escapeHtml as e } from './portfolio.mjs';
const cell = (text) => {
  const m = String(text).trim().match(/^([1-9])\s*,\s*([1-9])$/);
  if (!m || +m[1] > SIZE || +m[2] > SIZE) throw new Error(`Write squares as column,row from 1 to ${SIZE}. Check “${text}”.`);
  return [m[1] - 1, m[2] - 1];
};
const cells = (text) => String(text).split(/[;\s]+/).filter(Boolean).map((t) => cell(t).join(','));
/** Validates a teacher's challenge and checks that a path exists. */
export function makeMission({ title, goal, walls = '', objective = '' }) {
  const name = String(title ?? '').trim().slice(0, 40);
  if (!name) throw new Error('Give the challenge a title.');
  const g = cell(goal), w = cells(walls), end = g.join(',');
  if (end === '0,0' || w.includes('0,0') || w.includes(end)) throw new Error('Keep the start and goal open, and put the goal away from the start.');
  const seen = new Set(['0,0']), queue = [[0, 0]];
  for (const [x, y] of queue) for (const [a, b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
    const k = `${a},${b}`;
    if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && !w.includes(k) && !seen.has(k)) { seen.add(k); queue.push([a, b]); }
  }
  if (!seen.has(end)) throw new Error('The walls block every path to the goal.');
  return { id: 'custom-' + Date.now().toString(36), title: name, arena: 'land', goal: g, walls: w, objective: String(objective).trim().slice(0, 160) };
}
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('rlab-' + k)) ?? d; } catch { return d; } };
export const customMissions = () => read('custom', []);
const page = (title, body) => `<!doctype html><meta charset="utf-8"><title>${e(title)}</title><style>body{font:16px sans-serif;max-width:700px;margin:auto;padding:16px}.line{border-bottom:1px solid #555;height:32px}</style><h1>${e(title)}</h1>${body}`;
export function lessonPlan(m, grade) {
  const c = competenciesFor(grade).map((x) => `<li>${e(x.id)}: ${e(x.summary)}</li>`).join('') || '<li>Supplementary activity</li>';
  return page(`Lesson plan: ${m.title} (Grade ${grade})`, `<h2>Competencies</h2><ul>${c}</ul><h2>Objective</h2><p>${e(m.objective || 'Plan, build and test a program that reaches the goal.')}</p><h2>Flow (40 minutes)</h2><ol><li>5 min: show the arena and ask pupils to predict a route.</li><li>10 min: pairs write the steps on paper.</li><li>15 min: program, test with Step, and improve.</li><li>10 min: each pair explains one change they made.</li></ol><h2>Support and stretch</h2><p>Support: give the first two blocks. Stretch: solve it with fewer blocks.</p><h2>Assessment</h2><p>Score creativity, functionality, programming, problem-solving and understanding from 1 to 4.</p>`);
}
export const worksheet = (m) => page(`Worksheet: ${m.title}`, ['My name (first name only)', 'My plan, step by step', '', '', 'What happened when I tested', '', 'One thing I changed, and why', ''].map((q) => `<p>${q}</p><div class="line"></div>`).join(''));
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/html' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
export function startTeacher() {
  const $ = (s) => document.querySelector(s), all = () => [...MISSIONS, ...customMissions()];
  const pick = () => all().find((m) => m.id === $('#t-pick').value) ?? MISSIONS[0];
  const fill = () => $('#t-pick').replaceChildren(...all().map((m) => new Option(m.title, m.id)));
  function progress() {
    const done = read('done', []), tries = read('tries', {});
    $('#t-progress').replaceChildren(...all().map((m) => { const li = document.createElement('li'); li.textContent = `${m.title}: ${done.includes(m.id) ? 'completed' : 'not yet'}, ${tries[m.id] ?? 0} tries`; return li; }));
  }
  $('#t-add').onclick = () => {
    try {
      const m = makeMission({ title: $('#t-title').value, goal: $('#t-goal').value, walls: $('#t-walls').value, objective: $('#t-obj').value });
      localStorage.setItem('rlab-custom', JSON.stringify([...customMissions(), m]));
      fill(); progress(); dispatchEvent(new Event('rlab-missions')); $('#t-note').textContent = 'Added. Find it in Program.';
    } catch (err) { $('#t-note').textContent = err.message; }
  };
  $('#t-plan').onclick = () => download('lesson-plan.html', lessonPlan(pick(), Number($('#grade').value)));
  $('#t-sheet').onclick = () => download('worksheet.html', worksheet(pick()));
  addEventListener('hashchange', progress);
  fill(); progress();
}
