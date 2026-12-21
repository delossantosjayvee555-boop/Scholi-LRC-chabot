/* Teacher's Toolkit interface. Everything is saved in this browser only. */
(function () {
  'use strict';
  const T = window.ScholiTeacher, X = window.ScholiExport, esc = T.esc;
  const $ = (id) => document.getElementById(id);
  const val = (id) => $(id).value.trim();
  const KEY = 'scholi_teacher_v1';
  const blank = () => ({ classes: [], tasks: [], plans: [], bow: {}, names: {}, notes: [], drafts: {}, bank: [], reflections: [], resLists: [], seating: {}, bowMeta: {}, bowHistory: {}, exports: [] });
  let data = blank();
  let damaged = false, stale = false, warned = false;
  try { data = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { damaged = true; try { localStorage.setItem(KEY + '_corrupt', localStorage.getItem(KEY)); } catch (x) { /* blocked */ } }
  const notice = (t) => { const p = document.createElement('p'); p.setAttribute('role', 'alert'); p.textContent = t; p.style.cssText = 'margin:0;padding:10px 16px;background:#fff3c4;color:#222;font-weight:600'; document.body.prepend(p); };
  if (damaged) notice('Saved work could not be read. A copy was kept in this browser. Restore your latest backup file.');
  window.addEventListener('storage', (e) => { if (!stale && (e.key === KEY || e.key === null)) { stale = true; notice('Your work changed in another tab. Saving is paused here so nothing gets overwritten. Copy any new typing, then reload this page.'); } });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-act=backup]')) try { localStorage.setItem(KEY + '_backup', Date.now()); } catch (x) { /* blocked */ } });
  try { const size = (localStorage.getItem(KEY) || '').length, last = +localStorage.getItem(KEY + '_backup') || 0;
    if (size > 1400000) notice('Your saved work is very large and may not fit in cloud saving. Download a backup and remove old items.');
    else if (size > 3000 && Date.now() - last > 14 * 864e5) notice('Reminder: download a backup. None was made from this browser in the last 14 days.'); } catch (e) { /* blocked */ }
  const save = () => {
    if (stale) return false;
    try { localStorage.setItem(KEY, JSON.stringify(data)); warned = false; return true; }
    catch (e) { if (!warned) { warned = true; alert('This browser could not save (storage full or blocked). Download a backup now.'); } return false; }
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const className = (c) => [c.grade, c.subject, c.section].filter(Boolean).join(' · ');
  const classById = (id) => data.classes.find((c) => c.id === id);
  const li = (html, cls) => '<li' + (cls ? ' class="' + cls + '"' : '') + '>' + html + '</li>';
  const empty = (t) => '<p class="small">' + t + '</p>';
  const x = (attr, id) => '<button type="button" class="mini" data-' + attr + '="' + id + '" aria-label="Remove">✕</button>';

  /* ---------- tabs ---------- */
  function go(name) {
    const tab = document.querySelector('[data-tab="' + name + '"]') || document.querySelector('[data-tab]');
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === tab)));
    document.querySelectorAll('.pane').forEach((p) => { p.hidden = p.id !== tab.dataset.tab; });
    history.replaceState(null, '', '#' + tab.dataset.tab);
  }

  /* ---------- shared preview + export bar ---------- */
  const flash = (b, t) => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1600); };
  function selectDoc(doc) { const r = document.createRange(); r.selectNodeContents(doc); const g = getSelection(); g.removeAllRanges(); g.addRange(r); }
  async function copyRich(doc, blocks, b) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([doc.innerHTML], { type: 'text/html' }), 'text/plain': new Blob([T.toText(blocks)], { type: 'text/plain' }) })]);
      flash(b, 'Copied ✓');
    } catch (e) { selectDoc(doc); flash(b, 'Selected: press Ctrl+C'); }
  }
  async function teamsHelp(out, o) {
    const file = o && o.file;
    let box = out.querySelector('.teams');
    if (!box) { box = document.createElement('div'); box.className = 'suggest teams'; box.setAttribute('role', 'status'); out.insertBefore(box, out.querySelector('.doc')); }
    box.textContent = 'Checking…';
    let msg = 'Export to Microsoft Teams is not available yet.';
    try { const j = await (await fetch('/api/teacher/microsoft')).json(); if (j && j.message) msg = j.message; } catch (e) { /* keep default */ }
    box.innerHTML = esc(msg) + '<div class="small">1. Choose <strong>Word</strong> or <strong>PowerPoint</strong> above and save the file' + (file ? ' (' + esc(file) + ')' : '') + '. 2. In Teams open your class channel, then <strong>Files</strong> and <strong>Upload</strong>. 3. For an assignment, create the draft assignment yourself and attach the file. Do not upload answer keys to a channel your learners can open.</div>';
  }
  /** Every file this document can become. Download buttons and the Teams panel use the same list. */
  function formatsOf(blocks, name, opts) {
    const file = (name || 'scholi').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'scholi';
    const f = [
      { id: 'docx', label: 'Word (.docx)', name: file + '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', make: () => T.toDocx(blocks, X.zipStore, opts.landscape) },
      { id: 'md', label: 'Markdown', name: file + '.md', mime: 'text/markdown;charset=utf-8', make: () => T.toMarkdown(blocks) },
      { id: 'html', label: 'HTML', name: file + '.html', mime: 'text/html;charset=utf-8', make: () => T.toHtmlPage(blocks, name) },
      { id: 'txt', label: 'Text', name: file + '.txt', mime: 'text/plain;charset=utf-8', make: () => T.toText(blocks) }
    ];
    if (opts.slides) f.splice(1, 0, { id: 'pptx', label: 'PowerPoint (.pptx)', name: file + '.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', make: () => T.pptx(opts.slides, X.zipStore, opts.deckTitle || name) });
    if (opts.csv) f.push({ id: 'csv', label: 'Excel (CSV)', name: file + '.csv', mime: 'text/csv;charset=utf-8', make: () => csv(opts.csv) });
    if (opts.pack) f.push({ id: 'zip', label: 'Package (.zip)', name: file + '-package.zip', mime: 'application/zip', make: () => X.zipStore(opts.pack) });
    return f;
  }
  const hasAnswers = (blocks) => blocks.some((b) => /answer key|teacher only|teacher-only/i.test(String(b.h || b.p || '')));
  function present(out, blocks, name, opts = {}) {
    out.innerHTML = '<div class="exportbar" role="toolbar" aria-label="Copy and export"></div><div class="doc">' + T.toHtml(blocks) + '</div>';
    const doc = out.querySelector('.doc'), formats = formatsOf(blocks, name, opts), by = (id) => formats.find((x) => x.id === id);
    const dl = (id) => () => { const f = by(id); X.download(f.name, f.make(), f.mime); };
    const acts = [['Copy text', (b) => X.copy(T.toText(blocks), b)], ['Copy formatted', (b) => copyRich(doc, blocks, b)], ['Word (.docx)', dl('docx')], ['Print / PDF', () => print(doc, name, opts.landscape)]];
    if (by('pptx')) acts.push(['PowerPoint (.pptx)', dl('pptx')]);
    acts.push(['Markdown', dl('md')], ['HTML', dl('html')], ['Text', dl('txt')]);
    if (by('csv')) acts.push(['Excel (CSV)', dl('csv')]);
    if (opts.cites) acts.push(['Copy citations', (b) => X.copy(opts.cites, b)]);
    if (by('zip')) acts.push(['Package (.zip)', dl('zip')]);
    acts.push(['Export to Teams', () => (ctx.openTeams || teamsHelp)(out, { file: formats[0].name.replace(/\.\w+$/, ''), title: name, formats, answers: hasAnswers(blocks), retracted: !!opts.retracted })]);
    for (const [label, fn] of acts) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => fn(b); out.firstChild.appendChild(b); }
  }
  const csv = (rows) => '﻿' + rows.map((r) => r.map((v) => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(',')).join('\r\n');
  function print(doc, title, landscape) {
    const w = window.open('', '_blank');
    if (!w) { alert('Allow pop-ups to print or save as PDF.'); return; }
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(title) + '</title><style>@page{size:A4' + (landscape ? ' landscape' : '') + ';margin:18mm}body{font:12pt/1.4 "Times New Roman",Tinos,serif;color:#000;margin:0}h2{font-size:14pt}h3,h4{font-size:12pt}table{width:100%;border-collapse:collapse}td,th{border:1px solid #000;padding:4px 6px;text-align:left;vertical-align:top}.center{text-align:center}.note{font-size:10pt}.pagebreak{border:0;break-after:page;margin:0}</style>' + doc.innerHTML);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 250);
  }
  function fail(out, e) { out.innerHTML = '<p class="err" role="alert">' + esc(e.message || e) + '</p>'; }
  const header = (title, cls) => [{ h: title || 'Untitled', center: true }, { p: [cls && cls.grade, cls && cls.subject].filter(Boolean).join(' · '), center: true }].filter((b) => b.h || b.p);
  const nameLine = { p: 'Name: ______________________   Section: ____________   Date: __________' };

  /* ---------- classes, tasks, today ---------- */
  function fillClassSelects() {
    for (const id of ['planClass', 'bowClass', 'roomClass', 'rfClass']) {
      const el = $(id), keep = el.value;
      el.innerHTML = '<option value="">' + (data.classes.length ? 'Choose a class' : 'Add classes under Today') + '</option>' + data.classes.map((c) => '<option value="' + c.id + '">' + esc(className(c)) + '</option>').join('');
      el.value = classById(keep) ? keep : data.classes.length === 1 ? data.classes[0].id : '';
    }
  }
  function drawToday() {
    const day = new Date().getDay();
    const mine = data.classes.filter((c) => c.days.includes(day)).sort((a, b) => a.time.localeCompare(b.time));
    $('todayClasses').innerHTML = mine.length ? '<ul class="list">' + mine.map((c) => {
      const next = (data.bow[c.id] || []).find((b) => !b.done);
      return li('<span><strong>' + esc(c.time || '') + ' ' + esc(className(c)) + '</strong>' + (next ? '<br><small>Next in BOW: ' + esc(next.text) + '</small>' : '') + '</span><button type="button" class="mini" data-planfor="' + c.id + '">Plan</button>');
    }).join('') + '</ul>' : empty(data.classes.length ? 'No classes scheduled today.' : 'Open “My classes” below and add your classes once.');
    drawWeek();
    $('tasks').innerHTML = data.tasks.slice().sort((a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9')).map((t) =>
      li('<input type="checkbox" data-task="' + t.id + '"' + (t.done ? ' checked' : '') + ' aria-label="Done"><span>' + esc(t.text) + (t.due ? ' <small>(' + (t.due < today() && !t.done ? 'overdue ' : 'due ') + esc(t.due) + ')</small>' : '') + '</span>' + x('deltask', t.id), t.done ? 'done' : t.due && t.due <= today() ? 'late' : '')).join('') || empty('Nothing pending.');
    $('classes').innerHTML = data.classes.map((c) => li('<span>' + esc(className(c)) + (c.time ? ' · ' + esc(c.time) : '') + '</span>' + x('delclass', c.id))).join('');
    $('recent').innerHTML = data.plans.slice().sort((a, b) => b.updated - a.updated).slice(0, 5).map((p) => li('<span>' + esc(p.title || 'Untitled plan') + (p.date ? ' <small>(' + esc(p.date) + ')</small>' : '') + '</span><button type="button" class="mini" data-openplan="' + p.id + '">Open</button>')).join('') || empty('No plans yet.');
    if (!data.classes.length) $('setup').open = true;
  }

  function drawWeek() {
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], d = new Date(), mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const iso = (n) => { const t = new Date(mon); t.setDate(mon.getDate() + n); return new Date(t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    if (!data.classes.length && !data.tasks.length) { $('weekView').innerHTML = empty('Your week fills in once you add classes and tasks.'); return; }
    $('weekView').innerHTML = '<div class="tw"><table><tr>' + names.map((n, i) => '<th>' + n + ' <small>' + iso(i).slice(5) + '</small></th>').join('') + '</tr><tr>' + names.map((n, i) => {
      const cls = data.classes.filter((c) => c.days.includes(i + 1)).sort((a, b) => a.time.localeCompare(b.time)).map((c) => esc((c.time ? c.time + ' ' : '') + className(c)));
      const due = data.tasks.filter((t) => !t.done && t.due === iso(i)).map((t) => '⚑ ' + esc(t.text));
      return '<td>' + (cls.concat(due).join('<br>') || '—') + '</td>';
    }).join('') + '</tr></table></div>';
  }

  /* ---------- ILAW planner ---------- */
  const PARTS = { intentions: 'Intentions', experience: 'Learning Experience', assessment: 'Assessing Learning', forward: 'Ways Forward' };
  const FIELDS = { title: 'planTitle', classId: 'planClass', date: 'planDate', competency: 'planCompetency', reflection: 'planReflection', intentions: 'p_intentions', experience: 'p_experience', assessment: 'p_assessment', forward: 'p_forward' };
  let plan = null;
  const newPlan = (from) => ({ id: uid(), title: '', classId: $('planClass').value, date: today(), competency: '', reflection: '', intentions: '', experience: '', assessment: '', forward: '', ai: [], versions: [], updated: Date.now(), ...from });
  const hasContent = (p) => ['title', 'competency', ...Object.keys(PARTS)].some((k) => p[k]);
  function openPlan(p) {
    plan = p;
    for (const [k, id] of Object.entries(FIELDS)) $(id).value = p[k] || '';
    $('planOut').innerHTML = '';
    document.querySelectorAll('.suggest').forEach((s) => { s.hidden = true; });
    drawPlanList(); drawBowPick(); gate(); drawVersions(); $('saved').textContent = '';
  }
  function drawPlanList() {
    const list = data.plans.slice().sort((a, b) => b.updated - a.updated);
    if (!list.some((p) => p.id === plan.id)) list.unshift(plan);
    $('planPick').innerHTML = list.map((p) => '<option value="' + p.id + '">' + esc((p.title || 'New plan') + (p.date ? ' — ' + p.date : '')) + '</option>').join('');
    $('planPick').value = plan.id;
  }
  function drawBowPick() {
    const list = data.bow[plan.classId] || [];
    $('planBow').innerHTML = '<option value="">' + (list.length ? 'Choose a competency' : 'No BOW saved for this class') + '</option>' + list.map((b, i) => '<option value="' + i + '">' + (b.done ? '✓ ' : '') + (b.week ? 'Week ' + b.week + ': ' : '') + esc(b.text.slice(0, 90)) + '</option>').join('');
  }
  function drawVersions() {
    $('versions').innerHTML = plan.versions.map((v, i) => li('<span>Version saved ' + esc(new Date(v.at).toLocaleString()) + '</span><button type="button" class="mini" data-version="' + i + '">Restore</button>')).join('');
  }
  function gate() {
    const ready = Object.keys(PARTS).every((k) => $('p_' + k).value.trim().length >= 15);
    document.querySelectorAll('.polish').forEach((b) => { b.disabled = !ready; b.title = ready ? 'Checks grammar and spelling only' : 'Write all four ILAW parts first'; });
  }
  let timer = 0;
  function keep() {
    clearTimeout(timer);
    if (!plan) return;
    for (const [k, id] of Object.entries(FIELDS)) plan[k] = $(id).value;
    if (!hasContent(plan)) return;
    plan.updated = Date.now();
    if (!data.plans.includes(plan)) data.plans.push(plan);
    if (save()) $('saved').textContent = 'Saved ' + new Date().toLocaleTimeString();
    drawPlanList();
  }
  const declaration = (p) => (p.ai.length
    ? 'AI use declaration (Guided use): AI checked the grammar and wording of ' + [...new Set(p.ai.map((a) => PARTS[a.part]))].join(', ') + '. The teacher reviewed and accepted each change. All instructional decisions are the teacher\'s own.'
    : 'AI use declaration: No AI assistance was used in this lesson plan.');
  function planBlocks() {
    keep();
    const cls = classById(plan.classId);
    const blocks = [{ h: plan.title || 'Lesson Plan', center: true }, { p: [cls && className(cls), plan.date].filter(Boolean).join('   |   '), center: true }, { h: 'Learning competency', level: 2 }, { p: plan.competency || '—' }];
    const source = cls && (data.bow[cls.id] || []).find((b) => b.text === plan.competency);
    if (source && source.source) blocks.push({ p: 'Source: ' + source.source, italic: true });
    for (const [k, label] of Object.entries(PARTS)) blocks.push({ h: label, level: 2 }, { p: plan[k] || '—' });
    if (plan.reflection) blocks.push({ h: 'Reflection', level: 2 }, { p: plan.reflection });
    blocks.push({ p: declaration(plan), italic: true }, { p: 'Prepared by: ______________________     Checked by: ______________________' });
    return blocks;
  }
  async function polish(part, btn) {
    const box = $('s_' + part), label = btn.textContent;
    const owner = plan, body = { part, plan: {} };
    for (const k of Object.keys(PARTS)) body.plan[k] = $('p_' + k).value;
    btn.disabled = true; btn.textContent = 'Checking…'; box.hidden = true;
    try {
      const r = await fetch('/api/teacher/polish', { signal: AbortSignal.timeout(45000), method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'Wording help is unavailable right now.');
      if (owner !== plan) return;
      const sent = body.plan[part];
      if (j.revised === j.original) { box.textContent = 'No changes needed.'; box.hidden = false; return; }
      box.innerHTML = '<strong>Suggested wording (your text is still unchanged):</strong>\n' + esc(j.revised) + '\n<div class="bar"><button type="button" class="mini" data-yes>Use this</button><button type="button" class="mini" data-no>Keep mine</button></div>';
      box.hidden = false;
      box.querySelector('[data-no]').onclick = () => { box.hidden = true; };
      box.querySelector('[data-yes]').onclick = () => {
        if ($('p_' + part).value !== sent) { box.textContent = 'You edited this part after asking. Ask again to avoid losing your changes.'; return; }
        plan.ai.push({ part, original: sent, revised: j.revised, at: Date.now() });
        $('p_' + part).value = j.revised; box.hidden = true; keep(); gate();
      };
    } catch (e) { box.textContent = e.message; box.hidden = false; }
    finally { btn.textContent = label; gate(); }
  }

  /* ---------- Budget of Work ---------- */
  let undo = null;
  function drawBow() {
    const id = $('bowClass').value, list = data.bow[id] || [];
    const done = list.filter((b) => b.done).length;
    const meta = data.bowMeta[id];
    $('packInfo').innerHTML = meta ? 'Source: <strong>' + esc(meta.title) + '</strong>' + (meta.revision ? ' · ' + esc(meta.revision) : '') + ' · ' + (meta.reviewed ? 'Reviewed by ' + esc(meta.reviewedBy) : '<strong>Unreviewed</strong>') + ' · fingerprint ' + esc(String(meta.hash || '').slice(0, 12)) : 'No pack imported for this class.';
    $('bowMeter').innerHTML = list.length ? '<p><strong>' + done + ' of ' + list.length + ' covered</strong></p><div class="meter"><span style="width:' + Math.round((done / list.length) * 100) + '%"></span></div>' : empty(id ? 'No competencies yet.' : 'Choose a class.');
    const shown = T.filterBow(list, { term: $('bowFTerm').value, state: $('bowFState').value, q: $('bowFQ').value });
    $('bowList').innerHTML = shown.map(({ b, i }) => li('<input type="checkbox" data-bow="' + i + '"' + (b.done ? ' checked' : '') + ' aria-label="Covered"><span>' + (b.term ? '<strong>T' + b.term + '</strong> ' : '') + (b.week ? '<strong>Week ' + b.week + '</strong> · ' : '') + (b.code ? '<code>' + esc(b.code) + '</code> ' : '') + esc(b.text) + (b.source ? '<br><small>' + esc(b.source) + (b.page ? ', p. ' + esc(b.page) : '') + '</small>' : '') + '</span>' + x('delbow', i), b.done ? 'done' : '')).join('') || (list.length ? empty('Nothing matches these filters.') : '');
    drawPacing();
  }
  function drawPacing() {
    const list = data.bow[$('bowClass').value] || [], now = +val('bowWeekNow') || 0, p = T.pacing(list, now);
    $('pacingOut').innerHTML = !list.length ? empty('No competencies yet.') : '<p><strong>' + p.covered + ' of ' + p.total + ' covered</strong>' + (p.unscheduled ? ' · ' + p.unscheduled + ' without a week' : '') + '</p>' +
      (now ? (p.behind.length ? '<p><strong>Scheduled before week ' + now + ' but not yet covered (' + p.behind.length + '):</strong></p><ul class="list">' + p.behind.map((b) => li('<span>Week ' + b.week + ' · ' + esc(b.text) + '</span>', 'late')).join('') + '</ul>' : '<p>Nothing is behind schedule for week ' + now + '.</p>') : '<p class="small">Type the current week to see what is behind.</p>') +
      (p.rows.length ? '<div class="tw"><table><tr><th>Week</th><th>Planned</th><th>Covered</th></tr>' + p.rows.map((r) => '<tr><td>' + r.week + '</td><td>' + r.planned + '</td><td>' + r.done + '</td></tr>').join('') + '</table></div>' : '');
  }

  /* ---------- materials ---------- */
  const HELP = {
    cloze: ['Put [square brackets] around each word to blank out.', 'Plants make food through [photosynthesis] using [sunlight].'],
    matching: ['One pair per line: term :: meaning', 'Evaporation :: Liquid water turns into vapor'],
    flashcards: ['One card per line: term :: meaning', 'Noun :: Names a person, place, thing or idea'],
    review: ['A line ending with a colon becomes a heading.', 'Key ideas:\nThe water cycle has no beginning or end.'],
    slides: ['First line of each slide is its title. Separate slides with ---', 'The Water Cycle\n- Evaporation\n- Condensation\n---\nCheck\n- Where does rain come from?']
  };
  function materialHelp() { const [help, ex] = HELP[val('matType')]; $('matHelp').textContent = help; $('matText').placeholder = ex; $('presentMaterial').hidden = !['slides', 'flashcards'].includes(val('matType')); }
  function materialBlocks() {
    const type = val('matType'), text = val('matText'), title = val('matTitle') || 'Activity';
    if (!text) throw new Error('Type your content first.');
    if (type === 'cloze') {
      const c = T.cloze(text, T.rng(text.length));
      if (!c.answers.length) throw new Error('Put [square brackets] around at least one word.');
      return [{ h: title, center: true }, nameLine, { p: 'Directions: Complete each blank using the words in the box.' }, { table: [[c.bank.join('     ')]] }, { p: c.body }, { break: true }, { h: 'Answer key — teacher only', level: 2 }, { p: c.answers.map((a, i) => (i + 1) + '. ' + a).join('\n') }];
    }
    if (type === 'matching' || type === 'flashcards') {
      const list = T.pairs(text);
      if (list.length < 2) throw new Error('Write at least two lines like: term :: meaning');
      if (type === 'flashcards') return [{ h: title, center: true }, { table: [['Front', 'Back'], ...list.map((p) => [p.term, p.meaning])], head: true, widths: [1, 2] }];
      const m = T.matching(list, T.rng(text.length));
      return [{ h: title, center: true }, nameLine, { p: 'Directions: Write the letter of the term that matches each meaning.' }, { table: [['Answer', 'Meaning', 'Term'], ...m.left.map((l, i) => ['', (i + 1) + '. ' + l, m.right[i]])], head: true, widths: [1, 5, 3] }, { break: true }, { h: 'Answer key — teacher only', level: 2 }, { p: m.key.map((k, i) => (i + 1) + '. ' + k).join('\n') }];
    }
    if (type === 'slides') return T.slides(text).flatMap((s) => [{ h: s.title, level: 2 }, { p: s.lines.map((l) => '• ' + l).join('\n') }]);
    return [{ h: title, center: true }, ...text.split('\n').filter((l) => l.trim()).map((l) => (/:$/.test(l.trim()) ? { h: l.trim().slice(0, -1), level: 2 } : { p: l.trim() }))];
  }

  /* ---------- projector ---------- */
  const stage = $('stage'), stageBody = $('stageBody');
  let tick = 0, keys = null, opener = null;
  function show(html) {
    clearInterval(tick); keys = null;
    if (stage.hidden) opener = document.activeElement;
    stageBody.innerHTML = html; stage.hidden = false; document.body.style.overflow = 'hidden'; $('stageClose').focus();
  }
  function close() { clearInterval(tick); keys = null; stage.hidden = true; stageBody.innerHTML = ''; document.body.style.overflow = ''; if (opener) opener.focus(); }
  function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.9); o.onended = () => a.close(); } catch (e) { /* silent device */ } }
  function countdown(min) {
    if (!(min > 0 && min <= 180)) return;
    show('<div class="big" id="clock" role="timer"></div><button type="button" class="go" id="hold">Pause</button>');
    let left = Math.round(min * 60), end = Date.now() + left * 1000, paused = false;
    const draw = () => { $('clock').textContent = left > 0 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Time!'; };
    draw();
    tick = setInterval(() => { if (paused) return; left = Math.max(0, Math.round((end - Date.now()) / 1000)); draw(); if (!left) { clearInterval(tick); beep(); } }, 250);
    $('hold').onclick = (e) => { paused = !paused; if (!paused) end = Date.now() + left * 1000; e.target.textContent = paused ? 'Resume' : 'Pause'; };
  }
  const names = () => val('names').split('\n').map((n) => n.trim()).filter(Boolean);
  let bag = [], bagFor = '';
  function pick() {
    const all = names();
    if (!all.length) { alert('Type or choose a class list first.'); return; }
    if (bagFor !== all.join('\n') || !bag.length) { bagFor = all.join('\n'); bag = T.shuffle(all); }
    show('<div class="big">' + esc(bag.pop()) + '</div><p>' + bag.length + ' not yet picked</p><button type="button" class="go" id="again">Pick another</button>');
    $('again').onclick = pick;
  }
  function slideShow(list) {
    let i = 0, flipped = false;
    const cards = val('matType') === 'flashcards';
    const draw = () => {
      const s = list[i];
      stageBody.innerHTML = (cards ? '<div class="big">' + esc(flipped ? s.meaning : s.term) + '</div>' : '<h2>' + esc(s.title) + '</h2><ul>' + s.lines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul>') +
        '<div><button type="button" class="go" id="prev">← Back</button>' + (cards ? '<button type="button" class="go" id="flip">Flip</button>' : '') + '<button type="button" class="go" id="next">Next →</button></div><p>' + (i + 1) + ' of ' + list.length + '</p>';
      $('prev').onclick = () => move(-1); $('next').onclick = () => move(1); if (cards) $('flip').onclick = () => { flipped = !flipped; draw(); };
    };
    const move = (d) => { i = Math.max(0, Math.min(list.length - 1, i + d)); flipped = false; draw(); };
    show(''); draw();
    keys = (e) => { if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); };
  }
  function whiteboard() {
    show('<canvas id="pad" width="1200" height="650" aria-label="Whiteboard"></canvas><div>' + [['#0b2a5b', 'Navy'], ['#b3263e', 'Red'], ['#0b6e4f', 'Green'], ['#ffffff', 'Eraser']].map(([c, n]) => '<button type="button" class="go" data-ink="' + c + '">' + n + '</button>').join('') + '<button type="button" class="go" id="wipePad">Clear</button></div>');
    const c = $('pad'), g = c.getContext('2d');
    let ink = '#0b2a5b', last = null;
    const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.onpointerdown = (e) => { last = at(e); c.setPointerCapture(e.pointerId); };
    c.onpointermove = (e) => { if (!last) return; const p = at(e); g.strokeStyle = ink; g.lineWidth = ink === '#ffffff' ? 40 : 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; };
    c.onpointerup = c.onpointercancel = () => { last = null; };
    stageBody.querySelectorAll('[data-ink]').forEach((b) => { b.onclick = () => { ink = b.dataset.ink; }; });
    $('wipePad').onclick = () => g.clearRect(0, 0, c.width, c.height);
  }

  /* ---------- messages ---------- */
  const MSG = {
    en: {
      missing: 'Good day!\n\nThis is a friendly reminder that {who} has not yet submitted {what}. Kindly help us have it submitted on or before {when}.\n\nThank you for your support.\n\n{me}',
      praise: 'Good day!\n\nI am happy to share that {who} did well in {what} ({when}). Thank you for your continued support at home.\n\n{me}',
      meet: 'Good day!\n\nMay I invite you to a short meeting about {what} concerning {who} on {when}? Please let me know if another schedule suits you better.\n\nThank you.\n\n{me}',
      change: 'Good day, {who}!\n\nPlease be informed of a schedule change for {what}: {when}.\n\nThank you.\n\n{me}',
      sub: 'Substitute teacher notes\n\nFor: {who}\nClass / topic: {what}\nDate: {when}\n\n1. Opening routine:\n2. Main activity:\n3. Materials and where to find them:\n4. What to collect:\n\nFrom: {me}'
    },
    fil: {
      missing: 'Magandang araw po!\n\nPaalala lang po na hindi pa naipapasa ni {who} ang {what}. Pakitulungan po kami na maipasa ito hanggang {when}.\n\nMaraming salamat po.\n\n{me}',
      praise: 'Magandang araw po!\n\nMasaya ko pong ibinabalita na mahusay ang ipinakita ni {who} sa {what} ({when}). Salamat po sa patuloy ninyong pagsuporta.\n\n{me}',
      meet: 'Magandang araw po!\n\nInaanyayahan ko po kayo sa isang maikling pag-uusap tungkol sa {what} ni {who} sa {when}. Ipaalam lamang po kung may mas angkop na oras sa inyo.\n\nSalamat po.\n\n{me}',
      change: 'Magandang araw po, {who}!\n\nNais po naming ipaalam ang pagbabago sa iskedyul ng {what}: {when}.\n\nSalamat po.\n\n{me}',
      sub: 'Mga tala para sa kapalit na guro\n\nPara kay: {who}\nKlase / paksa: {what}\nPetsa: {when}\n\n1. Panimulang gawain:\n2. Pangunahing gawain:\n3. Mga kagamitan at kung nasaan:\n4. Mga kokolektahin:\n\nMula kay: {me}'
    }
  };
  const shownNotes = () => data.notes.filter((n) => !$('noteFilter').value || (n.kind || 'Reflection') === $('noteFilter').value);
  const drawNotes = () => { $('notesList').innerHTML = shownNotes().map((n) => li('<span><small>' + esc(n.date) + ' · ' + esc(n.kind || 'Reflection') + '</small><br>' + esc(n.text) + '</span>' + x('delnote', n.id))).join(''); };
  let drawAll = () => { fillClassSelects(); drawToday(); drawBow(); drawNotes(); if (plan) drawBowPick(); };

  /* ---------- actions ---------- */
  const ACT = {
    addClass() {
      const c = { id: uid(), grade: val('cGrade'), subject: val('cSubject'), section: val('cSection'), time: val('cTime'), days: [...document.querySelectorAll('[name=cDay]:checked')].map((d) => +d.value) };
      if (!c.grade || !c.subject) { alert('Enter at least the grade level and subject.'); return; }
      data.classes.push(c); save(); $('cSection').value = ''; drawAll();
    },
    addTask() { const text = val('taskText'); if (!text) return; data.tasks.push({ id: uid(), text, due: val('taskDue'), done: false }); save(); $('taskText').value = ''; drawToday(); },
    backup() { keep(); X.download('scholi-teacher-backup-' + today() + '.json', JSON.stringify({ app: KEY, data }, null, 1), 'application/json'); },
    wipe() { if (!confirm('Delete all your classes, plans, lists and notes from this device? This cannot be undone.')) return; try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '_corrupt'); } catch (e) { /* ignore */ } clearTimeout(timer); plan = null; location.reload(); },
    newPlan() { keep(); openPlan(newPlan()); },
    copyPlan() { keep(); if (!hasContent(plan)) return; openPlan(newPlan({ ...plan, id: uid(), title: plan.title + ' (next)', date: '', reflection: '', versions: [], ai: plan.ai.slice(), updated: Date.now() })); keep(); },
    saveVersion() { keep(); if (!hasContent(plan)) return; const { versions, ...snap } = plan; plan.versions = [{ at: Date.now(), snap: JSON.parse(JSON.stringify(snap)) }, ...versions].slice(0, 5); save(); drawVersions(); },
    deletePlan() { if (!confirm('Delete this lesson plan?')) return; clearTimeout(timer); data.plans = data.plans.filter((p) => p.id !== plan.id); save(); openPlan(newPlan()); drawToday(); },
    buildPlan() { const blocks = planBlocks(); present($('planOut'), blocks, plan.title || 'lesson-plan'); drawToday(); },
    addBow() {
      const id = $('bowClass').value, items = T.parseBow($('bowText').value);
      if (!id) { alert('Choose a class first.'); return; }
      if (!items.length) return;
      data.bow[id] = (data.bow[id] || []).concat(items.map((i) => ({ ...i, source: val('bowSource') }))); undo = null; save(); $('bowText').value = ''; drawAll();
    },
    shift() {
      const id = $('bowClass').value, from = +val('shiftWeek');
      if (!data.bow[id] || !(from >= 1)) { alert('Choose a class and type the week number.'); return; }
      undo = { id, list: data.bow[id] }; data.bow[id] = T.shiftPacing(data.bow[id], from, 1); save(); drawBow();
    },
    unshift() { if (!undo) return; data.bow[undo.id] = undo.list; undo = null; save(); drawBow(); },
    resCatalog() { const q = val('resQ'); if (q) location.href = '/discover.html?q=' + encodeURIComponent(q) + '#opac'; },
    resArticles() { location.href = '/academic.html'; if (val('resQ') && navigator.clipboard) navigator.clipboard.writeText(val('resQ')).catch(() => {}); },
    buildMaterial() {
      try {
        const type = val('matType'), blocks = materialBlocks();
        let slides = null;
        if (type === 'slides') slides = T.slides(val('matText'));
        else if (type === 'flashcards') slides = T.pairs(val('matText')).flatMap((p, i) => [{ title: 'Card ' + (i + 1) + ': ' + p.term, lines: [] }, { title: p.term, lines: [p.meaning] }]);
        present($('matOut'), blocks, val('matTitle') || 'material', slides ? { slides, deckTitle: val('matTitle') || 'Presentation' } : {});
      } catch (e) { fail($('matOut'), e); }
    },
    presentMaterial() { const list = val('matType') === 'flashcards' ? T.pairs(val('matText')) : T.slides(val('matText')); if (list.length) slideShow(list); else fail($('matOut'), 'Type your content first.'); },
    buildTos() {
      try {
        const rows = val('tosRows').split('\n').filter((l) => l.trim()).map((l) => { const i = l.lastIndexOf('|'); return { competency: (i < 0 ? l : l.slice(0, i)).trim(), days: i < 0 ? 0 : Number(l.slice(i + 1)) }; });
        const levels = [...document.querySelectorAll('[data-level]')].map((i) => ({ name: i.dataset.level, percent: Number(i.value || 0) }));
        const t = T.buildTos(rows, levels, Number(val('tosTotal')));
        const days = rows.reduce((a, r) => a + r.days, 0);
        const table = [['Competency', 'Days', '%', ...t.levels, 'Items', 'Item numbers'], ...t.rows.map((r) => [r.competency, r.days, r.percent, ...r.cells, r.items, r.placement]), ['TOTAL', days, 100, ...t.colTotals, t.total, '']].map((r) => r.map(String));
        present($('tosOut'), [{ h: 'Table of Specifications', center: true }, { p: val('testTitle'), center: true }, { table, head: true, widths: [6, 2, 2, 4, 4, 3, 3, 3, 3, 2, 3] }, { p: 'Prepared by: ______________________     Checked by: ______________________' }], 'table-of-specifications', { landscape: true, csv: table });
      } catch (e) { fail($('tosOut'), e); }
    },
    buildTest() { test(false); },
    buildKey() { test(true); },
    analyze() {
      try {
        const r = T.itemAnalysis(val('keyStr'), $('sheets').value);
        ctx.lastAnalysis = { mps: r.mps, least: r.leastLearned, n: r.n };
        const pct = (v) => Math.round(v * 100) + '%';
        const items = [['Item', 'Key', 'Correct', 'Difficulty', 'Discrimination', 'Action', 'Answers chosen'], ...r.items.map((i) => [i.no, i.key, pct(i.p), i.difficulty, i.d.toFixed(2), i.quality, Object.keys(i.counts).sort().map((k) => (k === '-' ? 'blank' : k) + ':' + i.counts[k]).join('  ')].map(String))];
        const scores = [['Paper', 'Score'], ...r.papers.map((p) => [p.code, String(p.score)])];
        present($('checkOut'), [{ h: 'Test results and item analysis', center: true },
          { p: 'Papers: ' + r.n + '    Mean score: ' + r.mean.toFixed(2) + ' of ' + r.items.length + '    MPS: ' + r.mps.toFixed(2) + '%', bold: true },
          { p: r.leastLearned.length ? 'Least learned items (below 50% correct): ' + r.leastLearned.join(', ') : 'No item was answered correctly by fewer than half the class.' },
          ...(r.small ? [{ p: 'Fewer than 10 papers: treat discrimination values with caution.', italic: true }] : []),
          { h: 'Item analysis', level: 2 }, { table: items, head: true, widths: [1, 1, 2, 2, 3, 3, 4] }, { h: 'Scores', level: 2 }, { table: scores, head: true },
          { p: 'Discrimination compares the top 27% and bottom 27% of papers. You decide final marks.', italic: true }], 'item-analysis', { csv: [...items, [], ...scores] });
      } catch (e) { fail($('checkOut'), e); }
    },
    timerCustom() { countdown(Number(val('timerMin'))); },
    pick,
    group() {
      const all = names();
      if (all.length < 2) { alert('Type or choose a class list first.'); return; }
      show('<h2>Groups</h2><div class="grid">' + T.groups(all, Number(val('groupN'))).map((g, i) => '<div class="box"><strong>Group ' + (i + 1) + '</strong><br>' + g.map(esc).join('<br>') + '</div>').join('') + '</div>');
    },
    showAgenda() { const a = val('agenda').split('\n').filter((l) => l.trim()); if (a.length) show('<h2>Today</h2><ol>' + a.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ol>'); },
    showPoll() {
      const choices = val('pollText').split('\n').filter((l) => l.trim());
      if (!choices.length) { alert('Type the choices first.'); return; }
      show('<h2>Show of hands</h2><div class="grid">' + choices.map((c) => '<div class="box">' + esc(c) + '<div class="n">0</div><button type="button" class="mini" data-step="1">+1</button> <button type="button" class="mini" data-step="-1">−1</button></div>').join('') + '</div>');
      stageBody.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => { const n = b.parentElement.querySelector('.n'); n.textContent = Math.max(0, +n.textContent + +b.dataset.step); }; });
    },
    board: whiteboard,
    draft() {
      const fill = { who: val('msgWho'), what: val('msgWhat'), when: val('msgWhen'), me: val('msgMe') };
      $('msgOut').value = MSG[val('msgLang')][val('msgType')].replace(/\{(\w+)\}/g, (_, k) => fill[k] || '[' + k + ']');
    },
    copyMsg() { X.copy($('msgOut').value, $('copyMsg')); },
    addNote() { const text = val('journal'); if (!text) return; data.notes.unshift({ id: uid(), date: today(), text, kind: val('noteKind') || 'Reflection' }); save(); $('journal').value = ''; drawNotes(); }
  };
  function test(key) {
    const q = T.parseQuestions($('testText').value);
    if (!q.items.length) return fail($('testOut'), 'Type your questions first.');
    if (q.errors.length) return fail($('testOut'), q.errors.slice(0, 5).join(' '));
    const seed = +val('testSet'), set = 'ABC'[seed], items = T.makeVersion(q.items, seed), title = val('testTitle') || 'Test';
    const warn = T.checkItems(items);
    $('testWarn').innerHTML = warn.length ? '<strong>Check before using (' + warn.length + '):</strong> ' + warn.slice(0, 6).map(esc).join(' ') : 'Key check: every item has one marked answer and no repeated options or questions.';
    if (key) {
      const answers = T.keyOf(items);
      present($('testOut'), [{ h: title + ' — Set ' + set + ' ANSWER KEY (teacher only)', center: true }, { p: answers.match(/.{1,5}/g).join(' '), bold: true }, { table: [['Item', 'Answer'], ...items.map((it, i) => [String(i + 1), answers[i] + '. ' + it.options[it.answer]])], head: true, widths: [1, 6] }], title + '-set-' + set + '-key');
      $('keyStr').value = answers;
    } else {
      present($('testOut'), [...header(title + ' — Set ' + set), nameLine, { p: 'Directions: Write the letter of the best answer.' }, ...items.map((it, i) => ({ p: (i + 1) + '. ' + it.stem + '\n' + it.options.map((o, j) => '     ' + T.LETTERS[j] + '. ' + o).join('\n') }))], title + '-set-' + set);
    }
  }

  /* ---------- wiring ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.tab) go(d.tab);
    else if (d.go) go(d.go);
    else if (d.act) ACT[d.act]();
    else if (d.timer) countdown(+d.timer);
    else if (d.polish) polish(d.polish, b);
    else if (d.deltask) { data.tasks = data.tasks.filter((t) => t.id !== d.deltask); save(); drawToday(); }
    else if (d.delclass) { if (confirm('Remove this class and its BOW and name list?')) { data.classes = data.classes.filter((c) => c.id !== d.delclass); delete data.bow[d.delclass]; delete data.names[d.delclass]; save(); drawAll(); } }
    else if (d.delbow) { data.bow[$('bowClass').value].splice(+d.delbow, 1); undo = null; save(); drawAll(); }
    else if (d.delnote) { if (confirm('Delete this entry?')) { data.notes = data.notes.filter((n) => n.id !== d.delnote); save(); drawNotes(); } }
    else if (d.openplan) { keep(); openPlan(data.plans.find((p) => p.id === d.openplan)); go('plan'); }
    else if (d.planfor) { keep(); const next = (data.bow[d.planfor] || []).find((i) => !i.done); openPlan(newPlan({ classId: d.planfor, competency: next ? next.text : '' })); go('plan'); }
    else if (d.version) { const v = plan.versions[+d.version]; if (confirm('Replace the current text with this version?')) { Object.assign(plan, JSON.parse(JSON.stringify(v.snap)), { versions: plan.versions }); openPlan(plan); keep(); } }
  });
  document.addEventListener('change', (e) => {
    const t = e.target, d = t.dataset;
    if (d.task) { data.tasks.find((k) => k.id === d.task).done = t.checked; save(); drawToday(); }
    else if (d.bow) { data.bow[$('bowClass').value][+d.bow].done = t.checked; save(); drawBow(); drawBowPick(); drawToday(); }
    else if (t.id === 'bowClass' || t.id === 'bowFTerm' || t.id === 'bowFState') drawBow();
    else if (t.id === 'noteFilter') drawNotes();
    else if (t.id === 'planPick') { const id = t.value; keep(); const p = data.plans.find((q) => q.id === id); if (p) openPlan(p); }
    else if (t.id === 'planClass') { keep(); plan.classId = t.value; drawBowPick(); }
    else if (t.id === 'planBow' && t.value !== '') { $('planCompetency').value = data.bow[plan.classId][+t.value].text; keep(); }
    else if (t.id === 'roomClass') $('names').value = data.names[t.value] || '';
    else if (t.id === 'matType') { materialHelp(); $('matOut').innerHTML = ''; }
  });
  $('plan').addEventListener('input', (e) => { if (e.target.tagName === 'SELECT') return; gate(); $('saved').textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(keep, 600); });
  $('bowFQ').addEventListener('input', drawBow); $('bowWeekNow').addEventListener('input', drawPacing);
  $('names').addEventListener('input', () => { if ($('roomClass').value) { data.names[$('roomClass').value] = $('names').value; save(); } });
  /* Typed work in these boxes survives a refresh. Answer sheets are deliberately not kept. */
  for (const id of ['matTitle', 'matText', 'tosRows', 'testTitle', 'testText', 'agenda', 'pollText', 'msgMe', 'rbTitle', 'rbLevels', 'rbRows', 'exitText', 'frQ', 'frSubject']) {
    if (data.drafts[id] === undefined && ['rbLevels'].includes(id)) continue;
    $(id).value = data.drafts[id] || '';
    $(id).addEventListener('input', () => { data.drafts[id] = $(id).value; save(); });
  }
  /** Every id ends up inside HTML attributes, so anything unexpected is rejected. Used by file restore, cloud pull and shared-library import. */
  function validData(d) {
    const lists = ['classes', 'tasks', 'plans', 'notes'], id = (r) => r && /^[a-z0-9]{1,30}$/.test(r.id);
    if (!d || typeof d !== 'object' || !lists.every((k) => Array.isArray(d[k]))) throw new Error('bad');
    if (!lists.every((k) => d[k].every(id)) || !d.classes.every((c) => Array.isArray(c.days)) || !d.plans.every((p) => Array.isArray(p.ai) && Array.isArray(p.versions))) throw new Error('bad');
    for (const list of Object.values(d.bow || {})) for (const b of list) { b.week = Number(b.week) || 0; b.term = Number(b.term) || 0; }
    for (const k of ['bank', 'reflections', 'resLists']) if (d[k] !== undefined && (!Array.isArray(d[k]) || !d[k].every(id))) throw new Error('bad');
    if (d.resLists) for (const l of d.resLists) if (typeof l.name !== 'string' || !Array.isArray(l.items) || !l.items.every((r) => id(r) && typeof r.title === 'string' && typeof r.citation === 'string' && Array.isArray(r.providers))) throw new Error('bad');
    for (const p of Object.values(d.seating || {})) if (!p || !Number.isInteger(p.rows) || !Number.isInteger(p.cols) || p.rows < 1 || p.cols < 1 || p.rows > 12 || p.cols > 12 || !Array.isArray(p.seats) || p.seats.length !== p.rows * p.cols || !p.seats.every((v) => typeof v === 'string')) throw new Error('bad');
    if (d.bank && !d.bank.every((q) => typeof q.stem === 'string' && Array.isArray(q.options) && q.options.every((o) => typeof o === 'string') && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)) throw new Error('bad');
    if (d.exports && (!Array.isArray(d.exports) || !d.exports.every((r) => id(r) && typeof r.dest === 'string' && Array.isArray(r.files)))) throw new Error('bad');
    if (d.reflections && !d.reflections.every((r) => typeof r.date === 'string' && typeof r.action === 'string')) throw new Error('bad');
    return d;
  }
  /** Replace the data on this device. Learner names and seating never travel to the cloud, so they are kept from this device. */
  function applyData(d, keepLocal) {
    const next = Object.assign(blank(), d);
    for (const k of keepLocal || []) next[k] = data[k];
    clearTimeout(timer); data = next; plan = null; save(); location.reload();
  }
  $('restore').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      const d = j && j.app === KEY && j.data;
      validData(d);
      if (!confirm('Replace the work on this device with the backup?')) return;
      applyData(d);
    } catch (err) { alert('That file is not a Teacher\'s Toolkit backup.'); }
    finally { e.target.value = ''; }
  });
  $('stageClose').onclick = close;
  document.addEventListener('keydown', (e) => { if (stage.hidden) return; if (e.key === 'Escape') close(); else if (keys) keys(e); });
  window.addEventListener('pagehide', () => keep());

  /* Small API for scholi-teacher-studio.js (rubrics, bank, seating, resources, reflection). */
  const ctx = window.ScholiToolkit = {
    get data() { return data; }, save, uid, today, className, classById, li, empty, x, esc, $, val, present, fail, header, nameLine, show, close, names, go, drawAll, drawToday, keep,
    validData, applyData, act: (name, fn) => { ACT[name] = fn; }, setKeys: (fn) => { keys = fn; }, hooks: [], lastAnalysis: null, csv, flash
  };
  const redraw = drawAll;
  drawAll = () => { redraw(); ctx.hooks.forEach((h) => h()); };
  drawAll(); materialHelp();
  openPlan(data.plans.slice().sort((a, b) => b.updated - a.updated)[0] || newPlan());
  go(location.hash.slice(1) || 'today');
})();
