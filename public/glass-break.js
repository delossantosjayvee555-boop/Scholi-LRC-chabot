/* Breaking-glass reveal. window.scholiGlassBreak() draws a glass pane over the page, cracks it from an impact point,
   then lets every shard tumble away in 3D (perspective, per-shard spin, gravity, light glints) to reveal the account.
   Canvas only, ~2.4 s, skipped for reduced-motion users, removes itself when done. */
(() => {
  const TAU = Math.PI * 2;
  window.scholiGlassBreak = function (impact) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return;
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;z-index:2147483000;pointer-events:none';
    document.body.append(cv);
    const D = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, g = cv.getContext('2d');
    cv.width = W * D; cv.height = H * D;
    const cx = impact?.x ?? W / 2, cy = impact?.y ?? H * .46, diag = Math.hypot(W, H);
    // Fragment the pane: rays from the impact point crossed with rings that grow outward (small shards near the hit).
    const RAYS = W < 700 ? 14 : 20, RINGS = [0, .05, .12, .22, .36, .55, .8, 1.2];
    const ang = Array.from({length: RAYS}, (_, i) => (i + (Math.random() - .5) * .55) * TAU / RAYS);
    const V = RINGS.map((r, k) => ang.map(a => {
      const j = k ? 1 + (Math.random() - .5) * .22 : 1, rr = r * diag * j;
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    }));
    const shards = [];
    const add = pts => {
      const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
      const dist = Math.hypot(c[0] - cx, c[1] - cy), n = Math.min(1, dist / diag);
      const dir = Math.atan2(c[1] - cy, c[0] - cx), kick = .5 + Math.random() * 1.1;
      shards.push({
        pts: pts.map(p => [p[0] - c[0], p[1] - c[1]]), c, dist,
        delay: 330 + n * 520 + Math.random() * 90,                        // shock wave travels outward
        vx: Math.cos(dir) * kick * (1 - n * .4) * .16, vy: Math.sin(dir) * kick * .16 - .08 - Math.random() * .08, vz: -.15 - Math.random() * .35,
        wx: (Math.random() - .5) * .011, wy: (Math.random() - .5) * .011, wz: (Math.random() - .5) * .006,
        shade: Math.random()
      });
    };
    for (let i = 0; i < RAYS; i++) {
      const n = (i + 1) % RAYS;
      add([V[0][0], V[1][i], V[1][n]]);
      for (let k = 1; k < RINGS.length - 1; k++) add([V[k][i], V[k][n], V[k + 1][n], V[k + 1][i]]);
    }
    const FOCAL = 900, CRACK = 330, END = 2600;
    let t0 = 0, raf = 0;
    const lit = (s, ax, ay) => .5 + .5 * Math.cos(ax) * Math.cos(ay + s.shade * 3);   // fake specular from tumble angle
    function poly(s, tt) {
      const age = tt - s.delay;
      if (age <= 0) return {pts: s.pts.map(p => [p[0] + s.c[0], p[1] + s.c[1]]), a: 1, l: .35, falling: false};
      const ax = s.wx * age, ay = s.wy * age, az = s.wz * age;
      const ox = s.vx * age, oy = s.vy * age + .00032 * age * age, oz = s.vz * age;
      const [sx, cxA, sy, cyA, sz, czA] = [Math.sin(ax), Math.cos(ax), Math.sin(ay), Math.cos(ay), Math.sin(az), Math.cos(az)];
      const pts = s.pts.map(([x, y]) => {
        let X = x * czA - y * sz, Y = x * sz + y * czA, Z = 0;          // spin in plane
        const Y2 = Y * cxA - Z * sx; Z = Y * sx + Z * cxA; Y = Y2;       // tumble about x
        const X2 = X * cyA + Z * sy; Z = -X * sy + Z * cyA; X = X2;      // tumble about y
        const z = Z + oz * 180, f = FOCAL / (FOCAL + Math.max(-FOCAL * .8, z * 4));
        return [s.c[0] + (X + ox * 120) * f + (s.c[0] - cx) * (1 - f) * -.0, s.c[1] + (Y + oy * 120) * f];
      });
      return {pts, a: Math.max(0, 1 - Math.max(0, age - 700) / (END - s.delay - 700)), l: lit(s, ax, ay), falling: true};
    }
    function frame(now) {
      t0 ||= now; const tt = now - t0;
      g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
      // intact pane: dark frosted tint with a diagonal sheen so it reads as glass
      if (tt < CRACK + 700) {
        const fade = tt < CRACK ? 1 : Math.max(0, 1 - (tt - CRACK) / 700);
        const sh = g.createLinearGradient(0, 0, W, H);
        sh.addColorStop(0, `rgba(120,160,230,${.20 * fade})`); sh.addColorStop(.45, `rgba(20,40,90,${.28 * fade})`); sh.addColorStop(.55, `rgba(200,225,255,${.14 * fade})`); sh.addColorStop(1, `rgba(20,40,90,${.28 * fade})`);
        if (tt < CRACK) { g.fillStyle = sh; g.fillRect(0, 0, W, H); }
      }
      for (const s of shards) {
        const p = poly(s, tt);
        if (p.a <= 0) continue;
        g.beginPath(); p.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
        const l = p.l;
        g.fillStyle = p.falling ? `rgba(${120 + 110 * l | 0},${160 + 80 * l | 0},255,${(.10 + .30 * l) * p.a})` : `rgba(110,150,225,.15)`;
        g.fill();
        g.lineWidth = p.falling ? 1.1 : .8;
        g.strokeStyle = p.falling ? `rgba(235,245,255,${(.35 + .6 * l) * p.a})` : 'rgba(225,238,255,.5)';
        g.stroke();
      }
      // impact flash and crack lines racing out of the hit point
      if (tt < CRACK + 160) {
        const k = Math.min(1, tt / CRACK);
        g.save(); g.globalCompositeOperation = 'lighter';
        const fl = g.createRadialGradient(cx, cy, 0, cx, cy, 120 + 260 * k);
        fl.addColorStop(0, `rgba(255,255,255,${.85 * (1 - k * .7)})`); fl.addColorStop(1, 'rgba(120,170,255,0)');
        g.fillStyle = fl; g.fillRect(0, 0, W, H);
        g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.3;
        for (const a of ang) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * diag * .6 * k, cy + Math.sin(a) * diag * .6 * k); g.stroke(); }
        g.restore();
      }
      if (tt < END) raf = requestAnimationFrame(frame); else cv.remove();
    }
    raf = requestAnimationFrame(frame);
    setTimeout(() => { cancelAnimationFrame(raf); cv.remove(); }, END + 300);   // safety net
  };
})();
