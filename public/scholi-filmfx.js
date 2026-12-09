/* Extra motion graphics laid over the film while it plays: warp burst and shockwave on every new shot,
   a knowledge whirlpool, rising sparks and fireworks for the title. Soft fades only, no flashing. */
(function () {
  'use strict';
  const cap = document.getElementById('cap'), title = document.getElementById('title'), bar = document.getElementById('bar1');
  if (!cap || !title || !bar || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas'); cv.id = 'filmfx'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'z-index:2;pointer-events:none;opacity:0;transition:opacity 1s';
  document.body.insertBefore(cv, bar);
  const g = cv.getContext('2d'), TAU = Math.PI * 2, COL = ['#d4af37', '#22d3ee', '#ff4fa3', '#8b5cf6', '#ffffff'];
  const rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  let W = 0, H = 0, burst = 0, shot = 0, raf = 0;
  const size = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  function line(x1, y1, x2, y2, c, w, a) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function draw(now) {
    raf = requestAnimationFrame(draw);
    const t = now / 1000, cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2, since = Math.max(0, now - burst) / 1000;
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) { const y = H - ((rnd(i, 1) * H + t * (30 + rnd(i, 2) * 70)) % H), x = rnd(i, 3) * W + Math.sin(t + i) * 24; g.globalAlpha = .35 + .35 * Math.sin(t * 3 + i); g.fillStyle = COL[i % 2]; g.beginPath(); g.arc(x, y, 1 + rnd(i, 4) * 2, 0, TAU); g.fill(); }
    if (shot % 2 === 0) for (let i = 0; i < 90; i++) { const p = (rnd(i, 5) + t / 7) % 1, r = (1 - p) * R, a = rnd(i, 6) * TAU + p * 7 + t / 2; g.globalAlpha = p * .45; g.strokeStyle = COL[i % 4]; g.lineWidth = 1 + p * 2; g.beginPath(); g.arc(cx, cy, r, a, a + .3 + p * .4); g.stroke(); }
    if (since < 1.8) {
      const p = since / 1.8, e = 1 - Math.pow(1 - p, 3), fade = 1 - p;
      for (let i = 0; i < 150; i++) { const a = rnd(i, 7 + shot) * TAU, d = e * R * (.2 + rnd(i, 8) * 1.1); line(cx + Math.cos(a) * d * .8, cy + Math.sin(a) * d * .8, cx + Math.cos(a) * d, cy + Math.sin(a) * d, COL[i % 5], 1 + rnd(i, 9) * 2, fade); }
      [1, .66].forEach((k, i) => { g.globalAlpha = fade * .7; g.strokeStyle = COL[i]; g.lineWidth = 2 + fade * 6; g.beginPath(); g.arc(cx, cy, e * R * k, 0, TAU); g.stroke(); });
    }
    if (+title.style.opacity === 1) for (let w = 0; w < 5; w++) {
      const c = t / 1.8 + w * .2, p = c % 1, n = Math.floor(c) * 5 + w, X = (.12 + rnd(n, 10) * .76) * W, Y = (.18 + rnd(n, 11) * .55) * H, e = 1 - Math.pow(1 - p, 3);
      for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, d = e * Math.min(W, H) * .17; line(X + Math.cos(a) * d * .8, Y + Math.sin(a) * d * .8 + p * p * 30, X + Math.cos(a) * d, Y + Math.sin(a) * d + p * p * 30, COL[(n + i % 2) % 5], 2, 1 - p); }
    }
    const sweep = ((t / 6) % 1.8 - .4) * W, leak = g.createLinearGradient(sweep - 160, 0, sweep + 160, H * .4); leak.addColorStop(0, 'transparent'); leak.addColorStop(.5, 'rgba(255,200,120,.1)'); leak.addColorStop(1, 'transparent'); g.globalAlpha = 1; g.fillStyle = leak; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  }
  const fire = () => { burst = performance.now(); shot++; };
  new MutationObserver(() => {
    const playing = document.body.classList.contains('film');
    cv.style.opacity = playing ? '1' : '0';
    if (playing && !raf) { size(); shot = 0; fire(); raf = requestAnimationFrame(draw); }
    else if (!playing && raf) { const id = raf; setTimeout(() => { if (!document.body.classList.contains('film')) { cancelAnimationFrame(raf || id); raf = 0; } }, 1100); }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { if (raf && cap.textContent) fire(); }).observe(cap, { childList: true });
  new MutationObserver(() => { if (raf && +title.style.opacity === 1) fire(); }).observe(title, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', () => { if (raf) size(); });
})();
