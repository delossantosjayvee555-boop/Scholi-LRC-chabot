/* Teacher's Toolkit, part 2: rubric, question bank, seating, exit tickets, quiz game, reflection,
 * resource finder, curriculum packs and journal export. Everything is saved in this browser only. */
(function () {
  'use strict';
  const K = window.ScholiToolkit, T = window.ScholiTeacher, X = window.ScholiExport;
  if (!K || !T) return;
  const { $, val, esc, li, empty, x, uid, today, save, present, fail, header, show, className, classById } = K;
  const d = () => K.data;
  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const ask = (m) => confirm(m);

  /* ---------- rubric ---------- */
  let rubric = null;
  function rubricFromFields() {
    const levels = val('rbLevels').split('\n').filter((l) => l.trim()).map((l) => { const f = l.split('|'); return { name: (f[0] || '').trim(), points: Number((f[1] || '').trim()) }; });
    return T.buildRubric(levels, $('rbRows').value);
  }
  K.act('buildRubric', () => {
    try {
      rubric = rubricFromFields();
      const title = val('rbTitle') || 'Performance task';
      const w = [3, ...rubric.levels.map(() => 3), 1];
      present($('rbOut'), [{ h: 'Scoring rubric: ' + title, center: true }, { p: 'Name: ______________________   Section: ____________   Date: __________' }, { table: rubric.table, head: true, widths: w }, { p: 'Maximum score: ' + rubric.max + ' points.   Total: ________ / ' + rubric.max, bold: true },
        ...(rubric.blank ? [{ p: 'Some descriptors are blank. Fill them in before using this rubric.', italic: true }] : []), { p: 'Prepared by: ______________________     Checked by: ______________________' }], 'rubric-' + title, { landscape: rubric.levels.length > 3, csv: rubric.table });
    } catch (e) { fail($('rbOut'), e); }
  });
  K.act('scoreRubric', () => {
    try {
      if (!rubric) rubric = rubricFromFields();
      const nums = val('rbScore').split(/[\s,;]+/).filter(Boolean).map(Number);
      const picks = nums.map((n) => rubric.levels.findIndex((l) => l.points === n));
      if (picks.some((i) => i < 0)) throw new Error('Each number must be one of the level points: ' + rubric.levels.map((l) => l.points).join(', ') + '.');
      const r = T.rubricScore(rubric, picks);
      $('rbScoreOut').textContent = 'Score: ' + r.score + ' of ' + r.max + ' (' + r.percent + '%). Turning this into a grade follows your school\'s grading policy.';
    } catch (e) { $('rbScoreOut').textContent = e.message; }
  });

  /* ---------- question bank ---------- */
  const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  K.act('saveBank', () => {
    const q = T.parseQuestions($('testText').value);
    if (!q.items.length) return fail($('testOut'), 'Type your questions first.');
    if (q.errors.length) return fail($('testOut'), q.errors.slice(0, 5).join(' '));
    let added = 0;
    for (const it of q.items) {
      const sig = norm(it.stem + '|' + it.options.join('|'));
      if (d().bank.some((b) => norm(b.stem + '|' + b.options.join('|')) === sig) || d().bank.length >= 500) continue;
      d().bank.push({ id: uid(), stem: it.stem, options: it.options, answer: it.answer, comp: val('qbComp'), level: val('qbLevel'), added: today() }); added++;
    }
    save(); drawBank(); $('testWarn').textContent = added + ' question(s) saved to your bank' + (added < q.items.length ? ' (' + (q.items.length - added) + ' already there).' : '.');
  });
  function drawBank() {
    const f = val('qbFilter').toLowerCase(), lv = $('qbLevelFilter').value;
    const list = d().bank.filter((b) => (!lv || b.level === lv) && (!f || (b.stem + ' ' + b.comp).toLowerCase().includes(f)));
    $('bankList').innerHTML = list.map((b) => li('<input type="checkbox" data-bk="' + b.id + '" aria-label="Use this question"><span>' + esc(b.stem) + '<br><small>Answer ' + T.LETTERS[b.answer] + ' · ' + (b.level ? esc(b.level) + ' · ' : '') + esc(b.comp || 'no competency tag') + '</small></span>' + x('bkdel', b.id))).join('') || empty(d().bank.length ? 'Nothing matches.' : 'No saved questions yet.');
  }
  K.act('bankToTest', () => {
    const ids = [...document.querySelectorAll('[data-bk]:checked')].map((c) => c.dataset.bk);
    const picked = d().bank.filter((b) => ids.includes(b.id));
    if (!picked.length) { alert('Tick at least one question.'); return; }
    const box = $('testText'), add = picked.map(T.questionText).join('\n\n');
    box.value = (box.value.trim() ? box.value.trim() + '\n\n' : '') + add; box.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* ---------- seating ---------- */
  let swapFrom = -1;
  const seatKey = () => $('roomClass').value || '_';
  const plan = () => d().seating[seatKey()];
  function drawSeat() {
    const p = plan();
    if (!p) { $('seatGrid').innerHTML = empty('Type your class list above, then press “Arrange”.'); return; }
    $('seatGrid').innerHTML = '<div class="front">FRONT OF ROOM</div><div class="seatgrid" style="grid-template-columns:repeat(' + p.cols + ',minmax(0,1fr))">' + p.seats.map((n, i) => '<button type="button" class="seat' + (i === swapFrom ? ' on' : '') + (n ? '' : ' free') + '" data-seat="' + i + '" aria-label="Seat ' + (i + 1) + ': ' + esc(n || 'empty') + '">' + esc(n || '·') + '</button>').join('') + '</div>';
  }
  K.act('seatMake', () => {
    try {
      const p = T.seatPlan(K.names(), Number(val('seatRows')), Number(val('seatCols')), Math.random);
      d().seating[seatKey()] = p; swapFrom = -1; save(); drawSeat();
    } catch (e) { alert(e.message); }
  });
  K.act('seatShow', () => {
    const p = plan(); if (!p) { alert('Arrange the class list first.'); return; }
    const hide = $('seatHide').checked;
    show('<h2>Seating plan</h2><div class="front">FRONT OF ROOM</div><div class="grid seatstage" style="grid-template-columns:repeat(' + p.cols + ',minmax(0,1fr))">' + p.seats.map((n, i) => '<div class="box">' + (n ? (hide ? 'Seat ' + (i + 1) : esc(n)) : '&nbsp;') + '</div>').join('') + '</div>');
  });
  K.act('seatPrint', () => {
    const p = plan(); if (!p) { alert('Arrange the class list first.'); return; }
    const rows = []; for (let r = 0; r < p.rows; r++) rows.push(p.seats.slice(r * p.cols, (r + 1) * p.cols).map((n, c) => n || '(' + (r * p.cols + c + 1) + ')'));
    const cls = classById($('roomClass').value);
    present($('seatOut'), [{ h: 'Seating plan', center: true }, ...(cls ? [{ p: className(cls), center: true }] : []), { p: 'FRONT OF ROOM', center: true, bold: true }, { table: rows }, { p: 'Teacher\'s copy. Keep it private: it lists learners.', italic: true }], 'seating-plan', { landscape: true });
  });

  /* ---------- exit tickets ---------- */
  const prompts = () => val('exitText').split('\n').filter((l) => l.trim());
  K.act('exitMake', () => {
    try { const t = T.exitTickets(prompts(), Number(val('exitCopies'))); present($('exitOut'), [{ table: t.table, widths: [1, 1] }, { p: 'Cut along the lines. Learners may leave their name off.', italic: true }], 'exit-tickets'); } catch (e) { fail($('exitOut'), e); }
  });
  K.act('exitShow', () => {
    const l = prompts(); if (!l.length) { alert('Type your prompts first.'); return; }
    show('<h2>Exit ticket</h2><ol>' + l.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ol><p>How sure am I? 3 – I can explain it · 2 – Almost · 1 – Need help</p>');
  });

  /* ---------- quiz game (teacher-controlled, no learner devices) ---------- */
  K.act('gameStart', () => {
    const q = T.parseQuestions($('testText').value);
    if (!q.items.length) { alert('Type your questions in Test Maker first.'); return; }
    if (q.errors.length) { alert(q.errors.slice(0, 3).join(' ')); return; }
    const items = q.items, n = clamp(Math.floor(Number(val('gameTeams'))) || 1, 1, 8), score = Array(n).fill(0);
    let i = 0, shown = false;
    const board = () => '<div class="scoreboard">' + score.map((s, k) => '<span>Team ' + (k + 1) + ': <b>' + s + '</b></span>').join('') + '</div>';
    const draw = () => {
      const body = K.$('stageBody');
      if (i >= items.length) { body.innerHTML = '<h2>Final scores</h2>' + board() + '<div><button type="button" class="go" id="gAgain">Play again</button></div>'; $('gAgain').onclick = () => { score.fill(0); i = 0; shown = false; draw(); }; K.setKeys(null); return; }
      const it = items[i];
      body.innerHTML = '<p>Question ' + (i + 1) + ' of ' + items.length + '</p><h2>' + esc(it.stem) + '</h2><div class="opts">' + it.options.map((o, j) => '<div class="opt' + (shown && j === it.answer ? ' right' : '') + '"><b>' + T.LETTERS[j] + '</b> ' + esc(o) + '</div>').join('') + '</div>' + board() +
        '<div>' + (shown ? score.map((_, k) => '<button type="button" class="go" data-g="' + k + '">+1 Team ' + (k + 1) + '</button>').join('') + '<button type="button" class="go" id="gNext">Next →</button>' : '<button type="button" class="go" id="gShow">Show the answer</button>') + '</div><p class="small">Space or → also moves on.</p>';
      body.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { score[+b.dataset.g]++; draw(); }; });
      const go = () => { if (!shown) shown = true; else { i++; shown = false; } draw(); };
      if ($('gShow')) $('gShow').onclick = go; if ($('gNext')) $('gNext').onclick = go;
      K.setKeys((e) => { if (e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); go(); } });
    };
    show(''); draw();
  });

  /* ---------- reflection and recovery ---------- */
  function drawRefl() {
    $('reflList').innerHTML = d().reflections.slice().sort((a, b) => b.date.localeCompare(a.date)).map((r) => { const c = classById(r.classId); return li('<span><small>' + esc(r.date) + (c ? ' · ' + esc(className(c)) : '') + ' · ' + esc(r.action) + (r.mps !== '' ? ' · MPS ' + esc(r.mps) + '%' : '') + '</small><br>' + esc(r.items || r.note || '') + (r.activity ? '<br><small>Plan: ' + esc(r.activity) + '</small>' : '') + '</span>' + x('rfdel', r.id)); }).join('') || empty('No reflections yet.');
  }
  K.act('addReflection', () => {
    const r = { id: uid(), date: val('rfDate') || today(), classId: $('rfClass').value, mps: val('rfMps') === '' ? '' : String(Math.round(clamp(Number(val('rfMps')), 0, 100) * 100) / 100), items: val('rfItems'), note: val('rfNote'), action: val('rfAction'), activity: val('rfActivity'), follow: val('rfFollow') };
    if (!r.items && !r.note) { alert('Write what you observed or the items to review.'); return; }
    d().reflections.push(r);
    if (r.follow) d().tasks.push({ id: uid(), text: 'Follow up (' + r.action.toLowerCase() + '): ' + (r.items || r.note).slice(0, 80), due: r.follow, done: false });
    save(); for (const id of ['rfMps', 'rfItems', 'rfNote', 'rfActivity', 'rfFollow']) $(id).value = ''; drawRefl(); K.drawToday();
  });
  K.act('toReflect', () => {
    const a = K.lastAnalysis; if (!a) { alert('Score and analyze a test first.'); return; }
    $('rfMps').value = a.mps.toFixed(2); $('rfItems').value = a.least.length ? 'Items ' + a.least.join(', ') + ' (below 50% correct)' : ''; $('rfDate').value = today(); K.go('reflect');
  });
  K.act('rfFind', () => { $('frQ').value = val('rfItems').replace(/^Items [\d, ]+/, '').trim() || val('rfNote').slice(0, 80); K.go('finder'); });
  K.act('exportReflections', () => {
    const rows = [['Date', 'Class', 'MPS %', 'Observed', 'Follow-up', 'Activity or resource', 'Follow up on'], ...d().reflections.map((r) => { const c = classById(r.classId); return [r.date, c ? className(c) : '', r.mps, [r.items, r.note].filter(Boolean).join('. '), r.action, r.activity, r.follow]; })];
    present($('reflOut'), [{ h: 'Reflection and follow-up record', center: true }, { table: rows.map((r) => r.map(String)), head: true, widths: [2, 3, 1, 6, 3, 5, 2] }, { p: 'Teacher\'s own notes. No learner names.', italic: true }], 'reflection-record', { landscape: true, csv: rows });
  });

  /* ---------- curriculum packs ---------- */
  const histOf = (id) => d().bowHistory[id] || (d().bowHistory[id] = []);
  K.act('packExport', async () => {
    const id = $('bowClass').value, list = d().bow[id] || [], meta = d().bowMeta[id] || {}, cls = classById(id);
    const title = meta.title || val('bowSource');
    if (!id || !list.length) { alert('Choose a class that has competencies.'); return; }
    if (!title) { alert('Type the source document and page above first. A pack must name its source.'); return; }
    const entries = list.map((b) => ({ term: b.term || 0, week: b.week || 0, code: b.code || '', text: b.text, page: b.page || '' }));
    const pack = { format: 'scholi-bow-pack', version: 1, grade: cls ? cls.grade : '', subject: cls ? cls.subject : '', source: { title, url: meta.url || '', revision: val('packRevision') || meta.revision || '', effective: meta.effective || '' }, reviewed: val('packReviewer') ? { by: val('packReviewer'), date: today() } : null, fingerprint: await T.sha256(JSON.stringify(entries)), entries };
    X.download('scholi-bow-pack-' + today() + '.json', JSON.stringify(pack, null, 1), 'application/json');
  });
  $('packFile').addEventListener('change', async (e) => {
    const f = e.target.files[0], id = $('bowClass').value;
    try {
      if (!f) return;
      if (!id) throw new Error('Choose a class first.');
      if (f.size > 400000) throw new Error('That file is too large for a pack.');
      const pack = T.checkPack(JSON.parse(await f.text()));
      const hash = await T.sha256(JSON.stringify(pack.entries.map((b) => ({ term: b.term, week: b.week, code: b.code, text: b.text, page: b.page }))));
      if (!ask('Import ' + pack.entries.length + ' competencies from “' + pack.source.title + '”?\n' + (pack.reviewed ? 'Reviewed by ' + pack.reviewedBy + '.' : 'This pack has NO named reviewer and will be marked Unreviewed.') + '\nYour current list for this class is kept as a version you can restore.')) return;
      histOf(id).unshift({ at: Date.now(), list: d().bow[id] || [], meta: d().bowMeta[id] || null }); d().bowHistory[id] = histOf(id).slice(0, 3);
      d().bow[id] = pack.entries.map((b) => ({ ...b, source: pack.source.title + (pack.source.revision ? ', ' + pack.source.revision : '') }));
      d().bowMeta[id] = { title: pack.source.title, url: pack.source.url, revision: pack.source.revision, effective: pack.source.effective, reviewed: pack.reviewed, reviewedBy: pack.reviewedBy, hash };
      save(); K.drawAll();
    } catch (err) { alert(err.message === 'bad' || err instanceof SyntaxError ? 'That file is not a readable pack.' : err.message); }
    finally { e.target.value = ''; }
  });
  K.act('packRestore', () => {
    const id = $('bowClass').value, h = histOf(id)[0];
    if (!h) { alert('There is no earlier version for this class.'); return; }
    if (!ask('Go back to the version saved ' + new Date(h.at).toLocaleString() + '?')) return;
    d().bow[id] = h.list; if (h.meta) d().bowMeta[id] = h.meta; else delete d().bowMeta[id]; d().bowHistory[id].shift(); save(); K.drawAll();
  });

  /* ---------- journal export ---------- */
  K.act('exportNotes', () => {
    const f = $('noteFilter').value, list = d().notes.filter((n) => !f || (n.kind || 'Reflection') === f).slice().reverse();
    if (!list.length) { fail($('notesOut'), 'There are no entries to export.'); return; }
    present($('notesOut'), [{ h: 'Professional journal' + (f ? ': ' + f : ''), center: true }, ...list.flatMap((n) => [{ p: n.date + ' · ' + (n.kind || 'Reflection'), bold: true }, { p: n.text }]), { p: 'Entries are the teacher\'s own words. Add certificates or other evidence yourself.', italic: true }], 'professional-journal');
  });

  /* ---------- resource finder ---------- */
  let found = [];
  const who = (r) => { const a = r.authors || []; if (!a.length) return 'No author listed'; const n = (p) => p.family || p.name || ''; return n(a[0]) + (a.length > 1 ? ' et al.' : ''); };
  async function loadProviders() {
    const box = $('frProviders');
    try {
      const j = await (await fetch('/api/teacher/resources')).json();
      if (!j.ok) throw new Error('x');
      $('frDirList').innerHTML = (j.directory || []).filter((x) => safeUrl(x.url)).map((x) => li('<span><a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(x.name) + '</a><br><small>' + esc(x.note) + '</small></span>')).join('');
      box.innerHTML = '<legend>Sources</legend>' + j.adapters.map((a) => '<label class="check"><input type="checkbox" data-prov="' + esc(a.id) + '"' + (a.ready ? ' checked' : ' disabled') + '>' + esc(a.name) + (a.kind === 'image' ? ' (images)' : a.kind === 'book' ? ' (books)' : '') + (a.ready ? '' : ' (not set up)') + ' <small><a href="' + esc(safeUrl(a.terms)) + '" target="_blank" rel="noopener noreferrer">terms</a></small></label>').join('');
    } catch (e) { box.innerHTML = '<legend>Sources</legend><span class="small">Resource search is not available right now. Everything else still works.</span>'; }
  }
  function badge(t, cls) { return '<span class="badge2 ' + (cls || '') + '">' + esc(t) + '</span> '; }
  function card(r, i) {
    const link = safeUrl(r.url), lic = r.license || {};
    const ver = { 'cross-checked': 'Found in 2+ sources', 'doi-present': 'Has a DOI', unverified: 'Not verified' }[r.verification] || 'Not verified';
    const img = r.imageUrl && /^https:\/\/upload\.wikimedia\.org\//.test(r.imageUrl) ? '<img class="thumb" src="' + esc(r.imageUrl) + '" alt="' + esc(r.title) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '';
    return '<article class="rcard">' + img + '<h4>' + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(r.title) + '</a>' : esc(r.title)) + '</h4><p class="small">' + esc(who(r)) + (r.year ? ' (' + esc(r.year) + ')' : '') + (r.source ? ' · ' + esc(r.source) : '') + '</p><p>' +
      (r.retracted ? badge('RETRACTED or withdrawn: do not use', 'bad') : '') + (r.oa ? badge('Open access', 'good') : '') + (r.kind === 'image' ? badge('Image') : r.kind === 'book' ? badge('Book or text') : '') + (r.ageCheck ? badge('Check age-appropriateness', 'warn') : '') + (r.peerReviewed === true ? badge('Peer reviewed (per ERIC)') : '') + badge(ver) + badge(lic.code ? 'License: ' + lic.code : 'No license info', lic.reuse ? 'good' : 'warn') + r.providers.map((p) => badge(p)).join('') + '</p>' +
      '<p class="small">' + esc(r.why || '') + '</p><p class="small"><strong>Rights:</strong> ' + esc(lic.note || '') + ' <em>Metadata and citation may be copied; full text: ' + esc((r.rights || {}).fullText || 'link-only').replace(/-/g, ' ') + '.</em></p>' +
      '<div class="bar"><button type="button" class="mini" data-fradd="' + i + '">+ Add to my list</button><button type="button" class="mini" data-frcite="' + i + '">Copy citation</button>' + (link ? '<button type="button" class="mini" data-frlink="' + i + '">Copy link</button>' : '') + (r.attribution ? '<button type="button" class="mini" data-frattr="' + i + '">Copy attribution</button>' : '') + '</div></article>';
  }
  K.act('frSearch', async () => {
    const q = val('frQ'), btn = document.querySelector('[data-act=frSearch]');
    if (q.length < 3) { $('frStatus').textContent = 'Type at least three characters.'; return; }
    btn.disabled = true; $('frStatus').textContent = 'Searching…'; $('frResults').innerHTML = '';
    try {
      const body = { q, subject: val('frSubject'), kind: $('frKind').value, license: $('frLicense').value, providers: [...document.querySelectorAll('[data-prov]:checked')].map((c) => c.dataset.prov) };
      const r = await fetch('/api/teacher/resources', { signal: AbortSignal.timeout(45000), method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'Search is unavailable right now.');
      found = j.results;
      const st = Object.entries(j.status).map(([k, v]) => k + ': ' + (v.ok ? v.count + ' found' : v.reason)).join(' · ');
      $('frStatus').textContent = found.length + ' result(s). ' + st;
      $('frResults').innerHTML = found.map(card).join('') || empty('Nothing found. Try different or fewer words.');
    } catch (e) { $('frStatus').textContent = e.name === 'TimeoutError' ? 'The search took too long. Please try again.' : e.message; }
    finally { btn.disabled = false; }
  });
  const curList = () => d().resLists.find((l) => l.id === $('frList').value);
  function drawLists() {
    const keep = $('frList').value;
    $('frList').innerHTML = d().resLists.length ? d().resLists.map((l) => '<option value="' + l.id + '">' + esc(l.name) + ' (' + l.items.length + ')</option>').join('') : '<option value="">No lists yet</option>';
    $('frList').value = d().resLists.some((l) => l.id === keep) ? keep : (d().resLists[0] || {}).id || '';
    const l = curList();
    $('frListOut').innerHTML = l ? (l.items.map((it) => '<article class="rcard"><h4>' + (safeUrl(it.url) ? '<a href="' + esc(safeUrl(it.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + '</a>' : esc(it.title)) + '</h4><p class="small">' + esc(it.citation) + '</p>' + (it.retracted ? '<p class="err">Retracted or withdrawn: remove this.</p>' : '') +
      '<div class="row"><div class="f"><label for="n_' + it.id + '">My note</label><input id="n_' + it.id + '" data-frnote="' + it.id + '" maxlength="300" value="' + esc(it.note || '') + '"></div><div class="f"><label for="g_' + it.id + '">Grade level I will use it for</label><input id="g_' + it.id + '" data-frgrade="' + it.id + '" maxlength="30" value="' + esc(it.grade || '') + '"></div></div>' + x('frdel', it.id) + '</article>').join('') || empty('This list is empty.')) : '';
  }
  K.act('frCreate', () => { const n = val('frNewList'); if (!n) { alert('Name the list.'); return; } const l = { id: uid(), name: n, items: [] }; d().resLists.push(l); save(); $('frNewList').value = ''; drawLists(); $('frList').value = l.id; drawLists(); });
  K.act('frDeleteList', () => { const l = curList(); if (l && ask('Delete the list “' + l.name + '”?')) { d().resLists = d().resLists.filter((z) => z !== l); save(); drawLists(); } });
  const asItem = (r) => ({ id: uid(), title: r.title, authors: r.authors, year: r.year, source: r.source, doi: r.doi, url: r.url, citation: r.citation, license: r.license, rights: r.rights, providers: r.providers, kind: r.kind, imageUrl: r.imageUrl, attribution: r.attribution, ageCheck: r.ageCheck, verification: r.verification, retracted: !!r.retracted, oa: r.oa, retrievedAt: r.retrievedAt, note: '', grade: '' });
  function frAdd(r) {
    let l = curList();
    if (!l) { l = { id: uid(), name: 'My resources', items: [] }; d().resLists.push(l); }
    if (l.items.some((z) => (r.doi && z.doi === r.doi) || (!r.doi && z.title === r.title))) { $('frStatus').textContent = 'Already in “' + l.name + '”.'; return; }
    if (l.items.length >= 200) { $('frStatus').textContent = 'This list is full (200).'; return; }
    l.items.push(asItem(r)); save(); drawLists(); $('frList').value = l.id; drawLists(); $('frStatus').textContent = 'Added to “' + l.name + '”.';
  }
  K.act('frExport', () => {
    const l = curList(); if (!l || !l.items.length) { fail($('frExportOut'), 'Add resources to a list first.'); return; }
    const sorted = l.items.slice().sort((a, b) => a.citation.localeCompare(b.citation));
    const refs = sorted.map((i) => i.citation).join('\n');
    const rights = [['Title', 'Found in', 'DOI or link', 'License', 'What I may do', 'Credit line to use', 'Retrieved', 'Checked', 'My note'], ...sorted.map((i) => [i.title, i.providers.join(', '), i.doi ? 'doi:' + i.doi : i.url || '', (i.license && i.license.code) || 'none reported', ((i.license && i.license.note) || '') + (i.retracted ? ' RETRACTED OR WITHDRAWN.' : ''), i.attribution || i.citation, i.retrievedAt || '', i.verification === 'cross-checked' ? 'In 2+ sources' : i.verification === 'doi-present' ? 'Has DOI' : 'Not verified', i.note || ''])];
    present($('frExportOut'), [{ h: l.name, center: true }, { h: 'References (APA 7th edition)', level: 2 }, { p: sorted.map((i) => i.citation).join('\n\n') }, { p: 'Check capitalization and italics against the APA manual before submitting.', italic: true },
      { h: 'Rights and provenance', level: 2 }, { table: rights, head: true, widths: [4, 2, 3, 2, 5, 4, 2, 2, 3] }, { p: 'Rights are what the source reported. Open access does not by itself allow copying or adapting. Where the license is missing, NonCommercial or unclear, use the link only.', italic: true }],
    'resource-list-' + l.name, { landscape: true, retracted: l.items.some((i) => i.retracted), cites: refs, csv: rights, pack: [['references.txt', refs + '\n'], ['rights-manifest.csv', K.csv(rights)], ['README.txt', 'Resource list: ' + l.name + '\nMetadata only. Full texts are not included. See rights-manifest.csv before reusing anything.\n']] });
  });

  /* ---------- delegated events ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const s = b.dataset;
    if (s.seat !== undefined) {
      const i = +s.seat, p = plan(); if (!p) return;
      if (swapFrom < 0) swapFrom = i; else { if (swapFrom !== i) { d().seating[seatKey()] = T.swapSeats(p, swapFrom, i); save(); } swapFrom = -1; }
      drawSeat();
    } else if (s.bkdel) { d().bank = d().bank.filter((q) => q.id !== s.bkdel); save(); drawBank(); }
    else if (s.rfdel) { if (ask('Delete this reflection?')) { d().reflections = d().reflections.filter((r) => r.id !== s.rfdel); save(); drawRefl(); } }
    else if (s.fradd !== undefined) frAdd(found[+s.fradd]);
    else if (s.frcite !== undefined) X.copy(found[+s.frcite].citation, b);
    else if (s.frlink !== undefined) X.copy(found[+s.frlink].url, b);
    else if (s.frattr !== undefined) X.copy(found[+s.frattr].attribution, b);
    else if (s.frdel) { const l = curList(); if (l) { l.items = l.items.filter((z) => z.id !== s.frdel); save(); drawLists(); } }
  });
  document.addEventListener('change', (e) => {
    const t = e.target, s = t.dataset, l = curList();
    if (t.id === 'roomClass') { swapFrom = -1; drawSeat(); }
    else if (t.id === 'frList') drawLists();
    else if (t.id === 'qbLevelFilter') drawBank();
    else if (l && (s.frnote || s.frgrade)) { const it = l.items.find((z) => z.id === (s.frnote || s.frgrade)); if (it) { if (s.frnote) it.note = t.value; else it.grade = t.value; save(); } }
  });
  $('qbFilter').addEventListener('input', drawBank);

  K.hooks.push(() => { drawBank(); drawRefl(); drawSeat(); drawLists(); });
  $('rfDate').value = today();
  loadProviders(); drawBank(); drawRefl(); drawSeat(); drawLists();
})();
