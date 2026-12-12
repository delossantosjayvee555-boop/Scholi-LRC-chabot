/* Top borrowers and Top 10 books on the homepage, plus a landing post for every book.
   No libraries and no external requests: the 3D book is CSS, the effects are CSS and one small canvas.
   Everything the librarian typed is added with textContent, never as HTML. */
(function () {
  'use strict';
  const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const safe = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const hueOf = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
  const nf = new Intl.NumberFormat('en-PH');

  const cardB = $('#tbBorrowers'), cardK = $('#tbBooks');
  if (!cardB && !cardK) return;
  let DATA = { grades: [], books: [], show: {} };

  /* ---------- covers ---------- */
  function genCover(title) {
    const g = el('div', 'gen'); g.style.setProperty('--gh', hueOf(title));
    const n = title.length; g.style.setProperty('--k', n <= 12 ? 1 : n <= 24 ? 0.8 : n <= 40 ? 0.64 : 0.5);
    g.appendChild(el('span', '', title)); return g;
  }
  function coverNode(book) {
    if (!book.cover) return genCover(book.title);
    const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false; img.src = book.cover;
    img.addEventListener('error', () => img.replaceWith(genCover(book.title)), { once: true });
    return img;
  }
  /** Average colour of the cover, as a hue, so the landing post takes the book's colours. Same-origin, so the canvas is not tainted. */
  function hueFromImage(img, done) {
    const go = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let sx = 0, sy = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, v = mx;
          if (sat < 0.2 || v < 0.15 || v > 0.97) continue;
          let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h = ((h * 60) + 360) % 360;
          const wt = sat * v; sx += Math.cos(h * Math.PI / 180) * wt; sy += Math.sin(h * Math.PI / 180) * wt; w += wt;
        }
        if (w > 0.5) done(Math.round((Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360));
      } catch (e) { /* keep the title-based hue */ }
    };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
  }

  /** A 3D book made only of CSS boxes. */
  function bookEl(book) {
    const b = el('div', 'bk'); b.style.setProperty('--hue', hueOf(book.title));
    const f = el('div', 'f'); f.appendChild(coverNode(book));
    const s = el('div', 's'); s.appendChild(el('span', '', book.title));
    b.append(f, el('div', 'k'), s, el('div', 'p'), el('div', 't'), el('div', 'u'));
    return b;
  }
  const thumb = (book, i, cls) => {
    const t = el('button', 'tb-thumb' + (cls ? ' ' + cls : '')); t.type = 'button'; t.dataset.i = i;
    t.setAttribute('aria-label', 'Number ' + book.rank + ': ' + book.title);
    t.appendChild(coverNode(book)); t.appendChild(el('i', '', String(book.rank))); return t;
  };

  /* ---------- top borrowers card ---------- */
  let gradeIdx = 0, tabTimer = 0, hoverB = false;
  function drawBorrowers() {
    if (!cardB) return;
    cardB.textContent = '';
    const h = el('h3'); h.id = 'tbBorH'; h.append(el('i', '', '🏆'), document.createTextNode(' Top borrowers'));
    if (DATA.period) h.appendChild(el('small', '', DATA.period)); cardB.appendChild(h);
    const grades = DATA.grades || [];
    if (!grades.length) { cardB.appendChild(el('p', 'tb-empty', 'Our most active readers will be shown here. Keep borrowing and reading!')); return; }
    const tabs = el('div', 'tb-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Grade level');
    const list = el('ol', 'tb-list'); list.id = 'tbBorList'; list.setAttribute('role', 'tabpanel');
    grades.forEach((g, i) => {
      const t = el('button', 'tb-tab', g.grade); t.type = 'button'; t.setAttribute('role', 'tab'); t.dataset.i = i; t.id = 'tbTab' + i;
      t.addEventListener('click', () => { select(i); stopTabs(); }); tabs.appendChild(t);
    });
    tabs.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const n = grades.length; select((gradeIdx + (e.key === 'ArrowRight' ? 1 : n - 1)) % n); $('#tbTab' + gradeIdx, cardB).focus(); stopTabs(); });
    cardB.append(tabs, list);
    function select(i) {
      gradeIdx = i; const g = grades[i], max = Math.max(1, ...g.borrowers.map((b) => b.count));
      tabs.querySelectorAll('.tb-tab').forEach((t, k) => { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); t.tabIndex = k === i ? 0 : -1; });
      list.setAttribute('aria-labelledby', 'tbTab' + i); list.textContent = '';
      g.borrowers.forEach((b, k) => {
        const li = el('li', 'tb-row'); li.dataset.r = b.rank; li.style.setProperty('--i', k); li.style.setProperty('--p', (b.count / max).toFixed(5));
        const who = el('div', 'tb-who'); who.append(el('b', '', b.name)); if (b.section) who.append(el('small', '', g.grade + ' · ' + b.section)); else who.append(el('small', '', g.grade));
        const track = el('div', 'tb-track'); track.setAttribute('aria-hidden', 'true'); track.append(el('div', 'tb-prism')); who.append(track);
        const num = el('div', 'tb-num', nf.format(b.count)); num.append(el('small', '', b.count === 1 ? 'book' : 'books'));
        li.append(el('span', 'tb-medal', String(b.rank)), who, num); list.appendChild(li);
      });
    }
    select(Math.min(gradeIdx, grades.length - 1));
    if (grades.length > 1 && !reduce()) {
      cardB.addEventListener('mouseenter', () => { hoverB = true; }); cardB.addEventListener('mouseleave', () => { hoverB = false; });
      cardB.addEventListener('focusin', () => { hoverB = true; }); cardB.addEventListener('focusout', () => { hoverB = false; });
      clearInterval(tabTimer);
      tabTimer = setInterval(() => { if (!document.hidden && !hoverB && !cardB.classList.contains('tb-paused')) select((gradeIdx + 1) % grades.length); }, 9000);
    }
    function stopTabs() { clearInterval(tabTimer); }
  }

  /* ---------- top 10 books card ---------- */
  let featIdx = 0, featTimer = 0;
  function drawBooks() {
    if (!cardK) return;
    cardK.textContent = '';
    const h = el('h3'); h.id = 'tbBookH'; h.append(el('i', '', '📚'), document.createTextNode(' Top 10 books')); if (DATA.period) h.appendChild(el('small', '', DATA.period)); cardK.appendChild(h);
    const books = DATA.books || [];
    if (!books.length) { cardK.appendChild(el('p', 'tb-empty', 'The most borrowed books of the year will appear here, each with its own page.')); return; }
    const stage = el('div', 'tb-books-stage'); stage.tabIndex = 0; stage.setAttribute('role', 'button');
    const feat = el('div', 'tb-feature'); feat.setAttribute('aria-hidden', 'true'); const sway = el('div', 'sway'); feat.appendChild(sway);
    const info = el('div', 'tb-feature-info'); stage.append(feat, info);
    const rail = el('ul', 'tb-rail'); books.forEach((b, i) => { const li = el('li'); li.appendChild(thumb(b, i)); rail.appendChild(li); });
    const open = el('button', 'tb-open', 'Open the book posts'); open.type = 'button';
    cardK.append(stage, rail, open);
    function show(i, animate) {
      featIdx = i; const b = books[i];
      sway.textContent = ''; sway.appendChild(bookEl(b));
      info.replaceChildren(el('span', 'rk', 'Number ' + b.rank), el('b', '', b.title), el('span', '', [b.author,b.category].filter(Boolean).join(' · ') || 'Most borrowed book'), el('em', '', 'Borrowed ' + nf.format(b.borrowed) + (b.borrowed === 1 ? ' time' : ' times')));
      info.style.animation = 'none'; void info.offsetWidth; info.style.animation = '';
      rail.querySelectorAll('.tb-thumb').forEach((t, k) => t.setAttribute('aria-current', k === i ? 'true' : 'false'));
      stage.setAttribute('aria-label', 'Open the page for number ' + b.rank + ': ' + b.title);
      if (animate && !reduce()) feat.animate([{ opacity: 0, transform: 'translateY(10px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.9,.2,1)' });
    }
    show(0, false);
    const openAt = (i, src) => Landing.open(i, src);
    stage.addEventListener('click', () => openAt(featIdx, feat));
    stage.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAt(featIdx, feat); } });
    rail.addEventListener('click', (e) => { const t = e.target.closest('.tb-thumb'); if (t) openAt(Number(t.dataset.i), t); });
    rail.addEventListener('mouseover', (e) => { const t = e.target.closest('.tb-thumb'); if (t && !reduce() && Number(t.dataset.i) !== featIdx) show(Number(t.dataset.i), true); });
    open.addEventListener('click', () => openAt(featIdx, feat));
    clearInterval(featTimer);
    if (books.length > 1 && !reduce()) featTimer = setInterval(() => { if (!document.hidden && !cardK.classList.contains('tb-paused') && !Landing.isOpen()) show((featIdx + 1) % books.length, true); }, 6500);
  }

  /* ---------- the landing post ---------- */
  const Landing = (function () {
    let ov, bg, blur, fx, fly, spin, stageEl, rankEl, info, strip, idx = 0, busy = false, lastFocus = null, raf = 0, particles = [], hue = 220, counterRaf = 0;
    const ry = { v: 0, x: 0, vy: 0, vx: 0, drag: false, lastX: 0, lastY: 0, still: 0 };

    function build() {
      if (ov) return;
      ov = el('div', 'tbl'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Top borrowed book');
      bg = el('div', 'tbl-bg'); blur = el('div', 'tbl-blur'); fx = document.createElement('canvas'); fx.className = 'tbl-fx';
      bg.append(blur, el('i', 'tbl-aurora a1'), el('i', 'tbl-aurora a2'), el('i', 'tbl-aurora a3'), el('div', 'tbl-grid'), fx, el('div', 'tbl-vig'));
      const x = el('button', 'tbl-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', close);
      const wrap = el('div', 'tbl-wrap'); stageEl = el('div', 'tbl-stage'); stageEl.setAttribute('aria-hidden', 'true');
      fly = el('div', 'tbl-fly'); spin = el('div', 'tbl-spin'); fly.appendChild(spin);
      rankEl = el('div', 'tbl-rank'); stageEl.append(el('div', 'tbl-halo'), el('div', 'tbl-floor'), fly, rankEl);
      info = el('article', 'tbl-info'); wrap.append(stageEl, info);
      const prev = el('button', 'tbl-nav p', '‹'), next = el('button', 'tbl-nav n', '›'); prev.type = next.type = 'button'; prev.setAttribute('aria-label', 'Previous book'); next.setAttribute('aria-label', 'Next book');
      prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
      strip = el('nav', 'tbl-strip'); strip.setAttribute('aria-label', 'All top 10 books');
      ov.append(bg, x, wrap, prev, next, strip); document.body.appendChild(ov);
      document.addEventListener('keydown', (e) => { if (ov.classList.contains('on')) onKey(e); }); /* works even when focus is on the book after a drag */
      strip.addEventListener('click', (e) => { const t = e.target.closest('.tb-thumb'); if (t) goTo(Number(t.dataset.i)); });
      /* drag to turn the book, with a little momentum */
      stageEl.addEventListener('pointerdown', (e) => { ry.drag = true; ry.lastX = e.clientX; ry.lastY = e.clientY; ry.vy = ry.vx = 0; stageEl.classList.add('drag'); clearTimeout(ry.still); try { stageEl.setPointerCapture(e.pointerId); } catch (x2) { /* ignore */ } });
      stageEl.addEventListener('pointermove', (e) => { if (!ry.drag) return; const dx = e.clientX - ry.lastX, dy = e.clientY - ry.lastY; ry.lastX = e.clientX; ry.lastY = e.clientY; ry.vy = dx * 0.5; ry.vx = -dy * 0.3; ry.v += ry.vy; ry.x = Math.max(-35, Math.min(35, ry.x + ry.vx)); paintSpin(); });
      const end = () => { if (!ry.drag) return; ry.drag = false; stageEl.classList.remove('drag'); stageEl.classList.add('still'); coast(); ry.still = setTimeout(() => stageEl.classList.remove('still'), 3200); };
      stageEl.addEventListener('pointerup', end); stageEl.addEventListener('pointercancel', end);
      let sx = 0; ov.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
      ov.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 80 && !ry.drag && !e.target.closest('.tbl-stage')) go(d < 0 ? 1 : -1); }, { passive: true });
    }
    const paintSpin = () => { spin.style.transform = 'rotateX(' + ry.x + 'deg) rotateY(' + ry.v + 'deg)'; };
    function coast() { cancelAnimationFrame(coast.r); const step = () => { if (ry.drag || reduce()) return; ry.vy *= 0.94; ry.vx *= 0.9; ry.v += ry.vy; ry.x *= 0.97; paintSpin(); if (Math.abs(ry.vy) > 0.05 || Math.abs(ry.x) > 0.3) coast.r = requestAnimationFrame(step); }; step(); }

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      else if (e.key === 'Tab') {
        const f = [...ov.querySelectorAll('button')].filter((b) => b.offsetParent !== null); if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }

    function setTitle(h, text) {
      h.textContent = ''; h.setAttribute('aria-label', text); let n = 0;
      text.split(' ').forEach((w, wi, arr) => {
        const ws = el('span', 'w'); ws.setAttribute('aria-hidden', 'true');
        [...w].forEach((ch) => { const c = el('span', 'c', ch); c.style.setProperty('--n', n++); ws.appendChild(c); });
        h.appendChild(ws); if (wi < arr.length - 1) h.appendChild(document.createTextNode(' '));
      });
    }
    function countUp(node, to) {
      cancelAnimationFrame(counterRaf);
      if (reduce() || to < 2) { node.textContent = nf.format(to); return; }
      const t0 = performance.now(), dur = 1100;
      const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); node.textContent = nf.format(Math.round(to * e)); if (p < 1) counterRaf = requestAnimationFrame(step); };
      counterRaf = requestAnimationFrame(step);
    }

    function render(i) {
      idx = i; const b = DATA.books[i]; hue = hueOf(b.title);
      ov.style.setProperty('--hue', hue); blur.style.backgroundImage = b.cover ? 'url("' + b.cover + '")' : 'none';
      spin.textContent = ''; const sway = el('div', 'tbl-sway'); const book = bookEl(b); sway.appendChild(book); spin.appendChild(sway);
      ry.v = 0; ry.x = 0; paintSpin();
      const img = book.querySelector('.f img'); if (img) hueFromImage(img, (h) => { hue = h; ov.style.setProperty('--hue', h); book.style.setProperty('--hue', h); });
      rankEl.dataset.r = b.rank; rankEl.replaceChildren(el('small', '', 'NO.'), el('b', '', String(b.rank)));
      info.replaceChildren();
      const kick = el('div', 'tbl-kicker', b.rank === 1 ? 'The most borrowed book' : 'Top 10 · Most borrowed' + (DATA.period ? ' · ' + DATA.period : ''));
      const title = el('h2', 'tbl-title'); setTitle(title, b.title);
      const author = el('p', 'tbl-author', b.author ? 'by ' + b.author : '');
      const stats = el('ul', 'tbl-stats'); const li1 = el('li'); const num = el('b', '', '0'); li1.append(num, el('span', '', 'times borrowed')); stats.appendChild(li1);
      if (b.callNumber) { const li2 = el('li'); li2.append(el('b', '', b.callNumber), el('span', '', 'call number')); stats.appendChild(li2); }
      const parts = [kick, title]; if (b.author) parts.push(author); parts.push(stats);
      const edition=[b.category,b.publisher,b.year,b.isbn && 'ISBN '+b.isbn].filter(Boolean);
      if(edition.length)parts.push(el('p','tbl-blurb',edition.join(' · ')));
      if (b.blurb) parts.push(el('p', 'tbl-blurb', b.blurb));
      const act = el('div', 'tbl-act'); const find = el('button', 'tbl-btn', '🔎 Find it in the catalog'); find.type = 'button'; find.addEventListener('click', () => findInCatalog(b));
      const share = el('button', 'tbl-btn g', '🔗 Copy link'); share.type = 'button'; share.addEventListener('click', () => copyLink(b, share));
      act.append(find, share); parts.push(act); info.append(...parts); countUp(num, b.borrowed);
      strip.querySelectorAll('.tb-thumb').forEach((t, k) => t.setAttribute('aria-current', k === i ? 'true' : 'false'));
      ov.setAttribute('aria-label', 'Number ' + b.rank + ': ' + b.title);
    }

    function findInCatalog(b) {
      close(true); const openBtn = document.getElementById('fbOpen'), q = document.getElementById('fbQ'), form = document.getElementById('fbForm');
      if (openBtn && q && form) { openBtn.click(); setTimeout(() => { q.value = b.title; if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true })); }, 80); }
      else location.href = '/discover.html?q=' + encodeURIComponent(b.title);
    }
    function copyLink(b, btn) {
      const url = location.origin + '/#top-book=' + b.id, done = () => { const t = btn.textContent; btn.textContent = '✔ Link copied'; setTimeout(() => { btn.textContent = t; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => window.prompt('Copy this link', url)); else window.prompt('Copy this link', url);
    }

    async function go(d) { goTo((idx + d + DATA.books.length) % DATA.books.length, d); }
    async function goTo(j, d) {
      if (busy || j === idx) return; busy = true; const dir = d || (j > idx ? 1 : -1);
      if (!reduce()) {
        await Promise.all([
          info.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (-36 * dir) + 'px)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished,
          fly.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (-90 * dir) + 'px) rotateY(' + (50 * dir) + 'deg) scale(.9)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished,
        ]).catch(() => {});
      }
      render(j); history.replaceState(null, '', '#top-book=' + DATA.books[j].id);
      info.getAnimations().forEach((a) => a.cancel()); fly.getAnimations().forEach((a) => a.cancel());
      if (!reduce()) fly.animate([{ opacity: 0, transform: 'translateX(' + (90 * dir) + 'px) rotateY(' + (-50 * dir) + 'deg) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.2,1)' });
      busy = false;
    }

    /* a few soft lights drifting up; 30 frames a second, only while the post is open and visible */
    function startFx() {
      if (reduce() || !fx) return; const g = fx.getContext('2d'); if (!g) return;
      const size = () => { const r = fx.getBoundingClientRect(); fx.width = Math.max(1, Math.round(r.width)); fx.height = Math.max(1, Math.round(r.height)); };
      size(); particles = Array.from({ length: fx.width < 700 ? 22 : 42 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3.2, s: 0.015 + Math.random() * 0.05, p: Math.random() * 6.28, a: 0.25 + Math.random() * 0.5 }));
      let last = 0; const loop = (t) => {
        raf = requestAnimationFrame(loop); if (document.hidden || t - last < 33) return; last = t;
        g.clearRect(0, 0, fx.width, fx.height);
        for (const p of particles) {
          p.y -= p.s * 0.033; if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); } const x = (p.x + Math.sin(t / 1800 + p.p) * 0.012) * fx.width, y = p.y * fx.height;
          const grad = g.createRadialGradient(x, y, 0, x, y, p.r * 4); grad.addColorStop(0, 'hsla(' + (hue + 30) + ',90%,80%,' + p.a + ')'); grad.addColorStop(1, 'hsla(' + hue + ',90%,70%,0)'); g.fillStyle = grad; g.beginPath(); g.arc(x, y, p.r * 4, 0, 6.2832); g.fill();
        }
      };
      raf = requestAnimationFrame(loop); window.addEventListener('resize', size);
      startFx.size = size;
    }
    const stopFx = () => { cancelAnimationFrame(raf); if (startFx.size) window.removeEventListener('resize', startFx.size); };

    function open(i, src) {
      if (!DATA.books.length || i < 0 || i >= DATA.books.length) return;
      build(); lastFocus = document.activeElement;
      strip.replaceChildren(); DATA.books.forEach((b, k) => strip.appendChild(thumb(b, k)));
      document.documentElement.style.overflow = 'hidden'; ov.classList.add('on'); render(i); history.replaceState(null, '', '#top-book=' + DATA.books[i].id);
      if (!reduce()) {
        ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
        if (src && src.getBoundingClientRect) { /* the cover flies from where it was clicked to its place */
          const a = src.getBoundingClientRect(), b = fly.getBoundingClientRect();
          if (a.width && b.width) fly.animate([{ transform: 'translate(' + (a.left + a.width / 2 - (b.left + b.width / 2)) + 'px,' + (a.top + a.height / 2 - (b.top + b.height / 2)) + 'px) scale(' + Math.max(0.2, a.width / Math.max(b.width, 1)) + ')', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 760, easing: 'cubic-bezier(.2,.9,.2,1)' });
        }
      }
      startFx(); stageEl.classList.remove('still');
      const x = ov.querySelector('.tbl-x'); setTimeout(() => x && x.focus({ preventScroll: true }), 30);
    }
    function close(skipFocus) {
      if (!ov || !ov.classList.contains('on')) return;
      const done = () => { ov.classList.remove('on'); document.documentElement.style.overflow = ''; stopFx(); cancelAnimationFrame(counterRaf); if (location.hash.indexOf('#top-book=') === 0) history.replaceState(null, '', location.pathname + location.search); if (!skipFocus && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); };
      if (reduce()) return done();
      ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in' }).finished.then(done, done);
    }
    return { open, close, isOpen: () => !!ov && ov.classList.contains('on'), openById(id) { const i = DATA.books.findIndex((b) => b.id === id); if (i >= 0) open(i); } };
  })();

  /* ---------- load, show, pause when not visible ---------- */
  function draw() { drawBorrowers(); drawBooks(); const id = (location.hash.match(/^#top-book=(b_[a-f0-9]{8})$/) || [])[1]; if (id) Landing.openById(id); }
  async function load() {
    try {
      const r = await fetch('/api/top/board', { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error('status ' + r.status);
      DATA = await r.json(); safe.set('scholi_top', JSON.stringify(DATA));
    } catch (e) { try { const c = JSON.parse(safe.get('scholi_top') || 'null'); if (c && c.ok) DATA = c; } catch (x) { /* nothing cached */ } }
    DATA.grades = DATA.grades || []; DATA.books = DATA.books || []; draw();
  }
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('tb-paused', !e.isIntersecting)), { threshold: 0.05 }); [cardB, cardK].forEach((c) => c && io.observe(c)); }
  document.addEventListener('visibilitychange', () => [cardB, cardK].forEach((c) => c && c.classList.toggle('tb-paused', document.hidden)));
  window.addEventListener('hashchange', () => { const id = (location.hash.match(/^#top-book=(b_[a-f0-9]{8})$/) || [])[1]; if (id) Landing.openById(id); });
  load();
  window.ScholiTop = { open: (i) => Landing.open(i), reload: load };
})();
