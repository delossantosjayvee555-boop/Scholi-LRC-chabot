import { parseBorrowTable, cleanBoard, newBookId, titleKey, MAX_BOOKS } from '/top-core.mjs';
import { linesFrom, titleCandidates, mergeCandidates, pickCatalogMatch, searchQueryFor, similarity } from '/top-title.mjs';

const $ = (i) => document.getElementById(i);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let PIN = '', board = cleanBoard({}), parsed = null;
const covers = new Map(); // book id -> { dataUrl } for covers chosen in this session, or { remove: true }

async function call(action, extra) {
  const r = await fetch('/api/top/admin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-pin': PIN }, body: JSON.stringify({ action, ...extra }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) { const e = new Error(j.error || 'Request failed'); e.status = r.status; throw e; } return j;
}
const say = (id, text, kind) => { const e = $(id); e.textContent = text || ''; e.className = 'msg' + (kind ? ' ' + kind : ''); };

/* ---------- login ---------- */
async function enter() {
  PIN = $('pin').value.trim(); if (!PIN) return;
  try {
    const j = await call('get'); board = cleanBoard(j.board);
    $('login').hidden = true; $('app').hidden = false; $('persistWarn').hidden = !!j.persistent; fillAll();
  } catch (e) { PIN = ''; say('loginMsg', e.status === 401 || e.status === 429 || e.status === 503 ? e.message : 'Cannot reach the server. Check the internet connection.', 'bad'); }
}
$('go').onclick = enter; $('pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); });

/* ---------- settings and borrowers ---------- */
function fillAll() {
  const s = board.settings; $('names').value = s.names; $('perGrade').value = s.perGrade; $('period').value = s.period; $('showBorrowers').checked = s.showBorrowers; $('showBooks').checked = s.showBooks;
  drawRows(); drawSlots();
}
function drawRows() {
  const tb = $('rows'); tb.textContent = '';
  board.borrowers.forEach((b, i) => {
    const tr = el('tr');
    [['name', 'text'], ['grade', 'text'], ['section', 'text'], ['count', 'number']].forEach(([k, type]) => {
      const td = el('td'), inp = el('input'); inp.type = type; inp.value = b[k]; inp.setAttribute('aria-label', k + ' of row ' + (i + 1)); if (type === 'number') inp.min = 0;
      inp.addEventListener('change', () => { board.borrowers[i][k] = type === 'number' ? Number(inp.value) || 0 : inp.value; }); td.appendChild(inp); tr.appendChild(td);
    });
    const td = el('td'), d = el('button', 'del', '✕'); d.type = 'button'; d.setAttribute('aria-label', 'Remove ' + b.name); d.onclick = () => { board.borrowers.splice(i, 1); drawRows(); }; td.appendChild(d); tr.appendChild(td); tb.appendChild(tr);
  });
  $('bCount').textContent = board.borrowers.length;
}
$('addRow').onclick = () => { board.borrowers.unshift({ name: '', grade: '', section: '', count: 1 }); drawRows(); $('rows').querySelector('input').focus(); };
$('clearAll').onclick = () => { if (confirm('Remove every student from the list? (You still have to press Save.)')) { board.borrowers = []; drawRows(); } };
$('csvFile').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) { $('paste').value = await f.text(); $('readBtn').click(); } });
$('readBtn').onclick = () => {
  parsed = parseBorrowTable($('paste').value);
  if (!parsed.rows) { say('readMsg', 'Paste a table first.', 'bad'); $('readActions').hidden = true; return; }
  const grades = new Set(parsed.borrowers.map((b) => b.grade)).size;
  if (!parsed.borrowers.length && !parsed.books.length) { say('readMsg', 'No usable rows. The first row should name the columns, for example: name, grade, section, count.', 'bad'); $('readActions').hidden = true; return; }
  say('readMsg', `Read ${parsed.rows} rows: ${parsed.borrowers.length} students in ${grades} grade level(s)` + (parsed.books.length ? `, ${parsed.books.length} different titles` : '') + (parsed.skipped ? `. ${parsed.skipped} rows were skipped (missing a name or grade).` : '.'), 'ok');
  $('readActions').hidden = false; $('suggestBtn').hidden = !parsed.books.length; $('replaceBtn').hidden = $('addBtn').hidden = !parsed.borrowers.length;
};
$('replaceBtn').onclick = () => { board.borrowers = parsed.borrowers.map((b) => ({ ...b })); drawRows(); say('readMsg', 'List replaced. Press Save and publish when you are ready.', 'ok'); };
$('addBtn').onclick = () => {
  const key = (b) => `${b.name.toLowerCase()}|${b.grade}|${b.section.toLowerCase()}`, map = new Map(board.borrowers.map((b) => [key(b), b]));
  parsed.borrowers.forEach((b) => { const cur = map.get(key(b)); if (cur) cur.count += b.count; else { const n = { ...b }; board.borrowers.push(n); map.set(key(b), n); } });
  drawRows(); say('readMsg', 'Added to the list. Press Save and publish when you are ready.', 'ok');
};
$('suggestBtn').onclick = () => {
  const top = parsed.books.slice(0, MAX_BOOKS), keep = board.books.filter((b) => b.title);
  top.forEach((t) => { const hit = keep.find((b) => similarity(b.title, t.title) >= 0.85); if (hit) hit.borrowed = t.count; else if (keep.length < MAX_BOOKS) keep.push({ id: newBookId(), title: t.title, author: '', callNumber: '', blurb: '', borrowed: t.count, cover: 0 }); });
  board.books = keep; drawSlots(); say('readMsg', 'Top titles added in section 3. Add a cover photo to each one.', 'ok');
};

/* ---------- covers: resize, read the title, match the catalog ---------- */
async function toBitmap(file) { return createImageBitmap(file, { imageOrientation: 'from-image' }); }
function canvasOf(bmp, maxW, maxH) { const k = Math.min(1, maxW / bmp.width, maxH / bmp.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c; }
/** Grey and stretch the contrast so lettering stands out from a busy cover. */
function enhance(c) {
  const g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = d[i + 1] = d[i + 2] = y; hist[y]++; }
  const n = d.length / 4; let lo = 0, hi = 255, acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } } acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.01) { hi = v; break; } }
  const k = hi > lo + 10 ? 255 / (hi - lo) : 1; for (let i = 0; i < d.length; i += 4) { const y = Math.max(0, Math.min(255, (d[i] - lo) * k)); d[i] = d[i + 1] = d[i + 2] = y; }
  g.putImageData(im, 0, 0); return c;
}
function shrinkToData(bmp) {
  const c = canvasOf(bmp, 560, 840); const type = c.toDataURL('image/webp', 0.8).startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  for (let q = 0.84; q >= 0.4; q -= 0.12) { const d = c.toDataURL(type, q); if (d.length * 0.75 < 270 * 1024) return d; }
  return c.toDataURL('image/jpeg', 0.4);
}

let ocrReady = null;
function loadOcr(onProgress) {
  if (ocrReady) return ocrReady;
  ocrReady = new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = '/vendor/tesseract/tesseract.min.js';
    s.onload = async () => {
      try {
        const w = await window.Tesseract.createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract', langPath: '/vendor/tesseract', workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: (m) => onProgress && onProgress(m) });
        resolve(w);
      } catch (e) { reject(e); }
    };
    s.onerror = () => reject(new Error('The reader could not be loaded.')); document.head.appendChild(s);
  });
  ocrReady.catch(() => { ocrReady = null; });
  return ocrReady;
}

async function catalogLookup(q) {
  try {
    const r = await fetch('/api/catalog/search?' + new URLSearchParams({ q, size: '8', page: '1', aud: 'learner' })); if (!r.ok) return [];
    const j = await r.json();
    return (j.items || j.books || []).map((i) => ({ title: String(i.title || i.t || ''), author: String(i.author || i.a || ''), callNumber: String(i.callNumber || i.call || i.cn || '') })).filter((i) => i.title);
  } catch { return []; }
}

async function readCover(slot, file, ui) {
  const bmp = await toBitmap(file);
  slot.dataUrl = shrinkToData(bmp); covers.set(slot.book.id, { dataUrl: slot.dataUrl }); ui.preview(slot.dataUrl);
  ui.status('Loading the cover reader (first time only)…', 0.05);
  const progress = { done: 0 };
  let worker;
  try { worker = await loadOcr((m) => { if (m.status === 'recognizing text') ui.status('Reading the cover…', 0.1 + 0.8 * ((progress.done + m.progress) / 3)); }); }
  catch (e) { ui.status('The cover reader is not available. Type the title below.', 0); return []; }
  const passes = [];
  for (const k of [1, 0.5, 0.35]) {
    const c = enhance(canvasOf(bmp, 900 * k, 1350 * k));
    const { data } = await worker.recognize(c, {}, { blocks: true }); progress.done++;
    passes.push(titleCandidates(linesFrom(data), { fileName: k === 1 ? file.name : '' }));
  }
  const guesses = mergeCandidates(passes);
  ui.status('Looking in the catalog…', 0.95);
  let books = [];
  for (const g of guesses.slice(0, 3)) { const q = searchQueryFor(g.text); if (q) books = books.concat(await catalogLookup(q)); }
  const seen = new Set(); books = books.filter((b) => { const k = titleKey(b.title); if (seen.has(k)) return false; seen.add(k); return true; });
  const best = (b) => Math.max(0, ...guesses.map((g) => similarity(g.text, b.title))); books.sort((a, b) => best(b) - best(a));
  const match = pickCatalogMatch(guesses.map((g) => g.text), books);
  ui.status('', 0);
  return { guesses, books, match };
}

/* ---------- the ten slots ---------- */
function drawSlots() {
  const box = $('slots'); box.textContent = '';
  board.books.forEach((b, i) => box.appendChild(slotEl(b, i)));
  $('addSlot').hidden = board.books.length >= MAX_BOOKS;
}
$('addSlot').onclick = () => { board.books.push({ id: newBookId(), title: '', author: '', callNumber: '', blurb: '', borrowed: 0, cover: 0 }); drawSlots(); };

function slotEl(book, i) {
  const slot = { book }, root = el('div', 'slot');
  const drop = el('label', 'drop'); const hint = el('span', '', 'Drop a cover photo here or tap to choose'); const file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.setAttribute('aria-label', 'Cover photo for book ' + (i + 1));
  drop.append(hint, file);
  const setPreview = (src) => { let img = drop.querySelector('img'); if (!img) { img = new Image(); img.alt = 'Cover preview'; drop.insertBefore(img, hint); } img.src = src; hint.hidden = true; };
  if (book.cover) setPreview(`/api/top/cover?id=${book.id}&v=${book.cover}`);
  const right = el('div'); const head = el('h3', '', 'Book ' + (i + 1));
  const bar = el('div', 'bar'), fill = el('i'); bar.appendChild(fill); bar.hidden = true; const st = el('div', 'hint'); st.setAttribute('role', 'status');
  const ui = { preview: setPreview, status: (t, p) => { st.textContent = t; bar.hidden = !t; fill.style.width = Math.round((p || 0) * 100) + '%'; } };
  const field = (label, key, type, ph) => { const w = el('div'); const l = el('label', '', label); const inp = el(type === 'area' ? 'textarea' : 'input'); if (type === 'number') { inp.type = 'number'; inp.min = 0; } if (type === 'area') inp.style.minHeight = '60px'; inp.value = book[key] ?? ''; if (ph) inp.placeholder = ph; inp.maxLength = 360;
    inp.addEventListener('input', () => { book[key] = type === 'number' ? Number(inp.value) || 0 : inp.value; }); l.appendChild(inp); w.appendChild(l); return { w, inp }; };
  const title = field('Title', 'title', 'text'), author = field('Author', 'author', 'text'), call = field('Call number', 'callNumber', 'text'), borrowed = field('Times borrowed', 'borrowed', 'number'), blurb = field('Short description (optional)', 'blurb', 'area', 'One or two sentences shown on the book\'s page');
  const chips = el('div', 'chips'); chips.setAttribute('aria-label', 'Suggestions');
  const apply = (b) => { title.inp.value = book.title = b.title; if (b.author) author.inp.value = book.author = b.author; if (b.callNumber) call.inp.value = book.callNumber = b.callNumber; };
  const showChips = (res) => {
    chips.textContent = '';
    const sure = !!res.match && res.match.score >= 0.8;
    if (res.match) { const c = el('button', sure ? 'chip m' : 'chip', (sure ? '✔ ' : 'Did you mean: ') + res.match.book.title); c.type = 'button'; c.title = sure ? 'Matched in the catalog' : 'A possible match in the catalog'; c.onclick = () => apply(res.match.book); chips.appendChild(c); if (sure) apply(res.match.book); }
    res.guesses.filter((g) => !res.match || similarity(g.text, res.match.book.title) < 0.9).slice(0, 3).forEach((g) => { const c = el('button', 'chip', g.text); c.type = 'button'; c.title = 'Read from the cover'; c.onclick = () => { title.inp.value = book.title = g.text; }; chips.appendChild(c); });
    res.books.filter((b) => !res.match || b.title !== res.match.book.title).slice(0, 4).forEach((b) => { const c = el('button', 'chip', b.title + (b.author ? ' - ' + b.author : '')); c.type = 'button'; c.onclick = () => apply(b); chips.appendChild(c); });
    if (!chips.children.length) chips.appendChild(el('span', 'hint', 'The title could not be read from this photo. Type it, or search the catalog below.'));
  };
  const handle = async (f) => {
    if (!f || !/^image\//.test(f.type)) { ui.status('Please choose an image file.', 0); return; }
    try {
      const res = await readCover(slot, f, ui);
      if (res && res.guesses) { showChips(res); if (!book.title && res.guesses[0] && res.guesses[0].passes >= 2) { title.inp.value = book.title = res.guesses[0].text; } }
    } catch (e) { ui.status('That image could not be read. Try a different photo.', 0); }
  };
  file.addEventListener('change', () => handle(file.files[0]));
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => handle(e.dataTransfer.files[0]));
  const q = el('input'); q.type = 'search'; q.placeholder = 'Search the catalog by title or author'; q.setAttribute('aria-label', 'Search the catalog for book ' + (i + 1));
  let t = 0; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { const v = q.value.trim(); if (v.length < 3) return; const books = await catalogLookup(v); showChips({ guesses: [], books, match: null }); }, 350); });
  const actions = el('div', 'row'); actions.style.marginTop = '8px';
  const rm = el('button', 'del', 'Remove this book'); rm.type = 'button'; rm.onclick = () => { if (book.cover) covers.set(book.id, { remove: true }); board.books.splice(i, 1); drawSlots(); };
  const clr = el('button', 'ghost', 'Remove the cover photo'); clr.type = 'button'; clr.onclick = () => { covers.set(book.id, { remove: true }); drop.querySelector('img')?.remove(); hint.hidden = false; book.cover = 0; };
  actions.append(clr, rm);
  const two = el('div', 'two'); two.append(author.w, call.w); const two2 = el('div', 'two'); two2.append(borrowed.w, el('div'));
  right.append(head, bar, st, title.w, chips, q, two, two2, blurb.w, actions); root.append(drop, right); return root;
}

/* ---------- save ---------- */
$('save').onclick = async () => {
  const btn = $('save'); btn.disabled = true; say('saveMsg', 'Saving…');
  try {
    board.settings = { names: $('names').value, perGrade: Number($('perGrade').value), period: $('period').value, showBorrowers: $('showBorrowers').checked, showBooks: $('showBooks').checked };
    const clean = cleanBoard(board);
    const saved = await call('save', { board: clean });
    let failed = 0;
    for (const b of saved.board.books) {
      const c = covers.get(b.id); if (!c) continue;
      try { if (c.remove) await call('clearCover', { id: b.id }); else await call('cover', { id: b.id, dataUrl: c.dataUrl }); covers.delete(b.id); } catch (e) { failed++; }
    }
    board = cleanBoard((await call('get')).board); fillAll();
    say('saveMsg', failed ? `Saved, but ${failed} cover(s) did not upload. Press Save again.` : 'Saved. The homepage shows the new board within a minute.', failed ? 'bad' : 'ok');
  } catch (e) { say('saveMsg', e.message, 'bad'); } finally { btn.disabled = false; }
};

$('checkSync').onclick=async()=>{
  const btn=$('checkSync'), list=$('syncStatus');
  btn.disabled=true;list.textContent='Checking settings…';
  try {
    const {checks:c}=await call('checkSync');
    const items=[
      c.storage?'Redis read succeeded':'Persistent HTTPS storage required',
      !c.report?'HTTPS report URL or token missing':c.verified?'Report access and CSV format verified':'Report download or validation failed',
      c.cron?'Scheduled job secret configured':'Dedicated cron secret required',
      c.enabled?'Hosted updates switched on':'Hosted updates switched off',
      c.local?'Local CSV import key configured':'Optional local CSV import key absent',
      c.last?'Last '+c.last.mode+' attempt '+(c.last.ok?'succeeded':'failed')+' • '+new Date(c.last.at).toLocaleString():'No recorded job yet'
    ];
    list.replaceChildren(...items.map(text=>el('li','',text)));
  }catch(e){list.textContent=e.message;}
  finally{btn.disabled=false;}
};
