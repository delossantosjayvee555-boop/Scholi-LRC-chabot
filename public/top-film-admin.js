/* Librarian dashboard card: attach photos, names and covers per term, preview instantly, then publish. */
(function () {
  'use strict';
  const root = document.getElementById('termFilm'); if (!root) return;
  const el = (t, p, x) => { const e = document.createElement(t); Object.assign(e, p); if (x) e.append(...x); return e; };
  let film = { effect: 'flip', readers: [], books: [] }, term = 1, loaded = false;
  const msg = el('p', { className: 'msg' }), rows = el('div'), stage = el('div');
  const pick = (opts) => el('select', {}, opts.map(([v, t]) => new Option(t, v)));
  const terms = pick([[1, 'Term 1'], [2, 'Term 2'], [3, 'Term 3']]), effect = pick(Object.entries(window.ScholiFilm.EFFECTS));
  async function call(action, extra) {
    const r = await fetch('/api/top/admin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-pin': document.getElementById('pin').value.trim() }, body: JSON.stringify({ action, term, ...extra }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || 'Request failed'); return j;
  }
  /* Resized in the browser, so uploads stay small and camera metadata is dropped. */
  async function shrink(file, max) {
    const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height));
    const c = el('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) });
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .76);
  }
  const keep = () => { if (loaded && !window.ScholiFilm.photos.save(term, film.readers)) msg.textContent = 'This browser could not save the photos.'; };
  function preview() { keep(); stage.replaceChildren(); const d = { ...film, term, readers: film.readers.filter((r) => r.name && r.grade), books: film.books.filter((b) => b.title).sort((a, b) => b.count - a.count) }; window.ScholiFilm.play(stage, d, 'readers'); window.ScholiFilm.play(stage, d, 'books'); }
  function draw() {
    rows.replaceChildren();
    for (const [kind, heading, fields, max, size] of [['readers', 'Top borrower per grade', ['grade', 'name', 'count'], 14, 220], ['books', 'Top 10 books', ['title', 'count'], 10, 320]]) {
      rows.append(el('h3', { textContent: heading }));
      film[kind].forEach((x, i) => {
        const file = el('input', { type: 'file', accept: 'image/*', ariaLabel: kind === 'books' ? 'Book cover' : 'Student photo' });
        const thumb = el('img', { src: x.image || '', alt: '', width: 40, hidden: !x.image });
        const attach = async (f) => { if (!f) return; try { x.image = await shrink(f, size); thumb.src = x.image; thumb.hidden = false; msg.textContent = ''; preview(); } catch { msg.textContent = 'That image could not be read. Use a JPEG or PNG.'; } };
        file.onchange = () => attach(file.files[0]);
        const drop = el('label', { style: 'display:flex;align-items:center;gap:6px;padding:6px 10px;border:2px dashed #b9c5e0;border-radius:10px;cursor:pointer' }, [thumb, kind === 'books' ? 'Drag cover here' : 'Drag photo here', file]);
        const inputs = fields.map((f) => el('input', { value: x[f] || '', placeholder: f === 'count' ? 'loans' : f, type: f === 'count' ? 'number' : 'text', style: 'flex:1;min-width:80px', onchange: (e) => { x[f] = f === 'count' ? Number(e.target.value) : e.target.value; preview(); } }));
        const row = el('div', { className: 'row' }, [drop, ...inputs, el('button', { type: 'button', className: 'del', textContent: 'Remove', onclick: () => { film[kind].splice(i, 1); draw(); preview(); } })]);
        /* A picture dropped anywhere on the row attaches to that student or book. */
        row.ondragover = (e) => { e.preventDefault(); drop.style.borderColor = '#d4af37'; };
        row.ondragleave = () => { drop.style.borderColor = '#b9c5e0'; };
        row.ondrop = (e) => { e.preventDefault(); row.ondragleave(); attach(e.dataTransfer.files[0]); };
        rows.append(row);
      });
      rows.append(el('button', { type: 'button', className: 'ghost', textContent: '+ Add', onclick: () => { if (film[kind].length < max) film[kind].push({ count: 0 }); draw(); } }));
    }
  }
  /* A picture dropped beside a row must not replace the dashboard with the image. */
  for (const type of ['dragover', 'drop']) root.addEventListener(type, (e) => e.preventDefault());
  async function load() {
    term = Number(terms.value); loaded = false;
    try { film = (await call('getFilm')).film; film.readers = window.ScholiFilm.photos.merge(term, film.readers); loaded = true; effect.value = film.effect; msg.textContent = ''; } catch (e) { film = { effect: effect.value, readers: [], books: [] }; msg.textContent = e.message; }
    draw(); preview();
  }
  const publish = el('button', { type: 'button', className: 'gold', textContent: 'Publish this term to the homepage' });
  publish.onclick = async () => {
    if (!loaded) return load();
    keep();
    publish.disabled = true;
    try { const j = await call('saveFilm', { film: { ...film, readers: film.readers.map(({ image, ...r }) => r) }, show: true }); film = j.film; film.readers = window.ScholiFilm.photos.merge(term, film.readers); draw(); msg.textContent = j.persistent ? 'Published.' : 'Saved in memory only. Connect Redis to keep it.'; }
    catch (e) { msg.textContent = e.message; }
    publish.disabled = false;
  };
  terms.onchange = load; effect.onchange = () => { film.effect = effect.value; preview(); };
  root.append(el('h2', { textContent: 'Term showcase' }), el('div', { className: 'two' }, [el('label', {}, ['Term', terms]), el('label', {}, ['3D animation', effect])]), rows, stage,
    el('p', { className: 'hint', textContent: 'Student photos stay in this browser on this computer. They are not uploaded. Names, counts and book covers are published.' }), publish, msg);
  /* Load once the dashboard is unlocked. */
  const app = document.getElementById('app');
  new MutationObserver((_, o) => { if (!app.hidden) { o.disconnect(); load(); } }).observe(app, { attributes: true, attributeFilter: ['hidden'] });
})();
