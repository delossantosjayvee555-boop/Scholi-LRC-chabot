/* Premium sign-in backdrop: a slowly turning 3D knowledge globe, depth-parallax particles and soft light bloom.
   Only runs while the page is locked; stops and removes itself after sign-in. Respects reduced-motion. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('chat-locked')) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce=motion.matches;
  const cv = document.createElement('canvas');
  cv.id = 'chatFx'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const g = cv.getContext('2d');
  if (!g) { cv.remove(); return; }
  const small = matchMedia('(max-width:860px)').matches;
  const lite = root.classList.contains('lite');
  const N = lite ? 54 : small ? 76 : 178, DUST = lite ? 18 : small ? 30 : 70, GA = Math.PI * (3 - Math.sqrt(5));
  const P = [], E = [], dust = [], pulses = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = GA * i;
    P.push({x: Math.cos(a) * r, y, z: Math.sin(a) * r, hot: i % 13 === 0});
  }
  for (let i = 0; i < N; i++) {
    const d = [];
    for (let j = 0; j < N; j++) if (j !== i) { const dx = P[i].x - P[j].x, dy = P[i].y - P[j].y, dz = P[i].z - P[j].z; d.push([j, dx * dx + dy * dy + dz * dz]); }
    d.sort((a, b) => a[1] - b[1]);
    for (let k = 0; k < 3; k++) { const j = d[k][0]; if (!E.some(e => (e[0] === i && e[1] === j) || (e[0] === j && e[1] === i))) E.push([i, j]); }
  }
  for (let i = 0; i < DUST; i++) dust.push({x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(), s: .0002 + Math.random() * .0006});
  let W, H, D, R, cx, cy, mx = 0, my = 0, tx = 0, ty = 0, ry = 0, raf = 0, last = 0;
  function size() {
    D = Math.min(devicePixelRatio || 1, small ? 1.35 : 1.75); W = innerWidth; H = innerHeight;
    cv.width = W * D; cv.height = H * D;
    cx = W * (small ? .5 : .5); cy = H * .5; R = Math.min(W, H) * (small ? .5 : .46);
    if (reduce && !document.hidden) frame(0);
  }
  addEventListener('resize', size);
  const pointer=e=>{if(W&&H){tx=e.clientX/W-.5;ty=e.clientY/H-.5}};
  addEventListener('pointermove',pointer,{passive:true});
  function frame(t) {
    raf=0;
    if(!root.classList.contains('chat-locked')||document.hidden)return;
    if(!reduce&&last&&t-last<32){raf=requestAnimationFrame(frame);return;}
    const dt = Math.min(48, t - last || 16); last = t;
    mx += (tx - mx) * .04; my += (ty - my) * .04;
    if (!reduce) ry += dt * .000055 * 16;
    const ax = .32 + my * .45, ay = ry + mx * .8, ca = Math.cos(ay), sa = Math.sin(ay), cb = Math.cos(ax), sb = Math.sin(ax);
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    // light bloom behind the globe
    const bloom = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.5);
    bloom.addColorStop(0, 'rgba(70,120,255,.26)'); bloom.addColorStop(.5, 'rgba(30,70,170,.10)'); bloom.addColorStop(1, 'rgba(5,12,30,0)');
    g.fillStyle = bloom; g.fillRect(0, 0, W, H);
    // depth dust (parallax with pointer)
    for (const d of dust) {
      d.y -= d.s * dt; if (d.y < -1) { d.y = 1; d.x = Math.random() * 2 - 1; }
      const f = .3 + d.z * .7, x = (d.x + mx * .08 * f) * W / 2 + W / 2, y = d.y * H / 2 + H / 2;
      g.fillStyle = `rgba(190,215,255,${(.12 + d.z * .35).toFixed(3)})`;
      g.beginPath(); g.arc(x, y, .6 + d.z * 1.6, 0, 6.283); g.fill();
    }
    // globe
    const S = P.map(p => {
      const x = p.x * ca + p.z * sa; let z = -p.x * sa + p.z * ca; const y = p.y * cb - z * sb; z = p.y * sb + z * cb;
      const f = 1 / (1 - z * .3);
      return {x: cx + x * R * f, y: cy + y * R * f, f, d: (z + 1) / 2, hot: p.hot};
    });
    g.lineWidth = .8;
    for (const [i, j] of E) {
      const a = S[i], b = S[j];
      g.strokeStyle = `rgba(120,170,255,${(.04 + (a.d + b.d) * .16).toFixed(3)})`;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    if (!reduce) {
      if (pulses.length < 8 && Math.random() < .05) pulses.push({e: E[(Math.random() * E.length) | 0], t: 0, s: .008 + Math.random() * .012});
      for (let k = pulses.length - 1; k >= 0; k--) {
        const q = pulses[k], a = S[q.e[0]], b = S[q.e[1]]; q.t += q.s;
        if (q.t >= 1) { pulses.splice(k, 1); continue; }
        g.fillStyle = 'rgba(255,214,120,.9)'; g.beginPath(); g.arc(a.x + (b.x - a.x) * q.t, a.y + (b.y - a.y) * q.t, 1.8, 0, 6.283); g.fill();
      }
    }
    for (const s of S) {
      const r = (s.hot ? 2.6 : 1.4) * s.f * (.6 + s.d * .8);
      g.fillStyle = s.hot ? `rgba(255,206,100,${(.35 + s.d * .6).toFixed(3)})` : `rgba(150,200,255,${(.2 + s.d * .6).toFixed(3)})`;
      g.beginPath(); g.arc(s.x, s.y, r, 0, 6.283); g.fill();
    }
    if (!reduce) raf = requestAnimationFrame(frame);
  }
  function run() {
    cancelAnimationFrame(raf);raf=0;last=0;
    if(!root.classList.contains('chat-locked')||document.hidden)return;
    if(reduce)frame(0);else raf=requestAnimationFrame(frame);
  }
  const preference=()=>{reduce=motion.matches;run()};
  document.addEventListener('visibilitychange', run);
  motion.addEventListener?.('change',preference);
  const observer=new MutationObserver(() => {
    if (!root.classList.contains('chat-locked')) {
      cancelAnimationFrame(raf);removeEventListener('resize',size);removeEventListener('pointermove',pointer);
      document.removeEventListener('visibilitychange',run);motion.removeEventListener?.('change',preference);
      observer.disconnect();cv.remove();
    }
  });
  observer.observe(root, {attributes: true, attributeFilter: ['class']});
  size(); run();
})();
