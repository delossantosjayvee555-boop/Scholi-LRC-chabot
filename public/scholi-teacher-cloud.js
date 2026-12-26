/* Cloud save and the school shared library. Talks only to /api/teacher/workspace (identity = school Microsoft sign-in).
 * Learner names, seating plans and device drafts are never sent. Nothing is replaced without a confirmation. */
(function () {
  'use strict';
  const K = window.ScholiToolkit;
  if (!K) return;
  const { $, val, esc, li, empty, x, uid, save } = K, d = () => K.data;
  const API = '/api/teacher/workspace', MS = '/api/teacher/microsoft', VKEY = 'scholi_teacher_cloud';
  const SENT = ['classes', 'tasks', 'plans', 'bow', 'notes', 'bank', 'reflections', 'resLists', 'bowMeta', 'bowHistory'];
  const KEEP_LOCAL = ['names', 'seating', 'drafts', 'exports'];
  const KIND = { plan: 'Lesson plan', resources: 'Resource list', bank: 'Question set' };
  const when = (t) => { try { return new Date(t).toLocaleString(); } catch (e) { return ''; } };
  const getV = () => { try { return Number(JSON.parse(localStorage.getItem(VKEY + ':' + st.workspace)).version) || 0; } catch (e) { return 0; } };
  const setV = (v) => { try { localStorage.setItem(VKEY + ":" + st.workspace, JSON.stringify({ version: v })); } catch (e) { /* storage full or blocked */ } };
  const say = (t, bad) => { $('cloudResult').innerHTML = bad ? '<span class="err">' + esc(t) + '</span>' : esc(t); };
  async function call(path, opts) {
    const key = st.workspace;
    const scoped = path.startsWith(API) && (path !== API || opts?.method === 'POST');
    if (scoped && !key) return {status:409,j:{ok:false,error:'Check your school sign-in first.'}};
    if (scoped) opts = {...opts,headers:{...opts?.headers,'x-scholi-workspace':key}};
    try { const r = await fetch(path, { signal: AbortSignal.timeout(30000), ...opts }); const j = await r.json().catch(() => ({}));
      if (scoped && key !== st.workspace) return {status:409,j:{ok:false,error:'Your school account changed. Reload before continuing.'}};
      return {status:r.status,j}; }
    catch (e) { return { status: 0, j: { ok: false, error: 'Could not reach the server.' } }; }
  }
  const post = (body) => call(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let st = { configured: false, connected: false };

  async function refresh() {
    const r = await call(API, { cache: 'no-store' }); st = r.j && r.j.ok ? r.j : { configured: false, connected: false, message: 'Cloud saving could not be checked right now.' };
    const el = $('cloudStatus');
    if (!st.configured) el.textContent = st.message || 'Cloud saving is not switched on for this site.';
    else if (!st.connected) el.textContent = 'Not signed in. Sign in with your school account to save to the cloud and use the shared library.';
    else el.textContent = 'Signed in as ' + (st.account.name || st.account.upn) + '. ' + (st.hasCloud ? 'Cloud copy: version ' + st.version + ', saved ' + when(st.updatedAt) + '.' : 'No cloud copy yet.');
    document.querySelectorAll('[data-act=cloudConnect]').forEach((b) => { b.hidden = !st.configured || st.connected; });
    for (const a of ['cloudPush', 'cloudPull', 'cloudDisconnect', 'shPublish', 'shRefresh', 'cloudDelete']) document.querySelectorAll('[data-act=' + a + ']').forEach((b) => { b.disabled = !(st.configured && st.connected); });
    if (st.connected) drawShared();
  }

  K.act('cloudConnect', () => {
    const u = MS + '?action=login&workflow=workspace&tab=cloud';
    const w = window.open(u + '&mode=popup', 'scholi_ms', 'width=520,height=700');
    if (!w) { location.href = u; return; }
    const on = (e) => { if (e.origin !== location.origin || !e.data || !e.data.scholiMs) return; removeEventListener('message', on); if (e.data.scholiMs === 'error') say('Sign-in did not finish. Try again.', true); refresh(); };
    addEventListener('message', on);
  });
  K.act('cloudDisconnect', async () => { await call(MS, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'disconnect' }) }); say('Signed out.'); refresh(); });

  async function push(base, force) {
    const out = {}; for (const k of SENT) if (d()[k] !== undefined) out[k] = d()[k];
    const r = await post({ action: 'push', data: out, baseVersion: force ? base : getV() });
    if (r.j.ok) { setV(r.j.version); say('Saved to the cloud (version ' + r.j.version + '). Learner names, seating and drafts stayed on this device.'); refresh(); return; }
    if (r.j.code === 'conflict') {
      if (confirm('The cloud copy is different from the version this device last saw (saved ' + when(r.j.updatedAt) + '), for example from another computer.\n\nPress OK to REPLACE the cloud copy with the work on this device.\nPress Cancel to keep the cloud copy (then use “Restore from the cloud” if you want it here).')) return push(r.j.version, true);
      say('Nothing was changed. The cloud copy was kept.'); return;
    }
    if (r.j.code === 'needs_login') { refresh(); }
    say(r.j.error || 'Could not save.', true);
  }
  K.act('cloudPush', () => push(0, false));
  K.act('cloudPull', async () => {
    const r = await call(API + '?action=pull'); if (!r.j.ok) { say(r.j.error || 'Could not restore.', true); return; }
    try { K.validData(r.j.data); } catch (e) { say('The cloud copy could not be read safely, so nothing was changed.', true); return; }
    if (!confirm('Replace the work on this device with the cloud copy saved ' + when(r.j.updatedAt) + '? Learner names, seating and drafts on this device are kept.')) return;
    setV(r.j.version); K.applyData(r.j.data, KEEP_LOCAL);
  });
  K.act('cloudDelete', async () => {
    if (!confirm('Delete your cloud copy AND everything you shared with the school? Work on this device is not touched. This cannot be undone.')) return;
    const r = await post({ action: 'delete_cloud', confirm: true }); if (r.j.ok) { setV(0); say(r.j.message); refresh(); } else say(r.j.error || 'Could not delete.', true);
  });

  /* ---------- shared library ---------- */
  async function drawShared() {
    const r = await call(API + '?action=shared' + ($('shKind').value ? '&kind=' + $('shKind').value : '') + ($('shQ').value ? '&q=' + encodeURIComponent($('shQ').value) : ''));
    if (!r.j.ok) { $('shList').innerHTML = empty(r.j.error || 'The library is not available right now.'); return; }
    $('shList').innerHTML = r.j.items.map((i) => li('<span><strong>' + esc(i.title) + '</strong> <small>' + esc(KIND[i.kind] || i.kind) + ' · ' + esc(i.by) + ' · ' + esc(when(i.updatedAt)) + '</small>' + (i.summary ? '<br>' + esc(i.summary) : '') + '</span><button type="button" class="mini" data-shget="' + esc(i.id) + '">Copy to mine</button>' + (i.mine || st.admin ? '<button type="button" class="mini" data-shdel="' + esc(i.id) + '">Remove</button>' : ''))).join('') || empty('Nothing has been shared yet.');
  }
  K.act('shRefresh', drawShared);
  $('shKind').addEventListener('change', () => { if (st.connected) drawShared(); });
  $('shQ').addEventListener('input', () => { clearTimeout(drawShared.t); drawShared.t = setTimeout(() => st.connected && drawShared(), 400); });

  function picks() {
    const w = $('shWhat').value, list = w === 'plan' ? d().plans.map((p) => [p.id, (p.title || 'Untitled plan')]) : w === 'resources' ? d().resLists.map((l) => [l.id, l.name + ' (' + l.items.length + ')']) : [['all', 'All ' + d().bank.length + ' saved questions']];
    $('shPick').innerHTML = list.map(([id, t]) => '<option value="' + esc(id) + '">' + esc(t) + '</option>').join('') || '<option value="">Nothing to share yet</option>';
  }
  $('shWhat').addEventListener('change', picks);
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  function bodyFor(kind, pick) {
    if (kind === 'plan') { const p = d().plans.find((z) => z.id === pick); return p && { title: str(p.title, 200), competency: str(p.competency, 2000), intentions: str(p.intentions, 6000), experience: str(p.experience, 6000), assessment: str(p.assessment, 6000), forward: str(p.forward, 6000), ai: [], versions: [] }; }
    if (kind === 'resources') { const l = d().resLists.find((z) => z.id === pick); return l && { name: l.name, items: l.items.map((i) => ({ ...i, note: '', grade: i.grade || '' })) }; }
    return d().bank.length ? { questions: d().bank.slice(0, 200).map((q) => ({ stem: q.stem, options: q.options, answer: q.answer, comp: q.comp || '', level: q.level || '' })) } : null;
  }
  K.act('shPublish', async () => {
    const kind = $('shWhat').value, body = bodyFor(kind, $('shPick').value), title = val('shTitle');
    if (!body) { say('Choose something to share.', true); return; }
    if (!title) { say('Give it a title.', true); return; }
    if (!confirm('Share “' + title + '” with everyone at your school? Make sure it has no learner names or private notes.')) return;
    const r = await post({ action: 'publish', kind, title, summary: val('shSummary'), body });
    if (r.j.ok) { say('Shared. Colleagues can now copy it.'); $('shTitle').value = ''; $('shSummary').value = ''; drawShared(); } else say(r.j.error || 'Could not share.', true);
  });

  /** Copying always makes a new item owned by this teacher; nothing is linked back to the sharer's data. */
  function importItem(it) {
    const b = it.body, by = ' (shared by ' + it.by + ')';
    if (it.kind === 'plan') {
      const f = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
      d().plans.push({ id: uid(), title: f(b.title, 160) + by, classId: '', date: '', competency: f(b.competency, 2000), reflection: '', intentions: f(b.intentions, 6000), experience: f(b.experience, 6000), assessment: f(b.assessment, 6000), forward: f(b.forward, 6000), ai: [], versions: [], updated: Date.now() });
      return 'Copied to your lesson plans. Open it under ILAW Planner, make it yours, and add your own AI-use declaration.';
    }
    if (it.kind === 'resources') {
      const list = { id: uid(), name: String(b.name).slice(0, 50) + by, items: b.items.slice(0, 200).map((i) => ({ ...i, id: uid(), note: '' })) };
      K.validData({ classes: [], tasks: [], plans: [], notes: [], resLists: [list] }); d().resLists.push(list);
      return 'Copied to your resource lists (Resource Finder tab).';
    }
    const have = new Set(d().bank.map((q) => (q.stem + '|' + q.options.join('|')).toLowerCase())); let n = 0;
    const add = b.questions.slice(0, 200).filter((q) => typeof q.stem === 'string' && q.options.every((o) => typeof o === 'string')).map((q) => ({ id: uid(), stem: q.stem.slice(0, 500), options: q.options.slice(0, 6).map((o) => o.slice(0, 200)), answer: q.answer, comp: String(q.comp || '').slice(0, 120), level: String(q.level || '').slice(0, 20), added: K.today() }));
    K.validData({ classes: [], tasks: [], plans: [], notes: [], bank: add });
    for (const q of add) { const k = (q.stem + '|' + q.options.join('|')).toLowerCase(); if (!have.has(k) && d().bank.length < 500) { d().bank.push(q); have.add(k); n++; } }
    return n + ' new question(s) added to your question bank.';
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.shget) {
      const r = await call(API + '?action=shared_get&id=' + encodeURIComponent(b.dataset.shget));
      if (!r.j.ok) { say(r.j.error || 'Could not open that item.', true); return; }
      try { const msg = importItem(r.j.item); save(); K.drawAll(); picks(); say(msg); } catch (err) { say('That item could not be read safely, so nothing was copied.', true); }
    } else if (b.dataset.shdel) {
      if (!confirm('Remove this from the shared library?')) return;
      const r = await post({ action: 'unpublish', id: b.dataset.shdel }); if (r.j.ok) { say('Removed.'); drawShared(); } else say(r.j.error || 'Could not remove.', true);
    }
  });

  K.hooks.push(picks);
  picks(); refresh();
})();
