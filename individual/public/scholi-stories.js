/* Stories shelf: a modern, cover-first row of manga, manhwa, manhua and webtoon titles on the homepage.
   Cards open the official site in a new tab. Reading place (chapters read, saved) stays on this device. */
(() => {
  'use strict';
  const stage = document.getElementById('stage');
  if (!stage || document.getElementById('storyShelf')) return;

  const PALETTE = [['#ff7a59', '#ffb347', 0], ['#7c5cff', '#3ec6ff', 0], ['#00c2a8', '#0b7a75', 0], ['#ff4d8d', '#8f3bff', 0], ['#ffd966', '#f2b705', 1], ['#4c83ff', '#1a49a8', 0]];
  const CATEGORIES = [['for-you', 'For you'], ['manga', 'Manga'], ['manhwa', 'Manhwa'], ['manhua', 'Manhua'], ['webtoon', 'Webtoon']];

  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

  const root = el('section'); root.id = 'storyShelf'; root.setAttribute('aria-labelledby', 'ssTitle');
  const head = el('div', 'ss-head');
  const titles = el('div');
  const h2 = el('h2', '', 'Stories to read next'); h2.id = 'ssTitle';
  titles.append(h2, el('p', 'ss-sub', 'Manga, manhwa, manhua and webtoons. Turn the shelf, then tap the front cover to read on the official site.'));
  const chips = el('div', 'ss-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Story categories');
  const browse = el('button', 'ss-chip ss-browse', 'Browse all stories'); browse.type = 'button';
  head.append(titles, chips, browse);
  const live = el('p', 'ss-note'); live.setAttribute('role', 'status');
  const row = el('div', 'ss-row'); row.setAttribute('aria-label', 'Story covers');
  const note = el('p', 'ss-note', 'Reading links open the exact chapter on the publisher\u2019s own site in a new tab. Cover images come from AniList. Your reading place is kept on this device only.');
  root.append(head, row, note, live);
  stage.appendChild(root);

  let core = null, chMod = null, catalog = [], progress = {}, category = 'for-you';

  const save = () => { try { localStorage.setItem(core.PROGRESS_KEY, JSON.stringify(progress)); return true; } catch { return false; } };
  const load = () => { try { return core.cleanProgress(JSON.parse(localStorage.getItem(core.PROGRESS_KEY) || '{}')); } catch { return {}; } };

  function paint(card, rec) {
    const s = core.stateOf(progress, rec);
    card.out.textContent = s.read ? 'Ch ' + s.read : 'Ch 0';
    card.minus.disabled = s.read === 0;
    card.plus.disabled = !!rec.chapters && s.read >= rec.chapters;
    card.fill.style.width = (s.percent == null ? 0 : s.percent) + '%';
    card.bar.hidden = s.percent == null;
    card.read.textContent = s.read === 0 ? 'Not started' : rec.chapters ? 'Read ' + s.read + ' · ' + s.left + ' left' : 'Read ' + s.read + (s.read === 1 ? ' chapter' : ' chapters');
    card.saveBtn.setAttribute('aria-pressed', String(s.saved));
    card.saveBtn.textContent = s.saved ? 'Saved' : 'Save';
    card.go.href = core.nextLink(rec, s.read);
    card.go.textContent = s.finished ? 'Read again' : s.read ? 'Continue · ch ' + (s.read + 1) : 'Start reading';
    // direct chapter: once the official chapter list is known, the button opens the exact chapter on the publisher's site
    if (card.chapters && card.chapters.length && chMod) {
      const hit = chMod.pickNext(card.chapters, s.read), last = card.chapters[card.chapters.length - 1], c = hit || last;
      card.go.href = c.url;
      card.go.textContent = (hit ? (s.read ? 'Continue · ch ' : 'Read chapter ') : 'Latest · ch ') + chMod.fmtN(c.n) + ' · ' + c.site;
    }
    const arrow = el('span', '', ' ↗'); arrow.setAttribute('aria-hidden', 'true'); card.go.append(arrow);
  }

  // official chapter links (publisher sites only) from /api/read/chapters; failures just leave the title-page link in place
  async function loadChapters(rec) {
    try {
      chMod = chMod || await import('/scholi-chapters.mjs');
      const al = /^anilist-(\d+)$/.exec(rec.id);
      const r = await chMod.getChapters({ anilist: al ? al[1] : '', title: rec.title, author: rec.author });
      return r && r.chapters;
    } catch { return null; }
  }

  function buildCover(rec) {
    const [c1, c2, dark] = PALETTE[hash(rec.id) % PALETTE.length];
    const cover = el('a', 'ss-cover'); cover.href = rec.url; cover.target = '_blank'; cover.rel = 'noopener noreferrer';
    cover.style.setProperty('--c1', c1); cover.style.setProperty('--c2', c2);
    cover.setAttribute('aria-label', 'Open ' + rec.title + ' on ' + (rec.platform || 'the official site') + ' (opens in a new tab)');
    const art = el('span', 'ss-art' + (dark ? ' dark' : '')); art.dataset.ch = Array.from(rec.title)[0].toUpperCase(); art.append(el('b', '', rec.title));
    cover.append(art);
    if (rec.cover) {
      const img = el('img'); img.src = rec.cover; img.alt = rec.title + ' cover'; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      if (rec.coverCredit) cover.title = rec.coverCredit;
      img.addEventListener('error', () => img.remove(), { once: true });
      cover.append(img);
    }
    cover.append(el('span', 'ss-badge', core.FORMAT_LABEL[rec.formats[0]]));
    return cover;
  }

  function buildCard(rec, opts = {}) {
    const card = el('article', 'ss-card' + (opts.noCover ? ' ss-panelcard' : ''));
    const cover = opts.noCover ? null : buildCover(rec);

    const by = [rec.author, rec.platform].filter(Boolean).join(' · ');
    const meta = [rec.ageRating, rec.chapters ? rec.chapters + ' chapters' + (rec.chaptersAsOf ? ' (as of ' + rec.chaptersAsOf + ')' : '') : ''].filter(Boolean).join(' · ');
    const bar = el('div', 'ss-bar'); const fill = el('i'); bar.append(fill);
    const read = el('p', 'ss-read');
    const ctl = el('div', 'ss-ctl');
    const minus = el('button', 'ss-step', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'One chapter less for ' + rec.title);
    const out = el('output', 'ss-read'); out.setAttribute('aria-live', 'polite');
    const plus = el('button', 'ss-step', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Mark the next chapter of ' + rec.title + ' as read');
    const saveBtn = el('button', 'ss-save'); saveBtn.type = 'button'; saveBtn.setAttribute('aria-label', 'Save ' + rec.title + ' to my list');
    ctl.append(minus, out, plus, saveBtn);
    const go = el('a', 'ss-go'); go.target = '_blank'; go.rel = 'noopener noreferrer';
    if (cover) card.append(cover);
    card.append(el('h3', 'ss-title', rec.title));
    if (by) card.append(el('p', 'ss-by', by));
    if (meta) card.append(el('p', 'ss-meta', meta));
    if (rec.pitch && opts.noCover) { const why = el('p', 'ss-pitch'); why.title = rec.pitch; why.append(el('b', '', 'Why read it · '), document.createTextNode(rec.pitch)); card.append(why); }
    card.append(bar, read, ctl, go);

    const parts = { out, minus, plus, fill, bar, read, saveBtn, go };
    const apply = (next) => { progress = next; if (!save()) live.textContent = 'Your place could not be saved on this device.'; paint(parts, rec); };
    minus.onclick = () => apply(core.setRead(progress, rec, core.stateOf(progress, rec).read - 1));
    plus.onclick = () => apply(core.setRead(progress, rec, core.stateOf(progress, rec).read + 1));
    saveBtn.onclick = () => apply(core.toggleSaved(progress, rec));
    paint(parts, rec);
    if (opts.noCover) loadChapters(rec).then((list) => { if (list && list.length) { parts.chapters = list; paint(parts, rec); } });
    return card;
  }

  browse.onclick = async () => {
    try {
      const [D, ui] = await Promise.all([import('/scholi-stories-discover-core.mjs'), import('/scholi-stories-discover.mjs')]);
      ui.openDiscover({ core, D, getProgress: () => progress, setProgress: (next) => { progress = next; if (!save()) live.textContent = 'Your place could not be saved on this device.'; }, onClose: () => render() });
    } catch { live.textContent = 'Browse all is unavailable right now.'; }
  };

  // ---------- 3D shelf ----------
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let shown = [], at = 0, angle = 0, target = 0, held = false, drag = null, seen = true, lastAuto = performance.now(), looping = false;
  const stage3 = el('div', 'ss3-stage'); stage3.tabIndex = 0; stage3.setAttribute('role', 'group'); stage3.setAttribute('aria-roledescription', 'carousel'); stage3.setAttribute('aria-label', 'Story covers. Use the left and right arrow keys to turn the shelf.');
  const dust = el('div', 'ss3-dust'); dust.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 18; i++) { const d = el('i'); d.style.cssText = '--x:' + ((i * 37) % 100) + '%;--s:' + ((2 + (i * 7) % 5) / 2) + 'px;--d:' + (6 + (i * 5) % 9) + 's;--o:-' + ((i * 3) % 11) + 's;--a:' + (0.25 + ((i * 13) % 6) / 10); dust.append(d); }
  const floor = el('div', 'ss3-floor'); floor.setAttribute('aria-hidden', 'true');
  floor.innerHTML = '<svg viewBox="0 0 400 120" preserveAspectRatio="none"><ellipse class="r1" cx="200" cy="60" rx="190" ry="48"/><ellipse class="r2" cx="200" cy="60" rx="130" ry="30"/></svg>';
  const scene = el('div', 'ss3-scene'), ring = el('div', 'ss3-ring'); scene.append(ring);
  const nav = el('div', 'ss3-nav'), prev = el('button', 'ss3-btn', '‹'), nextB = el('button', 'ss3-btn', '›'), count = el('span', 'ss3-count');
  prev.type = nextB.type = 'button'; prev.setAttribute('aria-label', 'Previous story'); nextB.setAttribute('aria-label', 'Next story'); count.setAttribute('aria-live', 'polite');
  nav.append(prev, count, nextB);
  stage3.append(dust, floor, scene, nav);
  const panel = el('div', 'ss3-panel'); panel.setAttribute('aria-label', 'Selected story');
  const step = () => 1; // one book per unit; 'angle' is minus the (fractional) index in front

  function drawPanel() { panel.replaceChildren(); if (shown[at]) { const c = buildCard(shown[at], { noCover: true }); panel.append(c); } }
  function place() {
    const n = shown.length; const pos = -angle / step(); const f = n ? ((Math.round(pos) % n) + n) % n : 0;
    [...ring.children].forEach((b, i) => {
      let d = i - pos; d = d - n * Math.round(d / n); const a = Math.abs(d);
      b.style.transform = 'translateX(' + (d * 64) + '%) translateZ(' + (-a * 120) + 'px) rotateY(' + (Math.max(-1, Math.min(1, -d)) * 42) + 'deg)';
      b.style.opacity = a > 3 ? 0 : String(Math.max(0, 1 - a * 0.2)); b.style.zIndex = String(20 - Math.round(a)); b.style.pointerEvents = a > 3 ? 'none' : '';
      const front = i === f; b.classList.toggle('front', front); const c = b.firstChild; if (c) c.tabIndex = front ? 0 : -1;
    });
    count.textContent = n ? (f + 1) + ' / ' + n : '';
    if (f !== at) { at = f; drawPanel(); }
  }
  function go(i) { const n = shown.length; if (!n) return; let d = i - at; if (d > n / 2) d -= n; if (d < -n / 2) d += n; target = Math.round(angle / step()) * step() - d * step(); lastAuto = performance.now(); if (still.matches) { angle = target; place(); } }
  const move = (d) => go((at + d + shown.length) % shown.length);
  prev.onclick = () => move(-1); nextB.onclick = () => move(1);
  stage3.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); move(1); } });
  root.addEventListener('pointerenter', () => { held = true; }); root.addEventListener('pointerleave', () => { held = false; });
  root.addEventListener('focusin', () => { held = true; }); root.addEventListener('focusout', () => { held = false; });
  scene.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, a: angle, moved: false }; });
  window.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) { drag.moved = true; stage3.classList.add('dragging'); } if (drag.moved) { angle = drag.a + dx * 0.012; target = angle; place(); } });
  const endDrag = () => { if (!drag) return; if (drag.moved) target = Math.round(angle / step()) * step(); stage3.classList.remove('dragging'); setTimeout(() => { drag = null; }, 0); };
  window.addEventListener('pointerup', endDrag); window.addEventListener('pointercancel', endDrag);
  stage3.addEventListener('pointermove', (e) => { if (still.matches) return; const r = stage3.getBoundingClientRect(); stage3.style.setProperty('--tx', (((e.clientX - r.left) / r.width) - 0.5).toFixed(3)); });
  stage3.addEventListener('pointerleave', () => stage3.style.setProperty('--tx', 0));
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { seen = es.some((x) => x.isIntersecting); }).observe(root);
  // while the interactive part of the shelf is on screen, the sitewide floating shortcuts step aside (CSS decides on which screens)
  if ('IntersectionObserver' in window) {
    const live = new Set();
    const io2 = new IntersectionObserver((es) => { for (const e of es) (e.isIntersecting ? live.add(e.target) : live.delete(e.target)); document.body.classList.toggle('ss-in-view', live.size > 0 && !document.body.classList.contains('chatting')); });
    io2.observe(stage3); io2.observe(panel);
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (!seen || document.hidden || !shown.length) return;
    const quiet = still.matches || document.body.classList.contains('chatting');
    root.classList.toggle('ss3-still', quiet);
    if (!quiet && !held && !drag && t - lastAuto > 5200) { target -= step(); lastAuto = t; }
    if (!(drag && drag.moved) && Math.abs(target - angle) > 0.02) { angle += (target - angle) * 0.085; place(); }
  }

  function buildRing() {
    ring.replaceChildren();
    shown.forEach((rec, i) => {
      const book = el('div', 'ss3-book');
      const cover = buildCover(rec);
      cover.addEventListener('click', (e) => { if (drag && drag.moved) { e.preventDefault(); return; } if (!book.classList.contains('front')) { e.preventDefault(); go(i); } });
      const shine = el('span', 'ss3-shine'); shine.setAttribute('aria-hidden', 'true');
      book.append(cover, shine); ring.append(book);
    });
    at = Math.min(at, Math.max(shown.length - 1, 0)); angle = target = -at * step();
  }

  // ---------- cover photos (same AniList source as "Browse all stories") ----------
  const COVER_KEY = 'scholi_stories_covers_v1', COVER_TTL = 14 * 864e5;
  const norm = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const readCovers = () => { try { const v = JSON.parse(localStorage.getItem(COVER_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
  const writeCovers = (v) => { try { localStorage.setItem(COVER_KEY, JSON.stringify(v)); } catch { /* optional */ } };
  const okCover = (u) => typeof u === 'string' && /^https:\/\/[a-z0-9.-]*anilist\.co\//i.test(u);
  let coversStarted = false;
  async function loadCovers() {
    if (coversStarted) return; coversStarted = true;
    const need = catalog.filter((r) => !r.cover);
    if (!need.length) return;
    const cache = readCovers(), now = Date.now(); let changed = false, fresh = false;
    for (const r of need) { const c = cache[r.id]; if (c && okCover(c.u) && now - c.at < COVER_TTL) { r.cover = c.u; r.coverCredit = 'Cover: AniList'; changed = true; } }
    if (changed) { buildRing(); place(); drawPanel(); }
    const todo = need.filter((r) => !r.cover && !(cache[r.id] && now - cache[r.id].at < 864e5 && !cache[r.id].u));
    if (!todo.length) return;
    let D; try { D = await import('/scholi-stories-discover-core.mjs'); } catch { return; }
    const queue = todo.slice(); let stop = false;
    const worker = async () => {
      while (queue.length && !stop) {
        const r = queue.shift();
        try {
          const res = await D.searchMedia({ search: r.title, format: r.formats.includes('manhwa') || r.formats.includes('webtoon') ? 'manhwa' : r.formats.includes('manhua') ? 'manhua' : 'manga' });
          const want = norm(r.title);
          const hit = res.items.find((i) => norm(i.title) === want) || res.items.find((i) => { const t = norm(i.title); return t && want.length > 3 && (t.startsWith(want) || want.startsWith(t)); });
          if (hit && okCover(hit.cover)) { r.cover = hit.cover; r.coverCredit = 'Cover: AniList'; cache[r.id] = { u: hit.cover, at: Date.now() }; fresh = true; }
          else { cache[r.id] = { u: null, at: Date.now() }; fresh = true; }
        } catch (e) { if (e && e.message === 'rate') stop = true; }
      }
    };
    await Promise.all([worker(), worker()]);
    if (fresh) writeCovers(cache);
    if (todo.some((r) => r.cover) && !(drag && drag.moved)) { buildRing(); place(); drawPanel(); }
  }

  function render() {
    chips.replaceChildren();
    for (const [key, label] of CATEGORIES) {
      const b = el('button', 'ss-chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(key === category));
      b.onclick = () => { category = key; at = 0; render(); const again = [...chips.children].find((c) => c.textContent === label); if (again) again.focus(); };
      chips.append(b);
    }
    row.replaceChildren(); row.classList.remove('ss3d');
    shown = core.arrange(catalog.filter((r) => category === 'for-you' || r.formats.includes(category)), progress);
    if (!shown.length) {
      row.append(el('p', 'ss-empty', 'No stories in this group yet. The librarian adds titles here after checking the official site.'));
      return;
    }
    row.classList.add('ss3d'); row.append(stage3, panel);
    buildRing(); place(); drawPanel();
    if (!looping) { looping = true; requestAnimationFrame(frame); }
  }

  window.addEventListener('storage', (e) => { if (core && e.key === core.PROGRESS_KEY) { progress = load(); render(); } });

  Promise.all([import('/scholi-stories-core.mjs'), fetch('/stories.json', { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('catalog'); return r.json(); })])
    .then(([mod, data]) => { core = mod; catalog = core.cleanCatalog(data); progress = load(); render(); loadCovers(); })
    .catch(() => { row.replaceChildren(el('p', 'ss-empty', 'Story recommendations are temporarily unavailable.')); });
})();
