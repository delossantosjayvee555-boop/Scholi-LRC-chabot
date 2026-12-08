/* ScholiNexus showcase: a silent, looping motion graphic with changing scenes. No network, no dependencies. */
(function () {
  'use strict';
  const cv = document.getElementById('showCv'); if (!cv) return;
  const g = cv.getContext('2d'), cap = document.getElementById('showCap'), btn = document.getElementById('showPause');
  const DUR = 7000, FADE = 900, TAU = Math.PI * 2, GOLD = '#d4af37', CYAN = '#38bdf8', PINK = '#ff4fa3', VIOLET = '#8b5cf6';
  const COL = [GOLD, CYAN, PINK, VIOLET, '#fff'];
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  let W = 300, H = 180;
  const bg = (a, b) => { const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, W, H); };
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(.2, r), 0, TAU); g.fill(); };
  function book(x, y, s, a, c) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.fillRect(-s, -s * .65, s * 2, s * 1.3);
    g.fillStyle = '#fff8e1'; g.fillRect(-s * .82, -s * .5, s * .76, s); g.fillRect(s * .06, -s * .5, s * .76, s); g.restore();
  }
  const SCENES = [
    ['Discover', 'The knowledge whirlpool', (t) => {
      bg('#0a0620', '#101a3d'); const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
      for (let i = 0; i < 230; i++) {
        const p = (rnd(i, 1) + t / 5200) % 1, r = (1 - p) * R, a = rnd(i, 2) * TAU + p * 9 + t / 1400;
        g.strokeStyle = COL[i % 4]; g.globalAlpha = .25 + p * .75; g.lineWidth = 1 + p * 2;
        g.beginPath(); g.arc(cx, cy, r, a, a + .22 + p * .5); g.stroke();
        if (i % 17 === 0) book(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .9, 3 + (1 - p) * 6, a, COL[i % 4]);
      }
      g.globalAlpha = 1; const o = g.createRadialGradient(cx, cy, 1, cx, cy, R * .35); o.addColorStop(0, '#fff'); o.addColorStop(.2, GOLD); o.addColorStop(1, 'transparent'); g.fillStyle = o; g.fillRect(0, 0, W, H);
    }],
    ['Research', 'Retro horizon of ideas', (t) => {
      bg('#16043a', '#4a0d5e'); const hz = H * .56, cx = W / 2, sr = H * .3;
      for (let i = 0; i < 60; i++) { g.globalAlpha = .4 + .5 * Math.abs(Math.sin(t / 900 + i)); dot(rnd(i, 3) * W, rnd(i, 4) * hz * .8, 1, '#fff'); }
      g.globalAlpha = 1; const s = g.createLinearGradient(0, hz - sr * 2, 0, hz); s.addColorStop(0, '#ffe066'); s.addColorStop(1, PINK);
      g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip(); dot(cx, hz - sr * .35, sr, s);
      g.fillStyle = '#3b0b55'; for (let k = 0; k < 6; k++) g.fillRect(cx - sr, hz - sr * .55 + k * sr * .12, sr * 2, 1 + k * .8); g.restore();
      for (let i = 0; i < 24; i++) { const bw = W / 24, bh = 10 + rnd(i, 5) * H * .2 * Math.abs(i - 11.5) / 11.5; g.fillStyle = '#12032b'; g.fillRect(i * bw, hz - bh, bw - 2, bh); g.fillStyle = COL[i % 4]; g.fillRect(i * bw + 2, hz - bh + 4, bw - 6, 2); }
      g.fillStyle = '#0b0220'; g.fillRect(0, hz, W, H - hz); g.strokeStyle = CYAN; g.lineWidth = 1.2;
      for (let k = 0; k < 10; k++) { const p = ((k + t / 900) % 10) / 10, y = hz + p * p * (H - hz); g.globalAlpha = .3 + p * .7; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.globalAlpha = .7; for (let k = -9; k <= 9; k++) { g.beginPath(); g.moveTo(cx + k * W * .03, hz); g.lineTo(cx + k * W * .2, H); g.stroke(); } g.globalAlpha = 1;
    }],
    ['Create', 'A burst of imagination', (t) => {
      bg('#12081f', '#2a0a2e'); const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
      g.save(); g.translate(cx, cy); g.rotate(t / 5000);
      for (let i = 0; i < 18; i++) { g.rotate(TAU / 18); g.fillStyle = i % 2 ? 'rgba(255,79,163,.16)' : 'rgba(212,175,55,.2)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(R, -R * .08); g.lineTo(R, R * .08); g.fill(); }
      g.restore();
      for (let w = 0; w < 3; w++) {
        const p = ((t / 2600) + w / 3) % 1, e = 1 - Math.pow(1 - p, 3); g.globalAlpha = 1 - p;
        g.strokeStyle = COL[w]; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, e * R * .75, 0, TAU); g.stroke();
        for (let i = 0; i < 46; i++) { const a = rnd(i, w + 6) * TAU, d = e * R * (.35 + rnd(i, w + 9) * .75); if (i % 9 === 0) book(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 5 + p * 4, a + p * 4, COL[i % 4]); else dot(cx + Math.cos(a) * d, cy + Math.sin(a) * d + p * p * 22, 1.5 + rnd(i, 7) * 2.5, COL[(i + w) % 5]); }
      }
      g.globalAlpha = 1; dot(cx, cy, 9 + Math.sin(t / 300) * 2, '#ffe9a8');
    }],
    ['Learn', 'The connected library', (t) => {
      bg('#041525', '#062b3a'); const N = [];
      for (let i = 0; i < 30; i++) N.push([(.06 + rnd(i, 11) * .88) * W + Math.sin(t / 1300 + i) * 9, (.08 + rnd(i, 12) * .84) * H + Math.cos(t / 1100 + i * 2) * 9]);
      for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
        const d = Math.hypot(N[i][0] - N[j][0], N[i][1] - N[j][1]); if (d > W * .24) continue;
        g.strokeStyle = 'rgba(56,189,248,' + (1 - d / (W * .24)) * .6 + ')'; g.lineWidth = 1; g.beginPath(); g.moveTo(N[i][0], N[i][1]); g.lineTo(N[j][0], N[j][1]); g.stroke();
        if ((i + j) % 7 === 0) { const p = (t / 1600 + rnd(i, j)) % 1; dot(N[i][0] + (N[j][0] - N[i][0]) * p, N[i][1] + (N[j][1] - N[i][1]) * p, 2, GOLD); }
      }
      N.forEach((n, i) => { if (i % 6 === 0) book(n[0], n[1], 8, Math.sin(t / 900 + i) * .2, GOLD); else dot(n[0], n[1], 2.5, CYAN); });
    }],
    ['ScholiNexus', 'Where Knowledge Meets Intelligence', (t) => {
      bg('#070b18', '#0c1226'); const cx = W / 2, cy = H * .46;
      for (let i = 0; i < 120; i++) { const p = (rnd(i, 13) + t / 3600) % 1, a = rnd(i, 14) * TAU, d = p * p * W * .75; g.strokeStyle = COL[i % 5]; g.globalAlpha = p; g.lineWidth = p * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); g.lineTo(cx + Math.cos(a) * (d + p * 18), cy + Math.sin(a) * (d + p * 18)); g.stroke(); }
      g.globalAlpha = 1; const k = Math.min(H, W) / 150; g.save(); g.translate(cx, cy); g.scale(k, k); g.translate(-439, -75); g.fillStyle = 'rgba(12,18,38,.9)';
      g.strokeStyle = GOLD; g.lineWidth = 2.2; g.lineJoin = 'round'; g.shadowColor = GOLD; g.shadowBlur = 14;
      const path = new Path2D('M403 41L422 54Q439 46 456 54L475 41L471 80Q466 103 439 109Q412 103 407 80Z'); g.fill(path); g.stroke(path);
      [422.5, 455.5].forEach((x) => { g.beginPath(); g.arc(x, 68, 13, 0, TAU); g.stroke(); dot(x, 68, 5 * (t % 3800 < 160 ? .2 : 1), CYAN); });
      g.fillStyle = GOLD; g.fill(new Path2D('M433 81H445L439 90Z')); g.stroke(new Path2D('M418 92L439 101L460 91M439 101V109')); g.restore();
    }]
  ];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = reduce, clock = reduce ? 28000 : 0, last = 0, shown = -1;
  function size() {
    const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
    W = r.width; H = r.height; g.setTransform(d, 0, 0, d, 0, 0); return true;
  }
  function frame() {
    if (!size()) return;
    const n = Math.floor(clock / DUR) % SCENES.length, into = clock % DUR;
    g.globalAlpha = 1; SCENES[n][2](clock);
    if (into > DUR - FADE) { /* soft dip between scenes: no flashing */ g.globalAlpha = (into - DUR + FADE) / FADE; g.fillStyle = '#070b18'; g.fillRect(0, 0, W, H); }
    else if (into < FADE && clock > DUR) { g.globalAlpha = 1 - into / FADE; g.fillStyle = '#070b18'; g.fillRect(0, 0, W, H); }
    g.globalAlpha = .12; g.fillStyle = '#000'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1); g.globalAlpha = 1; /* retro scan lines */
    if (n !== shown) { shown = n; cap.innerHTML = '<b>' + SCENES[n][0] + '</b><span>' + SCENES[n][1] + '</span>'; }
  }
  function loop(ts) {
    requestAnimationFrame(loop);
    if (ts - last < 33) return;
    const step = last ? Math.min(80, ts - last) : 33; last = ts;
    if (!paused && !document.hidden) { clock += step; frame(); }
  }
  const label = () => { btn.textContent = paused ? '▶' : '❚❚'; btn.setAttribute('aria-label', paused ? 'Play the showcase' : 'Pause the showcase'); };
  btn.onclick = () => { paused = !paused; label(); };
  addEventListener('resize', () => { if (paused) frame(); });
  label(); frame(); requestAnimationFrame(loop);
})();
