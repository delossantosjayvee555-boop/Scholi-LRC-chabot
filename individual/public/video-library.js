/* Browse page for the Scholi Video Library. Uses the same card as the chat panel. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let page = 1, shown = 0;
  const FACULTY = ['Lesson Planning', 'Differentiated Instruction', 'Classroom Management', 'Assessment', 'Inclusive Education', 'Professional Development', 'Teaching Strategies'];
  const SUBJECTS = ['English', 'Filipino', 'Mathematics', 'Science', 'Araling Panlipunan', 'Christian Living', 'MAPEH', 'EPP / TLE', 'GMRC / Values', 'Computer', 'STEM / Robotics', 'Stories & Read-Aloud', 'Research', 'Library Skills'];
  function subjects() {
    const keep = $('subject').value, all = $('role').value === 'faculty' ? [...FACULTY, ...SUBJECTS] : SUBJECTS;
    $('subject').replaceChildren(new Option('All subjects', ''), ...all.map((s) => new Option(s, s))); $('subject').value = keep;
  }
  async function load(more) {
    const V = window.ScholiVideos; page = more ? page + 1 : 1; if (!more) { $('list').replaceChildren(); shown = 0; }
    const q = new URLSearchParams({ page: String(page), limit: '12', role: $('role').value });
    for (const k of ['q', 'grade', 'subject', 'lang', 'kind']) if ($(k).value.trim()) q.set(k, $(k).value.trim());
    $('status').textContent = 'Loading\u2026';
    const r = await fetch('/api/videolib/browse?' + q).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (!r) { $('status').textContent = 'The library could not be reached. Try again soon.'; return; }
    for (const v of r.items) $('list').append(V.card(v));
    shown += r.items.length;
    $('status').textContent = r.total ? `${shown} of ${r.total} videos` : 'No approved videos match yet. Ask your librarian to add some.';
    $('more').hidden = shown >= r.total;
  }
  function start() {
    const p = window.ScholiVideos.prefs(); $('role').value = p.role; if (p.grade) $('grade').value = p.grade; if (p.lang) $('lang').value = p.lang;
    subjects(); $('role').onchange = subjects;
    $('f').onsubmit = (e) => { e.preventDefault(); load(false); };
    $('more').onclick = () => load(true); load(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
