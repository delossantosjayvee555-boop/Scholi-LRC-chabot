// Reader engine: paged / vertical-strip image reading, paginated or scrolling text, transitions, zoom,
// themes + brightness/warmth, auto-translate (text and speech-bubble overlays), bookmarks and resume.
import { OCR_LANG, LANGS, detectLang, createTranslator, clamp, isNight } from '../../lib/read/core.mjs';

const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const n = document.createElement(t); if (c) n.className = c; if (txt != null) n.textContent = txt; return n; };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const THEMES = ['light', 'sepia', 'dim', 'night'];

// ---- OCR (Tesseract.js, loaded on demand from jsDelivr; used only when a page has no text layer) -----------
let tessP = null; const workers = new Map();
function loadTesseract() { return tessP ??= new Promise((res, rej) => { if (window.Tesseract) return res(window.Tesseract); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.crossOrigin = 'anonymous'; s.onload = () => res(window.Tesseract); s.onerror = () => { tessP = null; rej(new Error('OCR engine could not load (offline?)')); }; document.head.appendChild(s); }); }
async function ocrImage(img, lang, onStat) {
  const T = await loadTesseract(); const code = OCR_LANG[lang] || 'eng';
  let w = workers.get(code); if (!w) { onStat?.('Loading OCR for ' + code + '…'); w = await T.createWorker(code); workers.set(code, w); }
  const sc = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc); const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  onStat?.('Reading text on the page…'); const { data } = await w.recognize(c);
  return (data.paragraphs || []).filter(p => p.confidence > 45 && p.text.trim().length >= 2).map(p => {
    const b = p.bbox, pad = 3, x0 = Math.max(0, b.x0 - pad), y0 = Math.max(0, b.y0 - pad), x1 = Math.min(c.width, b.x1 + pad), y1 = Math.min(c.height, b.y1 + pad);
    const px = g.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data; let r = 0, gg = 0, bb = 0, n = 0; // box colour = average of the pixels, biased to the brightest quartile (bubble fill)
    const lum = []; for (let i = 0; i < px.length; i += 4) lum.push([px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11, i]); lum.sort((a, b2) => b2[0] - a[0]);
    for (const [, i] of lum.slice(0, Math.max(1, lum.length >> 2))) { r += px[i]; gg += px[i + 1]; bb += px[i + 2]; n++; }
    return { x: x0 / c.width, y: y0 / c.height, w: (x1 - x0) / c.width, h: (y1 - y0) / c.height, text: p.text.replace(/\s*\n\s*/g, lang === 'ja' || lang === 'zh' ? '' : ' ').trim(), lang, bg: `rgb(${r / n | 0},${gg / n | 0},${bb / n | 0})` };
  });
}

export function createReader({ store, toast }) {
  const root = $('#reader'), body = $('#rbody'), panel = $('#rpanel'), pbody = $('#pbody'), stat = $('#trstat');
  let work, book, ch = 0, pg = 0, ratio = 0, prefs, trOn = false, token = 0, ui = 'chap', busy = false, closeCb = null, stage = null, cleanup = [], translator = null, manualTr = null, tkey = '', saveT = 0, hideT = 0, curEl = null, textState = null;

  const setStat = m => { stat.textContent = m || ''; stat.classList.toggle('on', !!m); };
  const chLang = () => book.chapters[ch]?.lang || book.lang || work?.language || 'en';
  const differs = () => { const l = chLang(); return (l || 'en').slice(0, 2) !== prefs.target; };
  const tr = () => { const k = prefs.target + '|' + prefs.order.join(); if (!translator || tkey !== k) { translator = createTranslator({ target: prefs.target, order: prefs.order }); tkey = k; } return translator; };
  const count = () => book.kind === 'images' ? book.pageCount(ch) : (textState?.pages || 1);

  // ---------- theme / brightness ----------
  function applyTheme() {
    let t = prefs.theme; if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches || isNight() ? 'dim' : 'light';
    root.dataset.theme = t; $('#dimmer').style.opacity = String((100 - prefs.brightness) / 100 * .85); $('#warm').style.opacity = String(prefs.warmth / 100 * .55);
    $('#rTheme').title = 'Theme: ' + prefs.theme + ' (D to change)';
  }
  const savePrefs = p => { Object.assign(prefs, p); store.setPrefs(p); };
  function cycleTheme() { const cur = root.dataset.theme, nx = THEMES[(THEMES.indexOf(cur) + 1) % 4]; savePrefs({ theme: nx }); applyTheme(); renderPanel(); toast('Theme: ' + nx); }

  // ---------- progress ----------
  function persist() {
    clearTimeout(saveT); saveT = setTimeout(() => {
      const n = count(); ratio = book.kind === 'images' && prefs.mode === 'page' ? (n > 1 ? pg / (n - 1) : 0) : ratio;
      store.saveProgress(work.id, { chapter: ch, page: pg, ratio, mode: prefs.mode, title: work.title, cover: work.coverUrl });
    }, 350);
  }
  function updateChrome() {
    const n = count(), isScroll = (book.kind === 'images' && prefs.mode === 'scroll') || (book.kind === 'text' && prefs.textLayout === 'scroll');
    const c = book.chapters[ch]; $('#rTitle').innerHTML = ''; const b = el('b', null, work.title); $('#rTitle').append(b, document.createTextNode(c?.title || ''));
    const sl = $('#rSlide'); sl.dir = prefs.dir === 'rtl' && book.kind === 'images' && prefs.mode === 'page' ? 'rtl' : 'ltr';
    if (isScroll) { sl.min = 0; sl.max = 1000; sl.value = Math.round(ratio * 1000); $('#rCount').textContent = Math.round(ratio * 100) + '%'; }
    else { sl.min = 1; sl.max = n; sl.value = pg + 1; $('#rCount').textContent = (pg + 1) + ' / ' + n; }
    $('#rPrev').disabled = ch === 0 && pg === 0 && !isScroll; $('#rNext').disabled = ch === book.chapters.length - 1 && pg >= n - 1 && !isScroll;
    $('#rBm').setAttribute('aria-pressed', store.bookmarks(work.id).some(m => m.chapter === ch && m.page === pg) ? 'true' : 'false');
    $('#rTr').setAttribute('aria-pressed', String(trOn)); $('#rTr').title = 'Auto-translate to ' + (LANGS.find(l => l[0] === prefs.target)?.[1] || prefs.target) + ' (T)';
    root.dataset.ready = '1';
  }

  // ---------- IMAGE: paged ----------
  const vp = () => ({ w: body.clientWidth, h: body.clientHeight });
  function fitImage(p) {
    const img = p._img, w = img.naturalWidth, h = img.naturalHeight; if (!w) return; const v = vp(); let s;
    if (prefs.fit === 'width') s = Math.min(v.w, prefs.strip + 300) / w; else if (prefs.fit === 'original') s = 1; else s = Math.min(v.w / w, v.h / h);
    if (!p._vector && prefs.fit === 'contain') s = Math.min(s, Math.max(1.6, 1)); // never blow raster pages far past native size
    img.style.width = Math.round(w * s) + 'px'; img.style.height = Math.round(h * s) + 'px'; p._inner.style.setProperty('--iw', Math.round(w * s) + 'px');
    p.style.overflow = prefs.fit === 'contain' ? 'hidden' : 'auto'; p.style.placeItems = prefs.fit === 'contain' ? 'center' : 'start center';
    p.querySelectorAll('.tbx').forEach(refit);
  }
  async function makePage(i, chIdx = ch) {
    const data = await book.getPage(chIdx, i); const p = el('div', 'pg'), wrap = el('div', 'pgi'), img = new Image();
    img.alt = 'Page ' + (i + 1); img.decoding = 'async'; img.draggable = false; img.src = data.url; wrap.append(img); p.append(wrap);
    Object.assign(p, { _img: img, _inner: wrap, _data: data, _vector: /^data:image\/svg|\.svg(\?|$)/i.test(data.url), _z: { s: 1, x: 0, y: 0 }, _i: i, _ch: chIdx });
    try { await img.decode(); } catch { /* broken image falls through to alt text */ }
    fitImage(p); return p;
  }
  function preload(i) { for (const k of [i + 1, i + 2, i - 1]) if (k >= 0 && k < book.pageCount(ch)) book.getPage(ch, k).then(d => { const im = new Image(); im.decoding = 'async'; im.src = d.url; im.decode?.().catch(() => {}); }).catch(() => {}); }
  async function showPage(i, dir = 1, { animate = true } = {}) {
    if (busy) { stage._pending = [i, dir]; return; }
    busy = true; const my = ++token;
    try {
      const np = await makePage(i); if (my !== token) return;
      const old = curEl; stage.append(np); curEl = np; pg = i; ratio = book.pageCount(ch) > 1 ? i / (book.pageCount(ch) - 1) : 0;
      const sign = (prefs.dir === 'rtl' ? -1 : 1) * dir, T = prefs.transition, ms = reduced() || !animate || !old ? 0 : 320, ease = 'cubic-bezier(.22,.8,.2,1)';
      if (old && ms && T !== 'none') {
        const out = T === 'fade' ? [{ opacity: 1 }, { opacity: 0 }] : T === 'flip' ? [{ transform: 'rotateY(0)', opacity: 1 }, { transform: `rotateY(${-sign * 70}deg)`, opacity: 0 }] : [{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-sign * 22}%)`, opacity: 0 }];
        const inn = T === 'fade' ? [{ opacity: 0 }, { opacity: 1 }] : T === 'flip' ? [{ transform: `rotateY(${sign * 70}deg)`, opacity: 0 }, { transform: 'rotateY(0)', opacity: 1 }] : [{ transform: `translateX(${sign * 22}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }];
        if (T === 'flip') stage.style.perspective = '1600px';
        await Promise.all([old.animate(out, { duration: ms, easing: ease, fill: 'forwards' }).finished, np.animate(inn, { duration: ms, easing: ease }).finished]).catch(() => {});
      }
      old?.remove(); updateChrome(); persist(); preload(i);
      if (trOn && differs()) translatePage(np);
      announce();
    } catch (e) { stage.querySelector('.rmsg')?.remove(); stage.append(msg('This page could not be loaded', String(e.message || e))); }
    finally { busy = false; const q = stage._pending; stage._pending = null; if (q && my === token) showPage(q[0], q[1]); }
  }
  const announce = () => { body.setAttribute('aria-label', `Page ${pg + 1} of ${count()}`); };
  const msg = (h, p, actions = []) => { const m = el('div', 'rmsg'), d = el('div'); d.append(el('h3', null, h), el('p', null, p)); actions.forEach(a => d.append(a)); m.append(d); return m; };

  function buildPaged() {
    body.textContent = ''; stage = el('div', 'pstage'); body.append(stage); curEl = null; stage._pending = null;
    const z = el('div', 'zones'); const mk = (cls, fn) => { const b = el('button'); b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); b.onclick = fn; z.append(b); }; mk('l', () => step(prefs.dir === 'rtl' ? 1 : -1)); mk('c', toggleUi); mk('r', () => step(prefs.dir === 'rtl' ? -1 : 1)); body.append(z);
    gestures(z); showPage(clamp(pg, 0, book.pageCount(ch) - 1), 1, { animate: false });
  }
  function gestures(z) {
    const ptrs = new Map(); let start = null, pinch = null;
    const cur = () => curEl, apply = p => { p._inner.style.transform = `translate(${p._z.x}px,${p._z.y}px) scale(${p._z.s})`; z.classList.toggle('off', p._z.s > 1.02); };
    const clampPan = p => { const s = p._z.s, w = p._img.offsetWidth * s, h = p._img.offsetHeight * s, v = vp(); const mx = Math.max(0, (w - v.w) / 2), my = Math.max(0, (h - v.h) / 2); p._z.x = clamp(p._z.x, -mx, mx); p._z.y = clamp(p._z.y, -my, my); if (s <= 1.001) { p._z.x = 0; p._z.y = 0; } };
    const zoomAt = (p, s1, cx, cy) => { const r = body.getBoundingClientRect(), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, s0 = p._z.s; s1 = clamp(s1, 1, 5); p._z.x = (cx - c.x) - s1 * ((cx - c.x - p._z.x) / s0); p._z.y = (cy - c.y) - s1 * ((cy - c.y - p._z.y) / s0); p._z.s = s1; clampPan(p); apply(p); };
    body.addEventListener('wheel', e => { if (prefs.mode !== 'page' || book.kind !== 'images' || prefs.fit !== 'contain' || !curEl) return; if (e.ctrlKey || curEl._z.s > 1) { e.preventDefault(); zoomAt(curEl, curEl._z.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); } }, { passive: false });
    body.addEventListener('dblclick', e => { const p = cur(); if (!p || prefs.fit !== 'contain') return; zoomAt(p, p._z.s > 1.05 ? 1 : 2.6, e.clientX, e.clientY); });
    body.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); start = { x: e.clientX, y: e.clientY, t: Date.now(), zx: cur()?._z.x, zy: cur()?._z.y }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: cur()?._z.s || 1 }; } });
    body.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); const p = cur(); if (!p) return;
      if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; zoomAt(p, pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2); }
      else if (p._z.s > 1.02 && start) { p._z.x = start.zx + e.clientX - start.x; p._z.y = start.zy + e.clientY - start.y; clampPan(p); apply(p); }
    });
    const end = e => { const s = start; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; const p = cur(); if (!s || !p || ptrs.size) return; start = null;
      const dx = e.clientX - s.x, dy = e.clientY - s.y; if (p._z.s <= 1.02 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - s.t < 800) step(dx < 0 ? (prefs.dir === 'rtl' ? -1 : 1) : (prefs.dir === 'rtl' ? 1 : -1)); };
    body.addEventListener('pointerup', end); body.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = null; });
  }

  // ---------- IMAGE: vertical strip ----------
  function buildScroll() {
    body.textContent = ''; const sc = el('div', 'scroll'); sc.tabIndex = -1; const strip = el('div', 'strip'); strip.style.setProperty('--strip', prefs.strip + 'px'); sc.append(strip); body.append(sc); stage = sc; curEl = null;
    const n = book.pageCount(ch), nodes = [], live = new Set();
    const load = async i => { const s = nodes[i]; if (!s || s._on) return; s._on = true; try { const d = await book.getPage(ch, i); const img = new Image(); img.alt = 'Page ' + (i + 1); img.decoding = 'async'; img.src = d.url; s._data = d; s._img = img; await img.decode().catch(() => {}); if (!s._on) return; s.textContent = ''; const w = el('div', 'pgi'); w.append(img); s.append(w); s._inner = w; w.style.setProperty('--iw', '100%'); s.classList.add('loaded'); s.style.minHeight = ''; live.add(i); if (trOn && differs()) translatePage(s); } catch (e) { s._on = false; s.querySelector('.ph').textContent = 'Could not load page ' + (i + 1); } };
    const unload = i => { const s = nodes[i]; if (!s?._on) return; s._on = false; s._h = s.offsetHeight; s.style.minHeight = s._h + 'px'; s.classList.remove('loaded'); s.textContent = ''; s.append(el('div', 'ph', 'Page ' + (i + 1))); live.delete(i); book.release?.(ch, i); };
    for (let i = 0; i < n; i++) { const s = el('div', 'sp'); s._i = i; s.append(el('div', 'ph', 'Page ' + (i + 1))); strip.append(s); nodes.push(s); }
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) load(e.target._i); }, { root: sc, rootMargin: '150% 0px' }); nodes.forEach(s => io.observe(s)); cleanup.push(() => io.disconnect());
    const ec = el('div', 'endcard'); const nx = el('button', 'btn', 'Next chapter ›'); nx.onclick = () => gotoChapter(ch + 1); const pv = el('button', 'btn ghost', '‹ Previous chapter'); pv.onclick = () => gotoChapter(ch - 1); ec.append(pv, nx); strip.append(ec);
    let raf = 0; const onScroll = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const mid = sc.scrollTop + sc.clientHeight * .4; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (nodes[m].offsetTop <= mid) lo = m; else hi = m - 1; } pg = lo; ratio = clamp(sc.scrollTop / Math.max(1, sc.scrollHeight - sc.clientHeight), 0, 1); for (const i of [...live]) if (Math.abs(i - pg) > 10) unload(i); updateChrome(); persist(); announce(); }); };
    sc.addEventListener('scroll', onScroll, { passive: true }); sc.addEventListener('click', () => toggleUi());
    const start = clamp(pg, 0, n - 1); load(start).then(() => { nodes[start].scrollIntoView({ block: 'start' }); sc.scrollTop += Math.round((ratio * (sc.scrollHeight - sc.clientHeight)) - (nodes[start].offsetTop)) * 0; onScroll(); });
    for (let k = 1; k <= 2; k++) load(start + k);
  }

  // ---------- TEXT ----------
  const BL = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,figcaption,dt,dd';
  async function buildText() {
    body.textContent = ''; const my = ++token; setStat('Loading chapter…'); let frag;
    try { frag = await book.getChapter(ch); } catch (e) { setStat(''); body.append(msg('Could not load this chapter', String(e.message || e))); return; }
    if (my !== token) return; setStat('');
    const pages = prefs.textLayout === 'pages', t = el('div', 'tx ' + prefs.font + (pages ? ' pages' : ' sc')); t.dataset.tv = prefs.transView; t.lang = chLang();
    t.style.setProperty('--tx-size', prefs.fontSize + 'px'); t.style.setProperty('--tx-lh', prefs.lineHeight); t.style.setProperty('--tx-w', prefs.width + 'px');
    if (frag.paras) frag.paras.forEach(p => t.append(el('p', null, p))); else t.append(...frag.childNodes);
    // wrap each translatable block: .o (original) + .t (translation)
    const blocks = [...t.querySelectorAll(BL)].filter(b => b.textContent.trim() && !b.querySelector(BL));
    blocks.forEach(b => { const o = el('span', 'o'); o.append(...b.childNodes); b.append(o); });
    body.append(t); stage = t; textState = { t, blocks, pages: 1, done: 0 };
    if (pages) { layoutText(); } else { t.addEventListener('scroll', () => { ratio = clamp(t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight), 0, 1); updateChrome(); persist(); }, { passive: true }); t.addEventListener('click', e => { if (!e.target.closest('a,button')) toggleUi(); }); const top = ratio * (t.scrollHeight - t.clientHeight); t.scrollTop = top; updateChrome(); }
    const zones = el('div', 'zones'); if (pages) { const mk = fn => { const b = el('button'); b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); b.onclick = fn; zones.append(b); }; mk(() => step(-1)); mk(toggleUi); mk(() => step(1)); body.append(zones); gestures2(zones); }
    if (trOn && differs()) translateChapter(my);
  }
  function gestures2(z) { let s = null; z.addEventListener('pointerdown', e => { s = { x: e.clientX, y: e.clientY }; }); z.addEventListener('pointerup', e => { if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) { e.preventDefault(); step(dx < 0 ? 1 : -1); } s = null; }); }
  function layoutText(keepRatio) {
    const t = textState?.t; if (!t || !t.classList.contains('pages')) return; const r = keepRatio ?? (textState.pages > 1 ? pg / textState.pages : ratio);
    const W = Math.min(prefs.width, body.clientWidth - 40), gap = 80; t.style.width = W + 'px'; t.style.columnWidth = W + 'px'; t.style.columnGap = gap + 'px'; t.style.left = '0'; t.style.right = '0'; t.style.scrollBehavior = 'auto';
    const stride = W + gap; textState.stride = stride; textState.pages = Math.max(1, Math.round((t.scrollWidth + gap) / stride));
    pg = clamp(Math.floor(r * textState.pages + 1e-6), 0, textState.pages - 1); t.scrollLeft = pg * stride; ratio = pg / textState.pages; t.style.scrollBehavior = reduced() ? 'auto' : 'smooth'; updateChrome();
  }
  function textGo(p) { const t = textState.t, n = textState.pages; p = clamp(p, 0, n - 1); pg = p; ratio = p / n; if (!reduced()) { t.style.transition = 'opacity .14s'; t.style.opacity = '.0'; setTimeout(() => { t.style.scrollBehavior = 'auto'; t.scrollLeft = p * textState.stride; t.style.opacity = '1'; setTimeout(() => { t.style.scrollBehavior = 'smooth'; }, 30); }, 140); } else t.scrollLeft = p * textState.stride; updateChrome(); persist(); }
  async function translateChapter(my) {
    const { blocks } = textState; if (!blocks.length) return; const src = chLang(); let done = 0; textState.done = 0;
    for (let i = 0; i < blocks.length; i += 14) {
      if (my !== token || !trOn) return; const slice = blocks.slice(i, i + 14); setStat(`Translating… ${Math.min(i + 14, blocks.length)} / ${blocks.length}`);
      try { const r = await tr().translate(slice.map(b => b.querySelector('.o').textContent), { source: src }); if (my !== token) return; slice.forEach((b, k) => { let t = b.querySelector('.t'); if (!t) { t = el('span', 't'); b.append(t); } t.textContent = r.texts[k]; b.classList.add('has-t'); }); done += slice.length; textState.done = done; if (i === 0) setStat(`Translating… (${r.provider})`); layoutText(); }
      catch (e) { setStat(''); toast(String(e.message).slice(0, 140)); trOn = false; updateChrome(); return; }
    }
    setStat(''); toast('Translated to ' + (LANGS.find(l => l[0] === prefs.target)?.[1] || prefs.target));
  }

  // ---------- translate overlay for image pages ----------
  function refit(b) {
    const p = b.closest('.pgi'); if (!p) return; const iw = b.closest('.pg, .sp')?._img?.clientWidth || p.clientWidth, ih = p.clientHeight, W = b.offsetWidth, H = b.offsetHeight; if (!W || !H) return;
    let lo = 6, hi = Math.min(H * .6, 44), best = 6; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; b.style.fontSize = m + 'px'; if (b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1) { best = m; lo = m; } else hi = m; } b.style.fontSize = best + 'px'; void ih; void iw;
  }
  async function translatePage(p) {
    if (p._tr === 'busy' || p._tr === 'done') { p.classList.remove('tr-off'); return; } const my = token; p._tr = 'busy';
    try {
      let regions = p._data.regions;
      if (!regions) { await p._img.decode().catch(() => {}); regions = await ocrImage(p._img, (chLang() || 'en').slice(0, 2), setStat); }
      if (!regions.length) { setStat(''); toast('No text found on this page'); p._tr = 'done'; return; }
      setStat('Translating page…'); const groups = new Map(); regions.forEach((r, i) => { const l = r.lang || detectLang(r.text, chLang()); (groups.get(l) || groups.set(l, []).get(l)).push(i); });
      const out = new Array(regions.length); let prov = '';
      for (const [l, idx] of groups) { const r = await tr().translate(idx.map(i => regions[i].text), { source: l }); idx.forEach((i, k) => { out[i] = r.texts[k]; }); prov = r.provider; }
      p._pairs = regions.map((r, i) => [r.text, out[i]]);
      p._inner.querySelectorAll('.tbx').forEach(n => n.remove());
      regions.forEach((r, i) => { const b = el('div', 'tbx', out[i]); Object.assign(b.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%', background: r.bg || '#fff', color: lumOf(r.bg || '#fff') > 140 ? '#101018' : '#f5f5f5' }); b.setAttribute('lang', prefs.target); p._inner.append(b); });
      p._tr = 'done'; requestAnimationFrame(() => p._inner.querySelectorAll('.tbx').forEach(refit)); setStat(''); if (p === curEl) { renderPanel(); toast('Page translated (' + (prov === 'none' ? 'same language' : prov) + ')'); }
    } catch (e) { p._tr = null; setStat(''); toast(String(e.message).slice(0, 150)); if (/Translation unavailable/.test(e.message)) { trOn = false; updateChrome(); } }
  }
  const lumOf = c => { const m = /^rgb/i.test(String(c)) ? String(c).match(/\d+/g) : null; if (m && m.length >= 3) return +m[0] * .3 + +m[1] * .59 + +m[2] * .11; const h = String(c).replace('#', ''); const v = h.length === 3 ? h.split('').map(x => x + x).join('') : h; return parseInt(v.slice(0, 2), 16) * .3 + parseInt(v.slice(2, 4), 16) * .59 + parseInt(v.slice(4, 6), 16) * .11; };

  // ---------- navigation ----------
  function step(d) {
    if (book.kind === 'images' && prefs.mode === 'scroll') { stage.scrollBy({ top: d * stage.clientHeight * .85, behavior: reduced() ? 'auto' : 'smooth' }); return; }
    if (book.kind === 'text' && prefs.textLayout === 'scroll') { stage.scrollBy({ top: d * stage.clientHeight * .85, behavior: reduced() ? 'auto' : 'smooth' }); return; }
    const n = count(), t = pg + d;
    if (t < 0) { if (ch > 0) gotoChapter(ch - 1, 'last'); return; }
    if (t >= n) { if (ch < book.chapters.length - 1) gotoChapter(ch + 1); else toast('End of ' + work.title); return; }
    if (book.kind === 'images') { if (curEl && curEl._z.s > 1.02) { curEl._z = { s: 1, x: 0, y: 0 }; curEl._inner.style.transform = ''; } showPage(t, d); } else textGo(t);
  }
  async function gotoChapter(i, where) {
    if (i < 0 || i >= book.chapters.length) return; ch = i; pg = 0; ratio = 0; textState = null; token++; busy = false; if (manualTr === null) trOn = prefs.autoTranslate && differs(); else if (manualTr && !differs()) trOn = false; else trOn = manualTr;
    if (book.kind === 'images') { if (where === 'last') pg = book.pageCount(ch) - 1; render(); } else { if (where === 'last') ratio = .999; await buildText(); updateChrome(); persist(); }
    renderPanel(); if (!reduced() && book.kind === 'text') { stage?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); }
  }
  function jumpTo(p) { if (book.kind === 'images') { if (prefs.mode === 'scroll') { stage.querySelectorAll('.sp')[p]?.scrollIntoView({ block: 'start' }); } else showPage(clamp(p, 0, count() - 1), p > pg ? 1 : -1); } else if (prefs.textLayout === 'pages') textGo(p); }
  function render() { if (book.kind === 'embed') return; if (book.kind === 'images') { prefs.mode === 'scroll' ? buildScroll() : buildPaged(); updateChrome(); } else buildText(); }

  // ---------- ui chrome ----------
  function toggleUi() { root.classList.toggle('ui-off'); }
  function wakeUi() { if (!root.classList.contains('ui-off')) return; root.classList.remove('ui-off'); }
  function openPanel(tab) { if (tab) ui = tab; panel.classList.add('open'); renderPanel(); }
  const closePanel = () => { panel.classList.remove('open'); if (!root.hidden && book?.kind !== 'embed') body.focus(); };
  function seg(opts, cur, fn) { const s = el('div', 'seg'); opts.forEach(([v, l]) => { const b = el('button', null, l); b.type = 'button'; b.setAttribute('aria-pressed', String(cur === v)); b.onclick = () => fn(v); s.append(b); }); return s; }
  function row(label, ctrl) { const l = el('label'); l.append(el('span', null, label), ctrl); return l; }
  function range(min, max, step, val, fn) { const r = el('input'); r.type = 'range'; Object.assign(r, { min, max, step, value: val }); r.oninput = () => fn(+r.value); return r; }
  function sel(opts, cur, fn) { const s = el('select'); opts.forEach(([v, l]) => { const o = el('option', null, l); o.value = v; o.selected = v === cur; s.append(o); }); s.onchange = () => fn(s.value); return s; }
  function renderPanel() {
    panel.querySelectorAll('.ptabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === ui))); pbody.textContent = '';
    if (ui === 'chap') {
      book.chapters.forEach((c, i) => { const b = el('button', 'item', c.title); b.type = 'button'; if (i === ch) b.setAttribute('aria-current', 'true'); b.onclick = () => { gotoChapter(i); closePanel(); }; pbody.append(b); });
    } else if (ui === 'bm') {
      const add = el('button', 'btn sm', '＋ Bookmark this page'); add.onclick = addBookmark; pbody.append(add);
      const list = store.bookmarks(work.id).sort((a, b) => a.chapter - b.chapter || a.page - b.page); if (!list.length) pbody.append(el('p', null, 'No bookmarks yet. Your reading position is always saved automatically.'));
      list.forEach(m => { const w = el('div', 'item'); const b = el('button', 'item', `${book.chapters[m.chapter]?.title || 'Chapter ' + (m.chapter + 1)} · p.${m.page + 1}${m.note ? ' — ' + m.note : ''}`); b.style.border = '0'; b.onclick = async () => { ch = m.chapter; pg = m.page; ratio = m.ratio || 0; token++; busy = false; textState = null; render(); if (book.kind === 'text') await buildText(); closePanel(); }; const x = el('button', 'ib', '🗑'); x.setAttribute('aria-label', 'Delete bookmark'); x.onclick = () => { store.removeBookmark(m.id); renderPanel(); updateChrome(); }; w.append(b, x); pbody.append(w); });
    } else if (ui === 'disp') {
      pbody.append(el('h4', null, 'Light & dim'));
      pbody.append(seg([['auto', 'Auto'], ['light', 'Light'], ['sepia', 'Sepia'], ['dim', 'Dim'], ['night', 'Night']], prefs.theme, v => { savePrefs({ theme: v }); applyTheme(); renderPanel(); }));
      pbody.append(row('Brightness', range(20, 100, 1, prefs.brightness, v => { savePrefs({ brightness: v }); applyTheme(); })));
      pbody.append(row('Warm (less blue)', range(0, 100, 1, prefs.warmth, v => { savePrefs({ warmth: v }); applyTheme(); })));
      if (book.kind === 'images') {
        pbody.append(el('h4', null, 'Layout'));
        pbody.append(seg([['page', 'Paged'], ['scroll', 'Vertical strip']], prefs.mode, v => { savePrefs({ mode: v }); token++; busy = false; render(); renderPanel(); }));
        if (prefs.mode === 'page') {
          pbody.append(row('Direction', seg([['ltr', 'Left→right'], ['rtl', 'Right→left (manga)']], prefs.dir, v => { savePrefs({ dir: v }); render(); renderPanel(); })));
          pbody.append(row('Fit', sel([['contain', 'Whole page'], ['width', 'Fit width'], ['original', 'Original size']], prefs.fit, v => { savePrefs({ fit: v }); render(); })));
          pbody.append(row('Transition', sel([['slide', 'Slide'], ['fade', 'Fade'], ['flip', 'Page flip'], ['none', 'None']], prefs.transition, v => savePrefs({ transition: v }))));
        } else pbody.append(row('Strip width', range(480, 1400, 20, prefs.strip, v => { savePrefs({ strip: v }); stage.querySelector('.strip')?.style.setProperty('--strip', v + 'px'); })));
        const info = el('p', null, curEl?._img?.naturalWidth ? `HD check: this page is ${curEl._img.naturalWidth} × ${curEl._img.naturalHeight}px${curEl._vector ? ' (vector, sharp at any size)' : ' (shown at native resolution, never upscaled past 1.6×)'}.` : ''); info.style.opacity = .75; pbody.append(info);
      } else {
        pbody.append(el('h4', null, 'Text'));
        pbody.append(row('Layout', seg([['pages', 'Pages'], ['scroll', 'Scroll']], prefs.textLayout, v => { savePrefs({ textLayout: v }); buildText(); renderPanel(); })));
        pbody.append(row('Size', range(14, 34, 1, prefs.fontSize, v => { savePrefs({ fontSize: v }); stage.style.setProperty('--tx-size', v + 'px'); layoutText(); })));
        pbody.append(row('Line spacing', range(1.3, 2.2, .05, prefs.lineHeight, v => { savePrefs({ lineHeight: v }); stage.style.setProperty('--tx-lh', v); layoutText(); })));
        pbody.append(row('Column width', range(420, 900, 20, prefs.width, v => { savePrefs({ width: v }); stage.style.setProperty('--tx-w', v + 'px'); layoutText(); })));
        pbody.append(row('Font', seg([['serif', 'Serif'], ['sans', 'Easy-read sans']], prefs.font, v => { savePrefs({ font: v }); stage.className = stage.className.replace(/\b(serif|sans)\b/, v); layoutText(); renderPanel(); })));
      }
    } else {
      pbody.append(el('h4', null, 'Auto-translate'));
      const c = el('label'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = prefs.autoTranslate; cb.onchange = () => { savePrefs({ autoTranslate: cb.checked }); }; c.append(cb, el('span', null, 'Translate automatically when the page language differs from mine')); c.style.justifyContent = 'flex-start'; pbody.append(c);
      pbody.append(row('Translate to', sel(LANGS, prefs.target, v => { savePrefs({ target: v }); translator = null; if (trOn) { token++; busy = false; textState = null; render(); } })));
      if (book.kind === 'text') pbody.append(row('Show', seg([['translated', 'Translated'], ['bilingual', 'Both'], ['original', 'Original']], prefs.transView, v => { savePrefs({ transView: v }); if (textState) { textState.t.dataset.tv = v; layoutText(); } renderPanel(); })));
      const now = el('button', 'btn sm', trOn ? 'Turn translation off' : 'Translate now'); now.onclick = () => toggleTranslate(); pbody.append(now);
      pbody.append(el('h4', null, 'Detected'));
      pbody.append(el('p', null, `This section: ${LANGS.find(l => l[0] === chLang().slice(0, 2))?.[1] || chLang()}. ${differs() ? 'Differs from your language.' : 'Already in your language.'}`));
      if (curEl?._pairs) { pbody.append(el('h4', null, 'This page (original → translation)')); curEl._pairs.forEach(([a, b]) => { const d = el('div'); d.style.margin = '.5rem 0'; const o = el('div', null, a); o.style.opacity = .7; d.append(o, el('div', null, '→ ' + b)); pbody.append(d); }); }
      const note = el('p', null, 'Provider order: ' + prefs.order.join(' → ') + (translator?.provider ? ` · last used: ${translator.provider}` : '') + '. Comic text without a text layer is read with OCR, so results vary with print quality.'); note.style.opacity = .7; note.style.fontSize = '.75rem'; pbody.append(note);
    }
  }
  function addBookmark() { const ex = store.bookmarks(work.id).find(m => m.chapter === ch && m.page === pg); if (ex) { store.removeBookmark(ex.id); toast('Bookmark removed'); } else { store.addBookmark({ work: work.id, chapter: ch, page: pg, ratio, label: book.chapters[ch]?.title }); toast('Bookmarked page ' + (pg + 1)); } updateChrome(); if (ui === 'bm') renderPanel(); }
  function toggleTranslate() {
    if (!differs() && !trOn) { toast('This section is already in ' + (LANGS.find(l => l[0] === prefs.target)?.[1] || prefs.target) + '. Change the target language in the Translate tab.'); return; }
    trOn = !trOn; manualTr = trOn; updateChrome();
    if (book.kind === 'images') { if (prefs.mode === 'page') { if (trOn) translatePage(curEl); else curEl?.classList.add('tr-off'); if (trOn) curEl?.classList.remove('tr-off'); } else stage.querySelectorAll('.sp').forEach(s => { if (trOn) { s.classList.remove('tr-off'); if (s._on) translatePage(s); } else s.classList.add('tr-off'); }); }
    else if (trOn) { textState.t.dataset.tv = prefs.transView === 'original' ? 'translated' : prefs.transView; translateChapter(token); } else { textState.t.dataset.tv = 'original'; layoutText(); }
    renderPanel();
  }

  // ---------- keyboard / events ----------
  function onKey(e) {
    if (root.hidden || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.key !== 'Escape') return; wakeUi();
    const rtl = prefs.dir === 'rtl' && book.kind === 'images' && prefs.mode === 'page', k = e.key;
    if (k === 'ArrowRight') step(rtl ? -1 : 1); else if (k === 'ArrowLeft') step(rtl ? 1 : -1); else if (k === 'PageDown' || k === ' ') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } else if (k === 'PageUp') step(-1);
    else if (k === 'ArrowDown' && book.kind === 'images' && prefs.mode === 'page') step(1); else if (k === 'ArrowUp' && book.kind === 'images' && prefs.mode === 'page') step(-1);
    else if (k === 'Home') jumpTo(0); else if (k === 'End') jumpTo(count() - 1); else if (k === ']') gotoChapter(ch + 1); else if (k === '[') gotoChapter(ch - 1);
    else if (k === 't' || k === 'T') toggleTranslate(); else if (k === 'd' || k === 'D') cycleTheme(); else if (k === 'b' || k === 'B') addBookmark(); else if (k === 'c' || k === 'C') (panel.classList.contains('open') ? closePanel() : openPanel('chap')); else if (k === 'f' || k === 'F') fullscreen();
    else if (k === 'Escape') { if (panel.classList.contains('open')) closePanel(); else close(); }
  }
  const fullscreen = () => { try { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.(); } catch { /* optional */ } };
  let bound = false;
  function bind() {
    if (bound) return; bound = true; document.addEventListener('keydown', onKey);
    $('#rClose').onclick = () => close(); $('#rTr').onclick = toggleTranslate; $('#rBm').onclick = addBookmark; $('#rTheme').onclick = cycleTheme; $('#rFull').onclick = fullscreen; $('#rChap').onclick = () => panel.classList.contains('open') ? closePanel() : openPanel('chap');
    $('#rPrev').onclick = () => step(-1); $('#rNext').onclick = () => step(1);
    $('#rSlide').oninput = e => { const v = +e.target.value; if ((book.kind === 'images' && prefs.mode === 'scroll') || (book.kind === 'text' && prefs.textLayout === 'scroll')) { stage.scrollTop = v / 1000 * (stage.scrollHeight - stage.clientHeight); } else jumpTo(v - 1); };
    panel.querySelectorAll('.ptabs button').forEach(b => b.onclick = () => { ui = b.dataset.t; renderPanel(); });
    root.addEventListener('pointermove', () => { wakeUi(); clearTimeout(hideT); if (!panel.classList.contains('open')) hideT = setTimeout(() => { if (!root.hidden && !panel.classList.contains('open') && book?.kind !== 'embed') root.classList.add('ui-off'); }, 3500); });
    new ResizeObserver(() => { if (root.hidden) return; if (book.kind === 'images' && prefs.mode === 'page') curEl && fitImage(curEl); else if (book.kind === 'text') layoutText(); }).observe(body);
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  }

  // ---------- open / close ----------
  async function open(w, b, { chapter, page, ratio: r, onClose } = {}) {
    bind(); work = w; book = b; prefs = store.prefs(); closeCb = onClose; busy = false; token++;
    const saved = store.progress(w.id); ch = clamp(chapter ?? saved?.chapter ?? 0, 0, b.chapters.length - 1); pg = page ?? (chapter != null ? 0 : saved?.page ?? 0); ratio = r ?? (chapter != null ? 0 : saved?.ratio ?? 0);
    if (b.kind === 'images' && saved?.mode && chapter == null) prefs.mode = saved.mode;
    if (b.dir) prefs.dir = b.dir; else if (b.kind === 'images' && w.kind === 'manga' && !store.prefs().dirSet) prefs.dir = 'rtl';
    manualTr = null; trOn = prefs.autoTranslate && differs(); root.hidden = false; root.classList.remove('ui-off'); document.body.dataset.view = 'reader'; document.documentElement.style.overflow = 'hidden'; window.__scholi?.setPaused?.(true);
    applyTheme(); closePanel(); setStat('');
    if (b.kind === 'embed') { body.textContent = ''; const f = el('iframe', 'embed'); f.src = b.embedUrl; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-forms'); f.title = w.title; f.allow = 'fullscreen'; body.append(f); $('#rTitle').textContent = w.title; $('#rSlide').disabled = true; $('#rCount').textContent = 'Internet Archive viewer'; root.classList.remove('ui-off'); }
    else { $('#rSlide').disabled = false; render(); }
    updateChrome(); renderPanel(); (b.kind === 'embed' ? $('#rClose') : body).focus();
    if (trOn && b.kind !== 'embed') toast('Auto-translating to ' + (LANGS.find(l => l[0] === prefs.target)?.[1] || prefs.target));
  }
  function close() {
    if (root.hidden) return; clearTimeout(saveT); if (book && work && book.kind !== 'embed') { const n = count(); store.saveProgress(work.id, { chapter: ch, page: pg, ratio: book.kind === 'images' && prefs.mode === 'page' ? (n > 1 ? pg / (n - 1) : 0) : ratio, mode: prefs.mode, title: work.title, cover: work.coverUrl }); }
    root.hidden = true; body.textContent = ''; cleanup.forEach(f => f()); cleanup = []; book?.dispose?.(); closePanel(); delete document.body.dataset.view; document.documentElement.style.overflow = ''; window.__scholi?.setPaused?.(false); document.fullscreenElement && document.exitFullscreen?.().catch(() => {}); $('#dimmer').style.opacity = '0'; $('#warm').style.opacity = '0'; closeCb?.();
  }
  return { open, close, get isOpen() { return !root.hidden; }, _debug: () => ({ ch, pg, ratio, trOn, prefs, count: book ? count() : 0 }) };
}
