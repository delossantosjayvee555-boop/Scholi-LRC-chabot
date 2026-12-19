/* Librarian page for the Scholi Video Library. The PIN is kept in memory only. All text from the server is set with textContent. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
  let PIN = '', S = { videos: [], subjects: [], kinds: [], persistent: false };
  const say = (id, text, ok) => { const n = $(id); n.textContent = text || ''; n.className = 'msg ' + (ok === undefined ? '' : ok ? 'ok' : 'bad'); };
  async function api(action, extra) {
    const r = await fetch('/api/videolib/admin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-pin': PIN }, body: JSON.stringify({ action, ...extra }) });
    const j = await r.json().catch(() => ({ ok: false, error: 'Unexpected reply.' }));
    if (!r.ok) j.ok = false;
    return j;
  }
  const opts = (sel, items, first) => { sel.replaceChildren(...(first ? [el('option', { value: '', textContent: first })] : []), ...items.map((x) => el('option', { value: x, textContent: x }))); };
  const gradeOpts = (sel) => { sel.replaceChildren(...[1, 2, 3, 4, 5, 6].map((g) => el('option', { value: String(g), textContent: 'Grade ' + g }))); };

  function stats() {
    const st = { approved: 0, pending: 0, hidden: 0 }; let stale = 0;
    const cut = Date.now() - 30 * 86400e3;
    for (const v of S.videos) { st[v.status]++; if (!(Date.parse(v.meta?.checkedAt || '') > cut)) stale++; }
    $('stats').replaceChildren(el('span', { textContent: S.videos.length + ' videos' }), el('span', { textContent: st.approved + ' approved' }), el('span', { textContent: st.pending + ' need review' }), el('span', { textContent: st.hidden + ' hidden' }), el('span', { textContent: stale + ' to recheck' }));
  }

  function row(v) {
    const media = el('div', { className: 'm' }, el('img', { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }));
    const prev = el('button', { type: 'button', textContent: '\u25B6', ariaLabel: 'Preview ' + v.title });
    prev.onclick = () => media.replaceChildren(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1`, title: v.title, allow: 'encrypted-media; picture-in-picture; fullscreen', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' }));
    media.append(prev);
    const mk = (label, sel) => el('label', { textContent: label }, sel);
    const gmin = el('select'), gmax = el('select'), sub = el('select'), lang = el('select'), st = el('select'), kind = el('select'), aud = el('select');
    opts(aud, ['learner', 'faculty', 'both']); aud.value = v.audience || 'learner';
    const obj = el('textarea', { value: (v.objectives || []).join('\n'), style: 'min-height:60px;font-family:inherit' }), tgs = el('input', { value: (v.tags || []).join(', '), maxLength: 200 });
    gradeOpts(gmin); gradeOpts(gmax); opts(sub, S.subjects, '(no subject)'); opts(kind, S.kinds);
    opts(lang, ['en', 'fil', 'both']); opts(st, ['approved', 'pending', 'hidden']);
    gmin.value = String(v.gradeMin); gmax.value = String(v.gradeMax); sub.value = v.subject; lang.value = v.lang; st.value = v.status; kind.value = v.kind;
    const kw = el('input', { value: v.keywords.join(', '), maxLength: 300 }), cur = el('input', { value: v.curriculum, maxLength: 120 }), note = el('input', { value: v.note, maxLength: 240 });
    const msg = el('span', { className: 'msg' });
    const save = el('button', { type: 'button', className: 'ghost', textContent: 'Save' });
    save.onclick = async () => {
      save.disabled = true;
      const r = await api('update', { id: v.id, patch: { gradeMin: +gmin.value, gradeMax: +gmax.value, subject: sub.value, lang: lang.value, status: st.value, kind: kind.value, audience: aud.value, objectives: obj.value, tags: tgs.value, keywords: kw.value, curriculum: cur.value, note: note.value } });
      save.disabled = false; msg.textContent = r.ok ? 'Saved' : r.error; msg.className = 'msg ' + (r.ok ? 'ok' : 'bad');
      if (r.ok) { S.videos[S.videos.findIndex((x) => x.id === v.id)] = r.video; stats(); }
    };
    const del = el('button', { type: 'button', className: 'del', textContent: 'Remove' });
    del.onclick = async () => { if (!confirm('Remove this video from the library?')) return; const r = await api('remove', { id: v.id }); if (r.ok) { S.videos = S.videos.filter((x) => x.id !== v.id); stats(); render(); } else { msg.textContent = r.error; msg.className = 'msg bad'; } };
    const checked = v.meta?.checkedAt ? v.meta.checkedAt.slice(0, 10) : 'never';
    return el('div', { className: 'v' }, media, el('div', {},
      el('h3', { textContent: v.title || v.id }),
      el('div', { className: 'hint' }, el('span', { className: 'badge b-' + v.status, textContent: { approved: 'Approved', pending: 'Needs review', hidden: 'Hidden' }[v.status] }), v.trusted ? el('span', { className: 'badge b-t', textContent: 'Reputable channel' }) : '', `${v.channel || 'channel unknown'} \u00B7 ${v.duration ? Math.floor(v.duration / 60) + ':' + String(v.duration % 60).padStart(2, '0') : 'length unknown'} \u00B7 checked ${checked} \u00B7 `, el('a', { href: 'https://www.youtube.com/watch?v=' + v.id, target: '_blank', rel: 'noopener noreferrer', textContent: 'open' })),
      v.note && v.status === 'pending' ? el('div', { className: 'hint', textContent: v.note }) : '',
      el('div', { className: 'ed' }, mk('From grade', gmin), mk('To grade', gmax), mk('Subject', sub), mk('Language', lang), mk('Type', kind), mk('For', aud), mk('Status', st)),
      el('div', { className: 'ed' }, mk('Keywords', kw), mk('Curriculum', cur), mk('Curriculum tags', tgs), mk('Note to learners', note)),
      el('div', { className: 'ed', style: 'grid-template-columns:1fr' }, mk('Learning objectives (one per line)', obj)),
      el('div', { className: 'acts' }, save, del, msg)));
  }

  function render() {
    const q = $('fq').value.trim().toLowerCase(), fs = $('fs').value, fsub = $('fsub').value;
    const rows = S.videos.filter((v) => (!fs || v.status === fs) && (!fsub || v.subject === fsub) && (!q || [v.title, v.channel, ...v.keywords].join(' ').toLowerCase().includes(q)));
    $('list').replaceChildren(...rows.slice(0, 60).map(row));
    say('listMsg', rows.length > 60 ? `Showing 60 of ${rows.length}. Narrow the search to see the rest.` : rows.length ? '' : 'No videos here yet.');
  }

  async function load() {
    const r = await api('get');
    if (!r.ok) { say('loginMsg', r.error, false); return false; }
    S = { ...S, ...r };
    $('storeWarn').hidden = r.persistent;
    $('keyMsg').textContent = r.hasKey ? 'YouTube API key found: durations and availability are filled in automatically.' : 'No YOUTUBE_API_KEY set: videos are still checked with YouTube, but durations stay blank.';
    stats(); render(); return true;
  }
  const grades = (s, d) => { const m = /^\s*([1-6])\s*(?:[-\u2013]\s*([1-6]))?\s*$/.exec(s || ''); return m ? { gradeMin: +m[1], gradeMax: +(m[2] || m[1]) } : d; };
  const base = () => ({ gradeMin: +$('gmin').value, gradeMax: +$('gmax').value, subject: $('subj').value, lang: $('lang').value, kind: $('kind').value, keywords: $('kw').value, curriculum: $('cur').value, note: $('note').value, audience: $('aud').value, objectives: $('obj').value, tags: $('tags').value, auto: $('auto').checked, status: $('appr').checked ? 'approved' : 'pending' });

  async function start() {
    $('loginMsg').textContent = '';
    const r = await api('check');
    if (!r.ok) { say('loginMsg', r.error || 'Wrong PIN.', false); return; }
    gradeOpts($('gmin')); gradeOpts($('gmax')); $('gmax').value = '6';
    if (!(await load())) return;
    opts($('subj'), S.subjects, '(choose a subject)'); opts($('kind'), S.kinds); opts($('fsub'), S.subjects, 'All');
    $('login').hidden = true; $('app').hidden = false; loadStarter();
    fetch('/api/videolib/channels').then((x) => x.json()).then((j) => $('chan').replaceChildren(...j.channels.map((c) => el('p', {}, el('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer', textContent: c.name }), ` \u2014 ${c.about} (Grades ${c.grades}; ${c.subjects.join(', ')})`)))).catch(() => {});
  }
  const unlock = () => { PIN = $('pin').value; start(); };
  $('go').onclick = unlock; $('pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') unlock(); });
  for (const id of ['fq', 'fs', 'fsub']) $(id).addEventListener('input', render);


  // ---- starter pack ----
  async function loadStarter() {
    const r = await api('starter'); if (!r.ok) return;
    const box = $('starterList'); box.replaceChildren();
    for (const x of r.starter) {
      const row = el('div', { className: 'hint', style: 'padding:6px 0;border-top:1px solid var(--line)' });
      if (x.type === 'direct') { row.append(el('b', { textContent: `${x.n}. ` }), el('a', { href: 'https://www.youtube.com/watch?v=' + x.id, target: '_blank', rel: 'noopener noreferrer', textContent: 'youtu.be/' + x.id }), x.inLibrary ? ' \u2014 in the library' : ' \u2014 not added yet'); box.append(row); continue; }
      const out = el('div'), find = el('button', { type: 'button', className: 'ghost', textContent: 'Find videos' });
      row.append(el('b', { textContent: `${x.n}. ` }), el('span', { textContent: x.query + ' ' }), find, ' ', el('a', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(x.query), target: '_blank', rel: 'noopener noreferrer', textContent: 'open search' }), out);
      find.onclick = async () => {
        find.disabled = true; out.replaceChildren(el('div', { textContent: 'Searching\u2026' }));
        const c = await api('resolve', { query: x.query }); find.disabled = false; out.replaceChildren();
        if (!c.ok) { out.append(el('div', { className: 'msg bad', textContent: c.error })); return; }
        if (!c.candidates.length) out.append(el('div', { textContent: 'No embeddable results. Try the search link and paste a link above.' }));
        for (const k of c.candidates) {
          const add = el('button', { type: 'button', className: 'ghost', textContent: k.inLibrary ? 'In library' : 'Add for review', disabled: k.inLibrary });
          const go = (status) => async () => { add.disabled = true; yes.disabled = true; const a = await api('add', { video: { id: k.id, hint: x.hint, auto: true, status, gradeMin: 1, gradeMax: 6 } }); add.textContent = a.ok ? (a.held ? 'Added, held for review' : status === 'approved' ? 'Approved' : 'Added') : a.error; if (a.ok) await load(); };
          const yes = el('button', { type: 'button', className: 'gold', textContent: 'Add and approve', disabled: k.inLibrary });
          add.onclick = go('pending'); yes.onclick = go('approved');
          out.append(el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0' },
            el('img', { src: `https://i.ytimg.com/vi/${k.id}/default.jpg`, alt: '', width: 80, height: 45, referrerPolicy: 'no-referrer' }),
            el('span', {}, el('b', { textContent: k.title }), ` \u2014 ${k.channel} \u00B7 ${k.duration ? Math.floor(k.duration / 60) + ':' + String(k.duration % 60).padStart(2, '0') : '?'}${k.trusted ? ' \u00B7 reputable channel' : ''}${k.flagged ? ' \u00B7 needs a careful look' : ''}`), yes, add));
        }
      };
      box.append(row);
    }
  }
  const importDirect = (approve) => async () => {
    $('starterGo').disabled = $('starterApprove').disabled = true; say('starterMsg', 'Checking with YouTube\u2026');
    const r = await api('starterImport', { approve }); $('starterGo').disabled = $('starterApprove').disabled = false;
    const bad = r.ok ? r.results.filter((x) => !x.ok && x.error !== 'Already in the library.') : [];
    say('starterMsg', r.ok ? `Added ${r.added}${approve ? ` (${r.added - (r.held || 0)} approved, ${r.held || 0} held for review)` : ' for review'}.${bad.length ? ' Could not add: ' + bad.map((x) => `${x.id} (${x.error})`).join('; ') : ''}` : r.error, r.ok && !bad.length);
    if (r.ok) { await load(); loadStarter(); }
  };
  $('starterGo').onclick = importDirect(false); $('starterApprove').onclick = importDirect(true);

  $('add').onclick = async () => {
    const url = $('url').value.trim(); if (!url) return say('addMsg', 'Paste a YouTube link first.', false);
    $('add').disabled = true; say('addMsg', 'Checking with YouTube\u2026');
    const r = await api('add', { video: { url, ...base() } });
    $('add').disabled = false;
    if (!r.ok) return say('addMsg', r.error, false);
    say('addMsg', r.held ? `Added "${r.title}" but held for review: open it below and check its title and description.` : `Added "${r.title}".`, true);
    $('url').value = ''; await load();
  };
  $('bulkGo').onclick = async () => {
    const d = base(), lines = $('bulk').value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 100);
    if (!lines.length) return say('bulkMsg', 'Paste at least one line.', false);
    const items = lines.map((l) => { const [u, g, s, lg, k] = l.split('|').map((x) => x.trim()); return { ...d, ...grades(g, {}), url: u, ...(S.subjects.includes(s) ? { subject: s } : {}), ...(['en', 'fil', 'both'].includes(lg) ? { lang: lg } : {}), ...(k ? { keywords: k } : {}) }; });
    $('bulkGo').disabled = true; let added = 0; const problems = [];
    for (let i = 0; i < items.length; i += 25) {
      say('bulkMsg', `Checking ${Math.min(i + 25, items.length)} of ${items.length}\u2026`);
      const r = await api('import', { videos: items.slice(i, i + 25) });
      if (!r.ok) { problems.push(r.error); break; }
      added += r.added; r.results.filter((x) => !x.ok).forEach((x) => problems.push(`${x.id || 'line'}: ${x.error}`));
    }
    $('bulkGo').disabled = false;
    say('bulkMsg', `Added ${added}. ${problems.length ? 'Skipped: ' + problems.slice(0, 6).join(' \u00B7 ') : ''}`, !problems.length); await load();
  };
  $('refresh').onclick = async () => {
    $('refresh').disabled = true; say('refreshMsg', 'Asking YouTube\u2026');
    const r = await api('refresh'); $('refresh').disabled = false;
    say('refreshMsg', r.ok ? `Checked ${r.checked}. ${r.missing ? r.missing + ' no longer on YouTube. ' : ''}${r.held ? r.held + ' taken off the learner view.' : ''}` : r.error, r.ok); if (r.ok) await load();
  };
})();
