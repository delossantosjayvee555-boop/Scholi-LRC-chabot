/* Homepage extras: live Philippine time, catalog search box, database backup and restore. */
(function () {
  'use strict';
  const id = (x) => document.getElementById(x);

  /* Stories shelf (additive): load its stylesheet and script on the homepage only. */
  if (id('stage') && !id('storyShelfCss')) {
    const css = document.createElement('link'); css.id = 'storyShelfCss'; css.rel = 'stylesheet'; css.href = '/scholi-stories.css';
    document.head.appendChild(css);
    const js = document.createElement('script'); js.src = '/scholi-stories.js'; document.body.appendChild(js);
  }

  const time = id('clockTime'), day = id('clockDate');
  if (time && day) {
    const t = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
    const d = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    const tick = () => { const now = new Date(); time.textContent = t.format(now); time.dateTime = now.toISOString(); day.textContent = d.format(now); };
    tick(); setInterval(tick, 1000);
  }

  const form = id('homeSearch');
  if (form) form.addEventListener('submit', (e) => { e.preventDefault(); openFinder(id('homeQ').value.trim(), ''); });

  const exp = id('bkExport'), file = id('bkFile'), msg = id('bkMsg');
  if (!exp) return;
  const say = (text, bad) => { msg.textContent = text; msg.className = 'msg' + (bad ? ' bad' : ''); };
  async function call(body) {
    const r = await fetch('/api/backup', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-pin': PIN }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || 'Request failed (' + r.status + ').');
    return j;
  }
  exp.onclick = async () => {
    exp.disabled = true; say('Preparing backup…');
    try {
      const all = new Map(); let cursor = '0';
      do { const j = await call({ action: 'export', cursor }); j.items.forEach((x) => all.set(x.k, x.v)); cursor = j.cursor; say('Preparing backup… ' + all.size + ' records'); } while (cursor !== '0');
      const blob = new Blob([JSON.stringify({ app: 'scholi', version: 1, created: new Date().toISOString(), items: [...all].map(([k, v]) => ({ k, v })) })], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'scholi-backup-' + new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) + '.json'; a.click(); URL.revokeObjectURL(a.href);
      say('Backup downloaded: ' + all.size + ' records. Keep the file private.');
    } catch (e) { say(e.message, true); }
    exp.disabled = false;
  };
  id('bkImport').onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'scholi' || !Array.isArray(data.items)) throw new Error('This is not a ScholiNexus backup file.');
      if (!confirm('Restore ' + data.items.length + ' records from ' + String(data.created).slice(0, 10) + '? Records with the same name will be overwritten.')) return;
      let batch = [], size = 0, done = 0;
      const flush = async () => { if (!batch.length) return; done += (await call({ action: 'import', items: batch })).restored; batch = []; size = 0; say('Restoring… ' + done); };
      for (const x of data.items) { const n = new Blob([JSON.stringify(x)]).size; if (batch.length >= 100 || size + n > 1500000) await flush(); batch.push(x); size += n; }
      await flush(); say('Restored ' + done + ' records. Refresh the page to see them.');
    } catch (e) { say(e.message, true); }
  };
})();
