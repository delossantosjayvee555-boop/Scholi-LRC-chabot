/* Export to Microsoft Teams (panel). Talks only to /api/teacher/microsoft; tokens never reach this page.
 * Nothing is published or posted: files go to a channel's Files folder, or into a DRAFT assignment. */
(function () {
  'use strict';
  const K = window.ScholiToolkit;
  if (!K) return;
  const esc = K.esc, API = '/api/teacher/microsoft';
  const safeUrl = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
  const LIMIT = 3000000;
  const WHY = { state: 'The sign-in took too long or was interrupted. Try again.', consent: 'Your school has not approved this app yet. Ask your IT administrator to grant consent, then try again.', denied: 'Sign-in was cancelled.', token: 'Microsoft would not complete the sign-in. Try again.', tenant: 'That account is not from this school\'s Microsoft tenant.', domain: 'That account is not an allowed school account.' };

  /* Back from Microsoft: tell the opener (popup) or show the result (full-page return). */
  const q = new URLSearchParams(location.search);
  if (q.get('ms')) {
    const ok = q.get('ms') === 'connected', why = q.get('why') || '';
    if (window.opener && q.get('mode') === 'popup') { try { window.opener.postMessage({ scholiMs: ok ? 'connected' : 'error', why }, location.origin); } catch (e) { /* opener gone */ } window.close(); }
    else { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => alert(ok ? 'Connected to Microsoft. Press “Export to Teams” again.' : (WHY[why] || 'Could not connect to Microsoft.')), 300); }
  }

  const status = async () => { try { return await (await fetch(API, { cache: 'no-store' })).json(); } catch (e) { return { ok: false }; } };
  async function post(body) {
    try {
      const r = await fetch(API, { signal: AbortSignal.timeout(60000), method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, j: await r.json().catch(() => ({})) };
    } catch (e) { return { status: 0, j: { ok: false, error: 'Could not reach the server.' } }; }
  }
  const bytesOf = async (c) => (typeof c === 'string' ? new TextEncoder().encode(c) : c instanceof Uint8Array ? c : c instanceof Blob ? new Uint8Array(await c.arrayBuffer()) : new Uint8Array(c));
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  const opt = (list, empty) => '<option value="">' + empty + '</option>' + list.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + (x.type && x.type !== 'standard' ? ' (' + esc(x.type) + ')' : '') + '</option>').join('');

  K.openTeams = async function (out, o) {
    let box = out.querySelector('.teams');
    if (!box) { box = document.createElement('div'); box.className = 'suggest teams'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Export to Microsoft Teams'); out.insertBefore(box, out.querySelector('.doc')); }
    box.innerHTML = '<strong>Export to Microsoft Teams</strong><p class="small" data-s>Checking…</p>';
    let st = await status(), mode = 'files', wfNote = '';
    const q$ = (sel) => box.querySelector(sel);

    async function draw() {
      const manual = '<div class="small">Manual route: choose <strong>Word</strong> or <strong>PowerPoint</strong> above, save the file, then in Teams open the class channel, <strong>Files</strong>, <strong>Upload</strong>.</div>';
      if (!st.ok) { box.innerHTML = '<strong>Export to Microsoft Teams</strong><p>Could not check Teams export right now.</p>' + manual; return; }
      if (!st.configured) { box.innerHTML = '<strong>Export to Microsoft Teams</strong><p>' + esc(st.message || 'Not set up.') + '</p>' + manual; return; }
      const need = mode === 'files' ? !(st.workflows && st.workflows.files) : !(st.workflows && st.workflows.assignment);
      if (!st.connected || need) {
        box.innerHTML = '<strong>Export to Microsoft Teams</strong><p>' + (st.connected ? 'Your account is connected, but not yet approved for ' + (mode === 'files' ? 'channel files' : 'draft assignments') + '.' : 'Connect your school Microsoft account. Scholi never sees your password, and nothing is posted or published.') + '</p><div class="bar"><button type="button" class="go" data-c="files">Connect for channel files</button><button type="button" class="mini" data-c="assignment">Connect for draft assignments</button><button type="button" class="mini" data-x>Close</button></div>' + manual;
        box.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => connect(b.dataset.c); });
        q$('[data-x]').onclick = () => box.remove(); return;
      }
      const sel = o.formats.map((f) => '<label class="check"><input type="checkbox" data-f="' + f.id + '"' + (f.id === 'docx' || f.id === 'pptx' ? ' checked' : '') + '>' + esc(f.label) + '</label>').join('');
      box.innerHTML = '<strong>Export to Microsoft Teams</strong> <span class="small">signed in as ' + esc((st.account || {}).name || (st.account || {}).upn || 'your account') + '</span>' +
        '<fieldset class="days"><legend>Send to</legend><label class="check"><input type="radio" name="tmMode" value="files"' + (mode === 'files' ? ' checked' : '') + '>A channel\'s Files folder</label><label class="check"><input type="radio" name="tmMode" value="assignment"' + (mode === 'assignment' ? ' checked' : '') + '>A draft assignment (you publish it yourself)</label></fieldset>' +
        '<div data-dest>' + (mode === 'files' ? '<div class="row"><div class="f"><label>Team<select data-team><option value="">Loading…</option></select></label></div><div class="f"><label>Channel<select data-channel><option value="">Choose a team first</option></select></label></div><div class="f"><label>If the file already exists<select data-conflict><option value="fail">Do not overwrite</option><option value="rename">Keep both</option><option value="replace">Replace it</option></select></label></div></div>' : '<div class="row"><div class="f"><label>Class<select data-class><option value="">Loading…</option></select></label></div><div class="f"><label>Assignment title<input data-title maxlength="120" value="' + esc(o.title || '') + '"></label></div></div><div class="f"><label>Instructions for learners (optional)<textarea data-instr rows="2" maxlength="2000"></textarea></label></div>') + '</div>' +
        '<fieldset class="days"><legend>Files</legend>' + sel + '</fieldset>' +
        (o.answers ? '<p class="err" role="alert">This document contains answers. ' + (mode === 'assignment' ? 'It cannot be attached to an assignment.' : 'Send it only to a channel that learners cannot open.') + '</p>' + (mode === 'files' ? '<label class="check"><input type="checkbox" data-ans>This channel is visible to teachers only</label>' : '') : '') +
        (o.retracted ? '<p class="err" role="alert">This list includes a retracted or withdrawn source. Remove it before exporting.</p>' : '') +
        '<p class="small" data-sum></p><div class="bar"><button type="button" class="go" data-go>Upload</button><button type="button" class="mini" data-d>Disconnect</button><button type="button" class="mini" data-x>Close</button></div><div data-res role="status" aria-live="polite"></div><div class="small" data-rec></div>';
      box.querySelectorAll('[name=tmMode]').forEach((r) => { r.onchange = () => { mode = r.value; draw(); }; });
      q$('[data-x]').onclick = () => box.remove();
      q$('[data-d]').onclick = async () => { await post({ action: 'disconnect' }); st = await status(); draw(); };
      q$('[data-go]').onclick = () => run();
      const rec = K.data.exports.slice(-3).reverse(); q$('[data-rec]').innerHTML = rec.length ? 'Recent: ' + rec.map((r) => esc(r.at.slice(0, 10)) + ' ' + esc(r.dest) + (safeUrl(r.link) ? ' · <a href="' + esc(safeUrl(r.link)) + '" target="_blank" rel="noopener noreferrer">open</a>' : '')).join(' | ') : '';
      if (mode === 'files') {
        const r = await post({ action: 'teams' }); const t = q$('[data-team]'); if (!t) return;
        if (!r.j.ok) { fillErr(r); return; }
        t.innerHTML = opt(r.j.teams, r.j.teams.length ? 'Choose a team' : 'You are not in any team');
        t.onchange = async () => { const c = q$('[data-channel]'); if (!t.value) { c.innerHTML = '<option value="">Choose a team first</option>'; return; } c.innerHTML = '<option value="">Loading…</option>'; const k = await post({ action: 'channels', teamId: t.value }); c.innerHTML = k.j.ok ? opt(k.j.channels, 'Choose a channel') : '<option value="">Could not load</option>'; sum(); };
        q$('[data-channel]').onchange = sum;
      } else {
        const r = await post({ action: 'classes' }); const c = q$('[data-class]'); if (!c) return;
        if (!r.j.ok) { fillErr(r); return; }
        c.innerHTML = opt(r.j.classes, r.j.classes.length ? 'Choose a class' : 'No classes found for you'); c.onchange = sum;
      }
      if (!box._w) { box._w = 1; box.addEventListener('change', sum); }
      sum();
    }
    function fillErr(r) { const m = q$('[data-res]'); if (m) m.innerHTML = '<p class="err">' + esc(r.j.error || 'Could not load.') + '</p>' + (r.j.code === 'needs_login' ? '<button type="button" class="mini" data-re>Connect again</button>' : ''); const b = q$('[data-re]'); if (b) b.onclick = () => connect(mode); }
    const picked = () => o.formats.filter((f) => { const c = q$('[data-f="' + f.id + '"]'); return c && c.checked; });
    function sum() {
      const s = q$('[data-sum]'); if (!s) return;
      const where = mode === 'files' ? (txt(q$('[data-team]')) && txt(q$('[data-channel]')) ? txt(q$('[data-team]')) + ' › ' + txt(q$('[data-channel]')) + ' › Files' : 'choose a team and channel') : (txt(q$('[data-class]')) ? 'a DRAFT assignment in ' + txt(q$('[data-class]')) : 'choose a class');
      s.textContent = 'Will send ' + picked().length + ' file(s) to ' + where + '. Nothing is posted, published or shared with learners.';
    }
    const txt = (el) => (el && el.value ? el.options[el.selectedIndex].text : '');
    function connect(wf) {
      mode = wf;
      const u = API + '?action=login&workflow=' + wf + '&tab=' + (document.querySelector('[data-tab][aria-selected=true]') || { dataset: { tab: 'today' } }).dataset.tab;
      const w = window.open(u + '&mode=popup', 'scholi_ms', 'width=520,height=700');
      if (!w) { location.href = u; return; }
      const on = async (e) => { if (e.origin !== location.origin || !e.data || !e.data.scholiMs) return; removeEventListener('message', on); st = await status(); if (e.data.scholiMs === 'error') alert(WHY[e.data.why] || 'Could not connect to Microsoft.'); draw(); };
      addEventListener('message', on);
    }
    async function run() {
      const res = q$('[data-res]'), files = picked();
      if (o.retracted) { res.innerHTML = '<p class="err">Remove the retracted source first.</p>'; return; }
      if (!files.length) { res.innerHTML = '<p class="err">Tick at least one file.</p>'; return; }
      const body = { action: 'upload', confirm: true, kind: mode === 'files' ? 'channel' : 'assignment', containsAnswers: !!o.answers, confirmAnswers: !!(q$('[data-ans]') && q$('[data-ans]').checked), files: [] };
      if (mode === 'files') { body.teamId = (q$('[data-team]') || {}).value; body.channelId = (q$('[data-channel]') || {}).value; body.conflict = (q$('[data-conflict]') || {}).value; if (!body.teamId || !body.channelId) { res.innerHTML = '<p class="err">Choose a team and a channel.</p>'; return; } }
      else { body.classId = (q$('[data-class]') || {}).value; body.title = ((q$('[data-title]') || {}).value || '').trim(); body.instructions = (q$('[data-instr]') || {}).value || ''; if (!body.classId || !body.title) { res.innerHTML = '<p class="err">Choose a class and give the assignment a title.</p>'; return; } if (box.dataset.aid) body.assignmentId = box.dataset.aid; }
      if (o.answers && mode === 'files' && !body.confirmAnswers) { res.innerHTML = '<p class="err">Confirm that the channel is visible to teachers only.</p>'; return; }
      let total = 0;
      for (const f of files) { const b = await bytesOf(await f.make()); total += b.length; body.files.push({ fileName: f.name, contentBase64: b64(b) }); }
      if (total > LIMIT) { res.innerHTML = '<p class="err">These files are over 3 MB together. Untick some, or download them and upload in Teams.</p>'; return; }
      if (!confirm('Send ' + files.length + ' file(s) to ' + q$('[data-sum]').textContent.replace(/^Will send \d+ file\(s\) to /, '').replace(/\. Nothing.*$/, '') + '?\nNothing will be posted or published.')) return;
      const go = q$('[data-go]'); go.disabled = true; res.innerHTML = '<p>Uploading…</p>';
      const r = await post(body); go.disabled = false;
      if (r.j.assignmentId) box.dataset.aid = r.j.assignmentId;
      if (r.j.code === 'needs_login') { st = await status(); fillErr(r); return; }
      if (!r.j.results) { res.innerHTML = '<p class="err">' + esc(r.j.error || 'Upload failed.') + '</p>' + (r.j.assignmentId ? '<p class="small">A draft assignment was already created. Pressing Upload again continues with that draft instead of making another.</p>' : ''); return; }
      res.innerHTML = '<p><strong>' + (r.j.ok ? 'Done.' : 'Some files did not upload.') + '</strong> ' + esc(r.j.message || '') + '</p><ul class="list">' + r.j.results.map((x) => '<li><span>' + esc(x.name) + (x.ok ? ' · uploaded' + (safeUrl(x.webUrl) ? ' · <a href="' + esc(safeUrl(x.webUrl)) + '" target="_blank" rel="noopener noreferrer">open in Teams</a>' : '') : ' · <span class="err">' + esc(x.error || 'failed') + '</span>') + '</span></li>').join('') + '</ul>';
      const okFiles = r.j.results.filter((x) => x.ok);
      if (okFiles.length) { K.data.exports.push({ id: K.uid(), at: new Date().toISOString(), dest: mode === 'files' ? 'Channel files: ' + txt(q$('[data-team]')) + ' › ' + txt(q$('[data-channel]')) : 'Draft assignment: ' + body.title, files: okFiles.map((x) => x.name), link: (okFiles[0] || {}).webUrl || r.j.folderUrl || '' }); K.data.exports = K.data.exports.slice(-50); K.save(); }
    }
    draw();
  };
})();
