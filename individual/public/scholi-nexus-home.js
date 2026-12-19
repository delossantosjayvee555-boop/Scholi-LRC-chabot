/* SCHOLINEXUS homepage: a self-playing film loop (whirlpool, retro grid, circuit network, explosion)
   and a rotating research tip. No dependencies. 30 frames a second, paused when the tab is hidden
   or the player is off screen, one still frame when reduced motion is requested. */
(function () {
  'use strict';
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- research tips: one theme per weekday, a new tip each week (Philippine time) ---------- */
  const DAYS = [["Reflect and plan", ["Tell someone one thing you learned this week.", "Write one question you still cannot answer.", "Tidy your reference list before the week starts.", "Plan your next library visit.", "Review your notes and star the three best ideas."]], ["Ask a good question", ["Start with a question, not a topic.", "Narrow your question by place, age group or time.", "List what you already know and what you still need to find out.", "Turn \"Is it good?\" into \"How does it affect…?\"", "Stuck? Ask the librarian to help narrow your topic."]], ["Search smarter", ["Search with keywords, not full sentences.", "Try synonyms: teenagers, adolescents, youth.", "Use quotation marks for an exact phrase.", "Use AND to narrow a search and OR to widen it.", "Write down the search words that worked."]], ["Check your sources", ["Check who wrote it, when and why.", "Confirm an important claim in two independent sources.", "Look for the original study behind a news story.", "Notice what a source is trying to sell or persuade you of.", "Prefer library, journal, .edu and .gov sources."]], ["Take good notes", ["Note author, year, title and link while you read.", "Put copied words in quotation marks right away.", "After each page, write one sentence in your own words.", "Keep facts and your own opinions in separate columns.", "Record page numbers for anything you may quote."]], ["Give credit", ["Paraphrase in your own words, and still cite.", "Match every in-text citation to your reference list.", "Credit pictures and charts, not only text.", "Check APA 7 details against the original source.", "If you used AI help, follow your teacher's rule on declaring it."]], ["Browse and read", ["Find one good call number, then browse that shelf.", "Mine the reference list of a good source.", "Read for 15 minutes and note one new word.", "Try a book from a Dewey class you never visit.", "Look for open access versions of research papers."]]];
  const tipEl = document.getElementById('tipText'), tipBtn = document.getElementById('tipNext');
  if (tipEl) {
    const today = () => Math.floor((Date.now() + 8 * 36e5) / 864e5);
    let day = today(), extra = 0;
    const show = () => {
      const wd = (day + 4) % 7, d = DAYS[wd];
      tipEl.textContent = d[1][(Math.floor((day + 4) / 7) + extra) % d[1].length];
      const h = tipEl.parentElement.querySelector('h3');
      if (h) h.textContent = '💡 Research tip: ' + d[0];
    };
    show();
    if (tipBtn) tipBtn.onclick = () => { extra++; show(); };
    setInterval(() => { if (today() !== day) { day = today(); extra = 0; show(); } }, 60000);
  }

  /* ---------- film loop ---------- */
  const cv = document.getElementById('filmCanvas');
  if (!cv) return;
  const g = cv.getContext('2d');
  if (!g) return;
  const capEl = document.getElementById('filmCap');
  let W = 0, H = 0, dpr = 1;
  const TAU = Math.PI * 2;
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  function size() {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    W = cv.width; H = cv.height;
    return true;
  }

  /* whirlpool: spiral arms of light and little books drawn into a glowing centre */
  function whirl(t) {
    const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) * 0.5;
    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    bg.addColorStop(0, '#12347a'); bg.addColorStop(1, '#050c1f');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      for (let j = 0; j < 64; j++) {
        const f = j / 64, r = Math.pow(f, 1.3) * R * 0.95;
        const a = k * (TAU / 5) + f * 6.5 - t * (1.6 - f * 1.1);
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.62;
        const s = (1.1 + f * 3) * dpr;
        g.fillStyle = 'hsla(' + (42 + f * 170) + ',90%,' + (62 + (1 - f) * 14) + '%,' + (0.25 + (1 - f) * 0.6) + ')';
        if (j % 9 === 0) { g.save(); g.translate(x, y); g.rotate(a + t); g.fillRect(-s * 1.2, -s * 1.8, s * 2.4, s * 3.6); g.restore(); }
        else { g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
      }
    }
    g.globalCompositeOperation = 'source-over';
    const gl = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.26 * (1 + 0.1 * Math.sin(t * 3)));
    gl.addColorStop(0, 'rgba(255,232,160,.95)'); gl.addColorStop(1, 'rgba(255,232,160,0)');
    g.fillStyle = gl; g.fillRect(0, 0, W, H);
  }

  /* retro: striped sunset over a scrolling neon grid */
  function retro(t) {
    const hz = H * 0.56;
    const sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#14062e'); sky.addColorStop(0.6, '#7a1b8f'); sky.addColorStop(1, '#ff4f8b');
    g.fillStyle = sky; g.fillRect(0, 0, W, hz);
    for (let i = 0; i < 30; i++) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i));
      g.fillStyle = 'rgba(255,255,255,' + (tw * 0.8) + ')';
      g.fillRect(hash(i) * W, hash(i + 40) * hz * 0.7, dpr, dpr);
    }
    const sr = H * 0.3, sx = W / 2, sy = hz - sr * 0.1;
    const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr);
    sun.addColorStop(0, '#ffe66b'); sun.addColorStop(1, '#ff3d81');
    g.fillStyle = sun; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
    const step = sr * 0.17, slide = (t * 10 * dpr) % step;
    for (let i = 0; i < 7; i++) {
      const y = sy + i * step + slide * 0.5, bh = (1.5 + i * 1.5) * dpr;
      g.save(); g.beginPath(); g.rect(sx - sr, y, sr * 2, bh); g.clip(); g.fillStyle = sky; g.fillRect(0, 0, W, hz); g.restore();
    }
    const floor = g.createLinearGradient(0, hz, 0, H);
    floor.addColorStop(0, '#2a0a4d'); floor.addColorStop(1, '#0d0422');
    g.fillStyle = floor; g.fillRect(0, hz, W, H - hz);
    g.strokeStyle = 'rgba(255,79,216,.9)'; g.lineWidth = dpr;
    for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(W / 2 + i * 4 * dpr, hz); g.lineTo(W / 2 + i * W * 0.14, H); g.stroke(); }
    const off = (t * 0.6) % 1;
    for (let k = 0; k < 9; k++) { const f = (k + off) / 9, y = hz + (H - hz) * f * f; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = '#3ff3ff'; g.fillRect(0, hz - dpr, W, 2 * dpr);
  }

  /* technology: drifting circuit network with travelling pulses, code rain and rotating hex rings */
  const NODES = [], EDGES = [];
  for (let i = 0; i < 34; i++) NODES.push([hash(i * 2.3 + 1), hash(i * 5.7 + 2)]);
  for (let a = 0; a < NODES.length; a++) for (let b = a + 1; b < NODES.length; b++) {
    if (Math.hypot((NODES[a][0] - NODES[b][0]) * 16, (NODES[a][1] - NODES[b][1]) * 9) < 3.6) EDGES.push([a, b]);
  }
  function hex(cx, cy, r, rot) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = rot + i * TAU / 6; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.stroke(); }
  function tech(t) {
    g.fillStyle = '#04132b'; g.fillRect(0, 0, W, H);
    g.font = (10 * dpr) + 'px monospace';
    for (let c = 0; c < 18; c++) {
      const x = (c + 0.5) * W / 18, y = ((t * 55 * dpr * (0.5 + hash(c)) + hash(c * 9) * H) % (H + 80 * dpr)) - 20 * dpr;
      for (let r = 0; r < 7; r++) {
        g.fillStyle = 'rgba(56,189,248,' + (0.4 - r * 0.055) + ')';
        g.fillText(hash(c * 7 + r + Math.floor(t * 3)) > 0.5 ? '1' : '0', x, y - r * 12 * dpr);
      }
    }
    const P = NODES.map((n, i) => [n[0] * W + Math.sin(t * 0.7 + i) * 6 * dpr, n[1] * H + Math.cos(t * 0.6 + i * 1.3) * 6 * dpr]);
    g.lineWidth = dpr; g.strokeStyle = 'rgba(212,166,42,.4)';
    EDGES.forEach((e) => { g.beginPath(); g.moveTo(P[e[0]][0], P[e[0]][1]); g.lineTo(P[e[1]][0], P[e[1]][1]); g.stroke(); });
    EDGES.forEach((e, i) => {
      const f = (t * 0.45 + i * 0.37) % 1, x = P[e[0]][0] + (P[e[1]][0] - P[e[0]][0]) * f, y = P[e[0]][1] + (P[e[1]][1] - P[e[0]][1]) * f;
      g.fillStyle = '#5eead4'; g.beginPath(); g.arc(x, y, 2 * dpr, 0, TAU); g.fill();
    });
    g.fillStyle = '#ffd966'; P.forEach((p) => { g.beginPath(); g.arc(p[0], p[1], 2.2 * dpr, 0, TAU); g.fill(); });
    g.strokeStyle = 'rgba(255,217,102,.85)'; g.lineWidth = 2 * dpr; hex(W / 2, H / 2, H * 0.3, t * 0.5);
    g.strokeStyle = 'rgba(56,189,248,.8)'; hex(W / 2, H / 2, H * 0.2, -t * 0.8);
  }

  /* explosion: bursts of sparks, pages and shock rings from a new spot every two seconds */
  function boom(t) {
    g.fillStyle = '#07091a'; g.fillRect(0, 0, W, H);
    const P = 2.2, c = Math.floor(t / P), p = (t % P) / P;
    const cx = W * (0.3 + 0.4 * hash(c + 1)), cy = H * (0.35 + 0.3 * hash(c + 7)), R = H * 0.95;
    const e = 1 - Math.pow(1 - p, 3);
    g.globalCompositeOperation = 'lighter';
    if (p < 0.22) {
      const fl = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.6);
      fl.addColorStop(0, 'rgba(255,255,255,' + (1 - p / 0.22) + ')'); fl.addColorStop(1, 'rgba(255,150,40,0)');
      g.fillStyle = fl; g.fillRect(0, 0, W, H);
    }
    g.lineWidth = (6 * (1 - p) + 1) * dpr;
    g.strokeStyle = 'rgba(255,200,100,' + (1 - p) + ')'; g.beginPath(); g.arc(cx, cy, e * R * 0.8, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(56,189,248,' + (0.8 * (1 - p)) + ')'; g.beginPath(); g.arc(cx, cy, e * R * 0.5, 0, TAU); g.stroke();
    g.lineWidth = 1.6 * dpr; g.lineCap = 'round';
    for (let i = 0; i < 110; i++) {
      const ang = hash(i + c * 13) * TAU, sp = 0.25 + hash(i * 3.1 + c) * 0.75, grav = p * p * H * 0.25;
      const r1 = sp * R * e, r0 = r1 * 0.88;
      g.strokeStyle = 'hsla(' + (50 - p * 45 + hash(i) * 20) + ',100%,60%,' + (1 - p) + ')';
      g.beginPath(); g.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 + grav * 0.9); g.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 + grav); g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const ang = hash(i * 5 + c) * TAU, r = (0.2 + hash(i + 3) * 0.6) * R * e;
      g.save(); g.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r + p * p * H * 0.25); g.rotate(t * 3 + i);
      g.fillStyle = 'rgba(255,233,168,' + (1 - p) + ')'; g.fillRect(-4 * dpr, -6 * dpr, 8 * dpr, 12 * dpr); g.restore();
    }
    g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt';
  }

  const SC = [{ n: 'Discover', f: whirl }, { n: 'Create', f: retro }, { n: 'Research', f: tech }, { n: 'Learn', f: boom }];
  const SEG = 6, FADE = 0.9;
  let lastName = '';
  function draw(t) {
    const idx = Math.floor(t / SEG), local = t - idx * SEG, a = SC[idx % SC.length];
    a.f(t);
    let name = a.n;
    if (local > SEG - FADE) {
      const b = SC[(idx + 1) % SC.length];
      g.globalAlpha = (local - (SEG - FADE)) / FADE; b.f(t); g.globalAlpha = 1;
      if (local > SEG - FADE / 2) name = b.n;
    }
    if (capEl && name !== lastName) { lastName = name; capEl.textContent = name; capEl.style.animation = 'none'; void capEl.offsetWidth; capEl.style.animation = ''; }
  }

  let req = 0, last = 0, t0 = performance.now(), visible = true;
  function frame(now) {
    req = requestAnimationFrame(frame);
    if (now - last < 33) return;
    last = now;
    if (size()) draw(Math.max(0, (now - t0) / 1000));
  }
  function update() {
    const go = !reduce && visible && !document.hidden;
    if (go && !req) req = requestAnimationFrame(frame);
    if (!go && req) { cancelAnimationFrame(req); req = 0; }
  }
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; update(); }).observe(cv);
  document.addEventListener('visibilitychange', update);
  addEventListener('resize', () => { if (reduce && size()) draw(2); });
  if (reduce) { if (size()) draw(2); } else update();
})();
