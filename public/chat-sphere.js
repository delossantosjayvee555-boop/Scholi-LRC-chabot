/* knowledge-nexus sphere: books (gold) and ideas (teal) linked in 3D */
(() => {
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = document.getElementById('chatSphere'), g = cv.getContext('2d'), N = matchMedia('(max-width:860px)').matches ? 110 : 190;
  const P = [], E = [], pulses = [], GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = GA * i; P.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, book: i % 11 === 0, ph: Math.random() * 6.28 }); }
  for (let i = 0; i < N; i++) {
    const d = []; for (let j = 0; j < N; j++) if (j !== i) { const dx = P[i].x - P[j].x, dy = P[i].y - P[j].y, dz = P[i].z - P[j].z; d.push([j, dx * dx + dy * dy + dz * dz]); }
    d.sort((a, b) => a[1] - b[1]);
    for (let k = 0; k < 3; k++) { const j = d[k][0]; if (!E.some((e) => (e[0] === i && e[1] === j) || (e[0] === j && e[1] === i))) E.push([i, j]); }
  }
  let W, H, D, R, cx, cy, mx = 0, my = 0, ry = 0;
  function size() {
    D = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * D; cv.height = H * D;
    cx=W/2; cy=H*.43; R=Math.min(W*.44,H*.34);
    if (reduce) draw(0);
  }
  addEventListener('pointermove', (e) => { mx = e.clientX / W - .5; my = e.clientY / H - .5; });
  function draw(t) {
    ry += reduce ? 0 : .0022;
    const ax = .35 + my * .5, ay = ry + mx * .9, ca = Math.cos(ay), sa = Math.sin(ay), cb = Math.cos(ax), sb = Math.sin(ax);
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    const S = P.map((p) => { const x = p.x * ca + p.z * sa; let z = -p.x * sa + p.z * ca; const y = p.y * cb - z * sb; z = p.y * sb + z * cb; const f = 1 / (1 - z * .28); return { x: cx + x * R * f, y: cy + y * R * f, f, d: (z + 1) / 2, book: p.book, ph: p.ph }; });
    g.lineWidth = .8;
    for (const [i, j] of E) { const a = S[i], b = S[j]; g.strokeStyle = `rgba(130,175,255,${(.05 + (a.d + b.d) * .17).toFixed(3)})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    if (!reduce) {
      if (pulses.length < 7 && Math.random() < .04) pulses.push({ e: E[(Math.random() * E.length) | 0], t: 0, s: .01 + Math.random() * .012 });
      for (let k = pulses.length - 1; k >= 0; k--) {
        const q = pulses[k], a = S[q.e[0]], b = S[q.e[1]]; q.t += q.s;
        if (q.t >= 1) { pulses.splice(k, 1); continue; }
        g.fillStyle = 'rgba(244,185,66,.95)'; g.shadowColor = '#F4B942'; g.shadowBlur = 10; g.beginPath(); g.arc(a.x + (b.x - a.x) * q.t, a.y + (b.y - a.y) * q.t, 2.2, 0, 6.283); g.fill(); g.shadowBlur = 0;
      }
    }
    for (const s of S) {
      const tw = reduce ? 1 : .75 + .25 * Math.sin(t * .002 + s.ph), al = (.25 + s.d * .75) * tw;
      if (s.book) { g.fillStyle = `rgba(244,185,66,${al})`; g.fillRect(s.x - 2.5 * s.f, s.y - 3.2 * s.f, 5 * s.f, 6.4 * s.f); }
      else { g.fillStyle = `rgba(150,240,232,${al})`; g.beginPath(); g.arc(s.x, s.y, 1.5 * s.f, 0, 6.283); g.fill(); }
    }
  }
  function loop(t) { if(!cv.closest("dialog").open)return; draw(t); requestAnimationFrame(loop); }
  addEventListener('resize', size); addEventListener('load', size); size();
  if (!reduce) requestAnimationFrame(loop);
})();
