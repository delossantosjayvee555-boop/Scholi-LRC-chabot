import { gradeHighlights, importedBooks, ranked, gradeOrder, normalizeGrade, parseBorrowTable, cleanBoard, newBookId, titleKey, MAX_BOOKS } from '/top-core.mjs?v=film1';
import { linesFrom, titleCandidates, mergeCandidates, pickCatalogMatch, searchQueryFor, similarity } from '/top-title.mjs';

const $ = (i) => document.getElementById(i);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let PIN = '', board = cleanBoard({}), parsed = null;
let publishedIds=new Set();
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
    import('/ranking-glass.mjs').then(({installGlass})=>installGlass(document.querySelector('.overview'),$('replayGlass'))).catch(()=>{});
  } catch (e) { PIN = ''; say('loginMsg', e.status === 401 || e.status === 429 || e.status === 503 ? e.message : 'Cannot reach the server. Check the internet connection.', 'bad'); }
}
$('go').onclick = enter; $('pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); });

/* ---------- settings and borrowers ---------- */
function fillAll() {
  const s = board.settings;
  publishedIds=new Set(s.showBooks?board.books.filter(b=>b.borrowed>0).map(b=>b.id):[]); $('names').value = s.names; $('period').value = s.period; $('term').value = s.term || 1; $('effect').value = s.effect || 'flip'; $('showBorrowers').checked = s.showBorrowers; $('showBooks').checked = s.showBooks;
  window.ScholiFX?.setSlideFx(s.slideFx);
  drawRows(); drawSlots();
}
function filters(id,values,label){
  const select=$(id), prior=select.value;
  select.replaceChildren(new Option(label,''),...[...new Set(values.filter(Boolean))].map(v=>new Option(v,v)));
  select.value=prior;
  if(select.selectedIndex<0)select.selectedIndex=0;
  return select.value;
}
function chart(id,rows,isBook){
  const box=$(id), key=isBook?'borrowed':'count', name=isBook?'title':'name';
  const view=isBook ? ranked(rows.sort((a,b)=>b.borrowed-a.borrowed||a.title.localeCompare(b.title)),'borrowed').slice(0,10) : rows;
  const max=Math.max(1,...view.map(r=>r[key]));
  box.replaceChildren(el('p','summary',rows.length?
    'Showing '+view.length+' of '+rows.length+' · '+rows.reduce((n,r)=>n+r[key],0).toLocaleString()+' loans in selection':
    isBook?'Add a title and a positive loan count to see rankings.':'Add students with a grade and loan count to see rankings.'));
  if(!rows.length)return;
  const table=el('table'), head=table.createTHead().insertRow(), body=table.createTBody();
  table.setAttribute('aria-label',isBook?'Ranked books':'Top borrower by grade');
  for(const label of [isBook?'Rank':'Grade',isBook?'Title':'Borrower','Loans'])head.append(el('th','',label));
  for(const r of view){
    const tr=body.insertRow(), label=el('strong','',r[name]);
    tr.insertCell().textContent=isBook?r.rank:r.grade;
    const td=tr.insertCell();
    if(isBook){

      const imgURL=covers.get(r.id)?.dataUrl||(!covers.get(r.id)?.remove&&r.cover?'/api/top/cover?id='+r.id+'&v='+r.cover:'');
      if(imgURL){const img=new Image();img.src=imgURL;img.className='mini';img.alt='';td.append(img);}
      const edit=el('a','jump',r.title);edit.href='#book-'+r.id;
      label.replaceChildren(edit);
    }
    td.append(label,el('small','',isBook?r.category||'Uncategorized':r.section));
    const track=el('div','track'),bar=el('i');
    track.setAttribute('aria-hidden','true'); bar.style.width=(100*r[key]/max)+'%';
    track.append(bar); td.append(track);
    tr.insertCell().textContent=r[key].toLocaleString();
  }
  box.append(table);
}
function preview(){
  const {borrowers,books}=cleanBoard(board);
  const levels=borrowers.map(b=>b.grade).sort((a,b)=>gradeOrder(a)-gradeOrder(b)||a.localeCompare(b));
  const grade=filters('rankGrade',levels,'All grades');
  const group=gradeHighlights(borrowers).filter(b=>!grade||b.grade===grade);
  const section=filters('rankSection',group.map(b=>b.section).sort(),'All sections');
  const category=filters('rankCategory',books.map(b=>b.category||'Uncategorized').sort(),'All collections');
  $('dashPeriod').textContent=$('period').value;
  chart('rankReaders',group.filter(b=>!section||b.section===section),false);
  chart('rankTitles',books.filter(b=>b.borrowed>0&&(!category||(b.category||'Uncategorized')===category)),true);
}
for(const id of ['rankGrade','rankSection','rankCategory','period'])$(id).addEventListener('input',preview);
$('rowOrder').onchange=drawRows;
$('rowSearch').oninput=drawRows;
function sortRows(){
  const order=$('rowOrder').value;
  const records=board.borrowers.map((b,i)=>({b,i}));
  if(order!=='input')records.sort(({b:a},{b:b})=>{
    const grade=order==='grade'?gradeOrder(normalizeGrade(a.grade))-gradeOrder(normalizeGrade(b.grade))||normalizeGrade(a.grade).localeCompare(normalizeGrade(b.grade)):0;
    return grade||(order==='name'?0:b.count-a.count)||a.name.localeCompare(b.name);
  });
  const q=$('rowSearch').value.toLowerCase().trim();
  return records.filter(({b})=>[b.name,b.grade,normalizeGrade(b.grade),b.section].join(' ').toLowerCase().includes(q));
}

function drawRows() {
  const tb = $('rows'); tb.textContent = '';
  sortRows().forEach(({b,i}) => {
    const tr = el('tr');
    [['name', 'text'], ['grade', 'text'], ['section', 'text'], ['count', 'number']].forEach(([k, type]) => {
      const td = el('td'), inp = el('input'); td.dataset.label=({name:'Name',grade:'Grade',section:'Section',count:'Loans'})[k]; inp.type = type; inp.value = b[k]; inp.setAttribute('aria-label', k + ' of row ' + (i + 1)); if (type === 'number') inp.min = 0;
      inp.addEventListener('input', () => { b[k] = type === 'number' ? Number(inp.value) || 0 : inp.value; preview(); }); td.appendChild(inp); tr.appendChild(td);
    });
    const td = el('td'), d = el('button', 'del', '✕'); d.type = 'button'; d.setAttribute('aria-label', 'Remove ' + b.name); d.onclick = () => { board.borrowers.splice(i, 1); drawRows(); }; td.appendChild(d); tr.appendChild(td); tb.appendChild(tr);
  });
  $('bCount').textContent = tb.children.length+' of '+board.borrowers.length; preview();
}
$('addRow').onclick = () => { $('rowOrder').value='input'; $('rowSearch').value=''; board.borrowers.unshift({ name: '', grade: '', section: '', count: 1 }); drawRows(); $('rows').querySelector('input').focus(); };
$('clearAll').onclick = () => { if (confirm('Remove every student from the list? (You still have to press Save.)')) { board.borrowers = []; drawRows(); } };
$('csvFile').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) { $('paste').value = await f.text(); $('readBtn').click(); } });
$('paste').oninput=()=>{parsed=null;$('readActions').hidden=true;};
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
  const key = (b) => `${b.name.toLowerCase()}|${normalizeGrade(b.grade)}|${b.section.toLowerCase()}`, map = new Map(board.borrowers.map((b) => [key(b), b]));
  parsed.borrowers.forEach((b) => { const cur = map.get(key(b)); if (cur) cur.count += b.count; else { const n = { ...b }; board.borrowers.push(n); map.set(key(b), n); } });
  drawRows(); say('readMsg', 'Added to the list. Press Save and publish when you are ready.', 'ok');
};
$('suggestBtn').onclick = () => {
  const top=importedBooks(board.books,parsed.books);
  if(board.books.some(b=>!top.some(t=>t.id===b.id))&&!confirm('Replace the Top 10? Books outside this report will be removed when you publish.'))return;
  board.books=cleanBoard({books:top}).books;
  drawSlots(); say('readMsg','Rankings updated. Review the covers and counts before publishing.','ok');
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

let ocrReady = null, reportProgress;
function loadOcr(onProgress) {
  reportProgress=onProgress;
  if (ocrReady) return ocrReady;
  ocrReady = new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = '/vendor/tesseract/tesseract.min.js';
    s.onload = async () => {
      try {
        const w = await window.Tesseract.createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract', langPath: '/vendor/tesseract', workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: (m) => reportProgress?.(m) });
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
    const r = await fetch('/api/catalog/search?' + new URLSearchParams({ q, size: '8', page: '1', aud: 'learner' }),{signal:AbortSignal.timeout(6500)}); if (!r.ok) return [];
    const j = await r.json();
    return (j.items || j.books || []).map((i) => ({ title: String(i.title || i.t || ''), author: String(i.author || i.a || ''), callNumber: String(i.callNumber || i.call || i.cn || ''), category:i.c||i.category||'', publisher:i.pub||i.publisher||'', year:String(i.y||i.year||''), isbn:i.isbn||'' })).filter((i) => i.title);
  } catch { return []; }
}

async function readCover(slot, file, ui) {
  const bmp = await toBitmap(file);
  try {
  slot.dataUrl = shrinkToData(bmp); covers.set(slot.book.id, { dataUrl: slot.dataUrl }); ui.preview(slot.dataUrl);
  ui.status('Loading the cover reader (first time only)…', 0.05);
  const progress = { done: 0 };
  let worker;
  try { worker = await loadOcr((m) => { if (m.status === 'recognizing text') ui.status('Reading the cover…', 0.1 + 0.8 * ((progress.done + m.progress) / 3)); }); }
  catch (e) { ui.status('The cover reader is not available. Type the title below.', 0); return []; }
  const passes = [], authors=[];
  for (const k of [1, 0.5, 0.35]) {
    const c = enhance(canvasOf(bmp, 900 * k, 1350 * k));
    const { data } = await worker.recognize(c, {}, { blocks: true }); progress.done++;
    const lines=linesFrom(data);
    for(const line of lines){
      const by=/^(?:written\s+)?by\s+([\p{L} .'’-]{3,70})$/iu.exec(line.text.trim());
      if(by&&line.confidence>=65)authors.push(by[1]);
    }
    passes.push(titleCandidates(lines, { fileName: k === 1 ? file.name : '' }));
  }
  const guesses = mergeCandidates(passes);
  if(!guesses.length&&slot.book.title)guesses.push({text:slot.book.title,passes:0});

  ui.status('Looking in the catalog…', 0.95);
  let books = [];
  for (const g of guesses.slice(0, 3)) { const q = searchQueryFor(g.text); if (q) books = books.concat(await catalogLookup(q)); }
  const seen = new Set(); books = books.filter((b) => { const k = [titleKey(b.title),b.year,b.isbn,b.callNumber,b.author].join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
  const best = (b) => Math.max(0, ...guesses.map((g) => similarity(g.text, b.title))); books.sort((a, b) => best(b) - best(a));
  const match = pickCatalogMatch(guesses.map((g) => g.text), books);
  ui.status('', 0);
  return { guesses, books, match, author:authors.find((a,i)=>authors.indexOf(a)!==i) };
  } finally {bmp.close();reportProgress=null;}
}

/* ---------- the ten slots ---------- */
function drawSlots() {
  preview(); $('newCover').parentElement.hidden=board.books.length>=MAX_BOOKS;
  const box = $('slots'); box.textContent = '';
  board.books.forEach((b, i) => box.appendChild(slotEl(b, i)));
  $('addSlot').hidden = board.books.length >= MAX_BOOKS;
}
$('addSlot').onclick = () => { board.books.push({ id: newBookId(), title: '', author: '', callNumber: '', blurb: '', borrowed: 0, cover: 0 }); drawSlots(); };

$('newCover').onchange=()=>{
  const input=$('newCover'), image=input.files[0];
  if(!image||board.books.length>=MAX_BOOKS)return;
  $('addSlot').click();
  const slot=$('slots').lastElementChild;
  slot.scrollIntoView({block:'start'});
  slot.attachImage(image);input.value='';
};
function slotEl(book, i) {
  const slot = { book }, root = el('div', 'slot'); root.id='book-'+book.id;
  const drop = el('label', 'drop'); const hint = el('span', '', 'Drop a cover photo here or tap to choose'); const file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.setAttribute('aria-label', 'Cover photo for book ' + (i + 1));
  drop.append(hint, file);
  const setPreview = (src) => { let img = drop.querySelector('img'); if (!img) { img = new Image(); img.alt = 'Cover preview'; drop.insertBefore(img, hint); } img.src = src; hint.hidden = true; };
  const pending=covers.get(book.id);
  if(pending?.dataUrl)setPreview(pending.dataUrl);
  else if (book.cover&&!pending?.remove) setPreview(`/api/top/cover?id=${book.id}&v=${book.cover}`);
  const right = el('div'); const head = el('h3', '', 'Book ' + (i + 1));
  const bar = el('div', 'bar'), fill = el('i'); bar.appendChild(fill); bar.hidden = true; const st = el('div', 'hint'); st.setAttribute('role', 'status');
  const ui = { preview: setPreview, status: (t, p) => { st.textContent = t; bar.hidden = !t||!p; fill.style.width = Math.round((p || 0) * 100) + '%'; } };
  const field = (label, key, type, ph) => { const w = el('div'); const l = el('label', '', label); const inp = el(type === 'area' ? 'textarea' : 'input'); if (type === 'number') { inp.type = 'number'; inp.min = 0; } if (type === 'area') inp.style.minHeight = '60px'; inp.value = book[key] ?? ''; if (ph) inp.placeholder = ph; inp.maxLength = 360;
    inp.addEventListener('input', () => { book[key] = type === 'number' ? Number(inp.value) || 0 : inp.value; preview(); }); l.appendChild(inp); w.appendChild(l); return { w, inp }; };
  const title = field('Title', 'title', 'text'), author = field('Author', 'author', 'text'), call = field('Call number', 'callNumber', 'text'), borrowed = field('Times borrowed', 'borrowed', 'number'), blurb = field('Short description (optional)', 'blurb', 'area', 'One or two sentences shown on the book\'s page');
  const category=field('Collection','category','text','Fiction, reference, Filipiniana…'), publisher=field('Publisher','publisher','text'), year=field('Year','year','text'), isbn=field('ISBN','isbn','text');
  const fields={title,author,category,callNumber:call,publisher,year,isbn};
  const chips = el('div', 'chips'); chips.setAttribute('aria-label', 'Suggestions');
  const edition=b=>[b.title,b.author,b.year,b.isbn].filter(Boolean).join(' · ');
  const apply = (b,automatic=false) => {
    for(const [k,f] of Object.entries(fields)){
      if(automatic&&String(book[k]||'').trim())continue;
      f.inp.value=book[k]=b[k]||'';
    }
    const total=parsed?.books.find(row=>titleKey(row.title)===titleKey(book.title));
    if(total&&!book.borrowed)borrowed.inp.value=book.borrowed=total.count;
    preview();
    ui.status('',0);
    st.textContent='Catalog details filled. Check the title, author and edition before publishing.';
    if(!automatic)chips.replaceChildren();
  };
  const showChips = (res) => {
    chips.textContent = '';
    const sure=!!res.match && res.match.score>=0.9 && (!book.title||titleKey(book.title)===titleKey(res.match.book.title));
    if (res.match) { const c = el('button', sure ? 'chip m' : 'chip', (sure ? '✔ ' : 'Did you mean: ') + edition(res.match.book)); c.type = 'button'; c.title = sure ? 'Matched in the catalog' : 'A possible match in the catalog'; c.onclick = () => apply(res.match.book); chips.appendChild(c); if (sure) {
      apply(res.match.book,true);
      if(res.books.some(b=>b!==res.match.book&&titleKey(b.title)===titleKey(res.match.book.title)))st.textContent='Several editions found. Check the suggested year and ISBN, or choose another edition below.';
    } }
    res.guesses.filter((g) => !res.match || similarity(g.text, res.match.book.title) < 0.9).slice(0, 3).forEach((g) => { const c = el('button', 'chip', g.text); c.type = 'button'; c.title = 'Read from the cover'; c.onclick = () => { title.inp.value = book.title = g.text; preview(); }; chips.appendChild(c); });
    res.books.filter((b) => !res.match || b !== res.match.book).slice(0, 4).forEach((b) => { const c = el('button', 'chip', edition(b)); c.type = 'button'; c.onclick = () => apply(b); chips.appendChild(c); });
    if (!chips.children.length) chips.appendChild(el('span', 'hint', 'The title could not be read from this photo. Type it, or search the catalog below.'));
  };
  const handle = async (f) => {
    if (!f || !/^image\//.test(f.type)) { ui.status('Please choose an image file.', 0); return; }
    if($('slots').inert)return;
    const lock=['slots','save','suggestBtn','addSlot','newCover'];
    for(const id of lock)$(id).inert=true;
    $('save').disabled=true;
    slot.dataUrl=null;
    try {
      let timeout;
      const res=await Promise.race([readCover(slot,f,ui),new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('timeout')),45000);
      })]).finally(()=>clearTimeout(timeout));
      if (res && res.guesses) { showChips(res); if (!book.title && res.guesses[0] && res.guesses[0].passes >= 2) { title.inp.value = book.title = res.guesses[0].text; st.textContent='Possible title read from cover. Check spelling and enter missing details.'; } }
      if(res.author&&!book.author&&!res.match){author.inp.value=book.author=res.author;}
    } catch (e) {
      if(e.message==='timeout'){ocrReady?.then(w=>w.terminate()).catch(()=>{});ocrReady=null;reportProgress=null;}
      ui.status(slot.dataUrl?'Cover attached. Enter the details manually or use catalog search.':'Cannot read this file. Try a JPEG, PNG or WebP image.',0);
    }
    finally {
      for(const id of lock)$(id).inert=false;
      $('save').disabled=false;
      file.value=''; preview();
    }
  };
  root.attachImage=handle;
  file.addEventListener('change', () => handle(file.files[0]));
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => handle(e.dataTransfer.files[0]));
  const q = el('input'); q.type = 'search'; q.placeholder = 'Search the catalog by title or author'; q.setAttribute('aria-label', 'Search the catalog for book ' + (i + 1));
  let t = 0; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { const v = q.value.trim(); if (v.length < 3) return; const books = await catalogLookup(v); showChips({ guesses: [], books, match: null }); }, 350); });
  const actions = el('div', 'row'); actions.style.marginTop = '8px';
  const rm = el('button', 'del', 'Remove this book'); rm.type = 'button'; rm.onclick = () => { covers.delete(book.id); board.books.splice(i, 1); drawSlots(); };
  const clr = el('button', 'ghost', 'Remove the cover photo'); clr.type = 'button'; clr.onclick = () => { covers.set(book.id, { remove: true }); drop.querySelector('img')?.remove(); hint.hidden = false; book.cover = 0; preview(); };
  actions.append(clr, rm);
  const two = el('div', 'two'); two.append(author.w, call.w); const two2 = el('div', 'two'); two2.append(borrowed.w,category.w);
  const details=el('div','two'); details.append(publisher.w,year.w);
  if(publishedIds.has(book.id)){
    const link=el('a','','Open published post ↗');link.href='/#top-book='+book.id;link.target='_blank';link.rel='noopener';actions.append(link);
  }
  right.append(head, bar, st, title.w, chips, q, two, two2, details,isbn.w, blurb.w, actions); root.append(drop, right); return root;
}

/* ---------- term lists: kept in this browser (IndexedDB), no AI and no extra server storage ---------- */
function termStore(mode, run) {
  return new Promise((done, fail) => {
    const open = indexedDB.open('scholi-terms', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('terms');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('terms', mode), req = run(tx.objectStore('terms'));
      tx.oncomplete = () => { done(req.result); db.close(); };
      tx.onerror = tx.onabort = () => { fail(tx.error); db.close(); };
    };
  });
}
const asDataUrl = (blob) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
async function coverData(book) {
  const pending = covers.get(book.id);
  if (pending?.remove) return '';
  if (pending?.dataUrl) return pending.dataUrl;
  if (!book.cover) return '';
  const r = await fetch(`/api/top/cover?id=${book.id}&v=${book.cover}`);
  if (!r.ok) throw Error('A book cover could not be copied. Try again.');
  return asDataUrl(await r.blob());
}
$('termKeep').onclick = async () => {
  const term = Number($('term').value);
  try {
    if (await termStore('readonly', (s) => s.get(term)) && !confirm(`Replace the saved Term ${term} list?`)) return;
    const images = {};
    for (const b of board.books) { const data = await coverData(b); if (data) images[b.id] = data; }
    const snap = structuredClone({ borrowers: board.borrowers, books: board.books, images, period: $('period').value, effect: $('effect').value, slideFx: window.ScholiFX?.slideFx() || {} });
    await termStore('readwrite', (s) => s.put(snap, term));
    say('termMsg', `Term ${term} list saved on this computer. Press the main Save button to publish it.`);
  } catch (e) { say('termMsg', e.message || 'This browser could not save the term list.'); }
};
$('termOpen').onclick = async () => {
  const term = Number($('term').value);
  try {
    const snap = await termStore('readonly', (s) => s.get(term));
    if (!snap) return say('termMsg', `No list is saved for Term ${term} on this computer.`);
    if (!confirm(`Replace the names and books on screen with the saved Term ${term} list?`)) return;
    covers.clear();
    for (const [id, dataUrl] of Object.entries(snap.images)) covers.set(id, { dataUrl });
    board.borrowers = snap.borrowers;
    board.books = snap.books.map((b) => ({ ...b, cover: 0 }));
    board.settings = { ...board.settings, term, period: snap.period, effect: snap.effect, slideFx: snap.slideFx };
    fillAll();
    say('termMsg', `Term ${term} list opened. Press the main Save button to show it on the homepage.`);
  } catch (e) { say('termMsg', 'This browser could not open the term list.'); }
};

/* ---------- save ---------- */
$('save').onclick = async () => {
  const btn = $('save'); btn.disabled = true; $('app').inert=true; say('saveMsg', 'Saving…');
  try {
    board.settings = { names: $('names').value, perGrade: 1, period: $('period').value, term: Number($('term').value), effect: $('effect').value, slideFx: window.ScholiFX?.slideFx() || {}, showBorrowers: $('showBorrowers').checked, showBooks: $('showBooks').checked };
    const clean = cleanBoard(board);
    if(clean.borrowers.length!==board.borrowers.length||board.borrowers.some(b=>!Number.isInteger(b.count)||b.count>9999))throw Error('Check borrower names, grades and whole loan counts (1–9,999). Maximum 600 students.');
    if(clean.books.length!==board.books.length||board.books.some(b=>!Number.isInteger(b.borrowed)||b.borrowed<0||b.borrowed>99999))throw Error('Each book needs a title and a whole loan count (0–99,999). Remove any unused slots.');
    const saved = await call('save', { board: clean });
    let failed = 0;
    for (const b of saved.board.books) {
      const c = covers.get(b.id); if (!c) continue;
      try { if (c.remove) await call('clearCover', { id: b.id }); else await call('cover', { id: b.id, dataUrl: c.dataUrl }); covers.delete(b.id); } catch (e) { failed++; }
    }
    board = cleanBoard((await call('get')).board); fillAll();
    const drafts=board.books.filter(b=>!b.borrowed).length;
    const message=(!board.settings.showBooks&&board.books.length?'Saved. The Top 10 books card is hidden. Enable it to show posts.':drafts?'Saved. '+drafts+' book(s) with zero loans stay off the homepage.':'Saved. Refresh the homepage in a few minutes to see changes.');
    say('saveMsg', failed ? `Saved, but ${failed} cover(s) did not upload. Press Save again.` : message, failed ? 'bad' : 'ok');
  } catch (e) { say('saveMsg', e.message, 'bad'); } finally { $('app').inert=false; btn.disabled = false; }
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
