/* SCHOLI knowledge orb: a lightweight 3D network sphere wrapped around the real owl logo.
 * Canvas layers: halo, rear orbital arcs, spherical mesh and book nodes, foreground orbits.
 * The CSS halo remains visible without canvas; animation pauses on sign-in and hidden tabs.
 */
(() => {
  const cv = document.getElementById('chatSphere');
  if (!cv) return;
  const dialog = cv.closest('dialog');
  const stage = cv.closest('#chatOrbStage') || cv.parentElement;
  const g = cv.getContext('2d');
  if (!g || !dialog || !stage) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width:860px)').matches;
  const lite = document.documentElement?.classList.contains('lite') ?? false;
  const N = lite ? 66 : compact ? 86 : 178;
  const TAU = Math.PI * 2, GA = Math.PI * (3 - Math.sqrt(5));
  const points = [], edges = [], seen = new Set();
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = GA * i;
    points.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, book: i % 11 === 0, phase: i * GA });
  }
  for (let i = 0; i < N; i++) {
    const p = points[i], nearest = [];
    for (let j = 0; j < N; j++) if (i !== j) {
      const q = points[j];
      nearest.push([j, (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2]);
    }
    nearest.sort((a, b) => a[1] - b[1]);
    for (const [j] of nearest.slice(0, 3)) {
      const key = Math.min(i, j) * N + Math.max(i, j);
      if (!seen.has(key)) { seen.add(key); edges.push([i, j]); }
    }
  }
  // Two inclined orbital rings are stationary in 3D; their luminous satellites travel around the logo.
  const rings = [
    { radius: 1.17, inclination: .92, azimuth: -.52, color: [86, 205, 255], speed: .46 },
    { radius: 1.25, inclination: 1.25, azimuth: .50, color: [243, 196, 102], speed: -.34 }
  ];
  let W = 0, H = 0, D = 1, radius = 0, cx = 0, cy = 0;
  let elapsed = 0, spin = .55, mx = 0, my = 0, tx = 0, ty = 0, raf = 0, previous = 0;
  const rgba = (rgb, a) => 'rgba(' + rgb.join(',') + ',' + clamp(a, 0, 1).toFixed(3) + ')';

  function measure() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return false;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== W || h !== H || d !== D) {
      W = w; H = h; D = d;
      cv.width = Math.round(W * D); cv.height = Math.round(H * D);
      cx = W / 2; cy = H / 2; radius = Math.min(W, H) * .355;
    }
    return true;
  }
  function project(p, ax, ay) {
    const ca = Math.cos(ay), sa = Math.sin(ay), cb = Math.cos(ax), sb = Math.sin(ax);
    const x = p.x * ca + p.z * sa;
    const depth = -p.x * sa + p.z * ca;
    const y = p.y * cb - depth * sb, z = p.y * sb + depth * cb;
    const f = 1 / (1 - z * .19);
    return { x: cx + x * radius * f, y: cy + y * radius * f, z, f, d: clamp((z + 1) / 2, 0, 1), book: p.book, phase: p.phase };
  }
  function ringPoint(r, a) {
    const u = Math.cos(a) * r.radius, v = Math.sin(a) * r.radius;
    const y = v * Math.cos(r.inclination), z = v * Math.sin(r.inclination);
    return { x: u * Math.cos(r.azimuth) - y * Math.sin(r.azimuth), y: u * Math.sin(r.azimuth) + y * Math.cos(r.azimuth), z };
  }
  function circle(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function line(a, b, style, width) {
    g.strokeStyle = style; g.lineWidth = width;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }

  function draw() {
    if (!measure()) return;
    const ax = .32 + my * .19, ay = spin + mx * .35;
    const staticFrame = motion.matches, t = staticFrame ? 0 : elapsed;
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    const glow = g.createRadialGradient(cx, cy, radius * .2, cx, cy, radius * 1.36);
    glow.addColorStop(0, 'rgba(55,161,255,.10)');
    glow.addColorStop(.54, 'rgba(30,117,184,.14)');
    glow.addColorStop(.77, 'rgba(69,200,246,.12)');
    glow.addColorStop(1, 'rgba(30,147,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);

    const projectedRings = rings.map(r => ({
      ...r, nodes: Array.from({ length: 81 }, (_, j) => project(ringPoint(r, j / 80 * TAU), .23 + my * .12, mx * .18))
    }));
    function orbit(front) {
      for (const r of projectedRings) {
        for (let j = 1; j < r.nodes.length; j++) {
          const a = r.nodes[j - 1], b = r.nodes[j], z = (a.z + b.z) / 2;
          if ((z >= 0) !== front) continue;
          line(a, b, rgba(r.color, front ? .63 + .25 * clamp(z, 0, 1) : .16), front ? 1.5 : .8);
        }
        const p = project(ringPoint(r, .7 + r.azimuth + t * r.speed), .23 + my * .12, mx * .18);
        if ((p.z >= 0) !== front) continue;
        g.shadowColor = rgba(r.color, .96); g.shadowBlur = compact ? 6 : 11;
        g.fillStyle = rgba(r.color, front ? 1 : .45);
        circle(p.x, p.y, (compact ? 2.4 : 3.3) * p.f); g.fill(); g.shadowBlur = 0;
      }
    }
    orbit(false);

    // Glass shell; the original mesh is visible all the way around the center badge.
    const shell = g.createRadialGradient(cx - radius * .26, cy - radius * .29, radius * .08, cx, cy, radius);
    shell.addColorStop(0, 'rgba(65,165,238,.14)');
    shell.addColorStop(.7, 'rgba(33,114,163,.065)');
    shell.addColorStop(.92, 'rgba(67,176,211,.12)');
    shell.addColorStop(1, 'rgba(102,217,247,.27)');
    g.fillStyle = shell; circle(cx, cy, radius); g.fill();
    const rim = g.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    rim.addColorStop(0, 'rgba(137,228,255,.92)'); rim.addColorStop(.42, 'rgba(74,178,246,.28)');
    rim.addColorStop(.78, 'rgba(105,214,239,.58)'); rim.addColorStop(1, 'rgba(247,200,108,.88)');
    g.strokeStyle = rim; g.lineWidth = compact ? 1 : 1.4; circle(cx, cy, radius); g.stroke();

    const S = points.map(p => project(p, ax, ay));
    for (const [i, j] of edges) {
      const a = S[i], b = S[j], d = (a.d + b.d) / 2;
      line(a, b, rgba([110, 193, 239], .08 + d * d * .34), compact ? .65 : .9);
    }
    // Gold book-shaped nodes and cyan ideas; nearer points have stronger luminosity.
    for (const p of S.slice().sort((a, b) => a.z - b.z)) {
      const twinkle = staticFrame ? 1 : .78 + .22 * Math.sin(t * 1.6 + p.phase);
      const alpha = (.28 + p.d * .68) * twinkle;
      if (p.book) {
        const w = (compact ? 2.8 : 4.8) * p.f, h = w * .78;
        g.fillStyle = rgba([250, 199, 93], alpha);
        g.fillRect(p.x - w / 2, p.y - h / 2, w, h);
        if (!compact && p.d > .55) line({ x: p.x, y: p.y - h / 2 }, { x: p.x, y: p.y + h / 2 }, 'rgba(32,39,55,.68)', .6);
      } else {
        g.fillStyle = rgba([150, 244, 235], alpha);
        circle(p.x, p.y, (compact ? .8 : 1.25) * p.f); g.fill();
      }
    }
    // A small number of moving sparks traverse the linked knowledge points.
    for (let k = 0; k < 5; k++) {
      const [i, j] = edges[(k * 53 + 17) % edges.length], a = S[i], b = S[j];
      const f = staticFrame ? .42 : (t * (.14 + k * .025) + k * .2) % 1;
      g.fillStyle = rgba([255, 216, 128], .32 + (a.d + b.d) * .28);
      circle(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, compact ? 1.1 : 1.8); g.fill();
    }
    orbit(true);
  }

  function running() { return dialog.open && !document.hidden && !motion.matches; }
  function frame(now) {
    raf = 0;
    if (!running()) return;
    if (!previous || now - previous >= 32) {
      const dt = previous ? Math.min(64, now - previous) / 1000 : 0;
      previous = now; elapsed += dt; spin += dt * .17;
      mx += (tx - mx) * .10; my += (ty - my) * .10;
      draw();
    }
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; previous = 0;
    if (!dialog.open || document.hidden) return;
    if (motion.matches) { mx = my = tx = ty = 0; draw(); }
    else { draw(); raf = requestAnimationFrame(frame); }
  }
  stage.addEventListener('pointermove', e => {
    if (motion.matches) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width && rect.height) { tx = clamp((e.clientX - rect.left) / rect.width - .5, -.5, .5); ty = clamp((e.clientY - rect.top) / rect.height - .5, -.5, .5); }
  }, { passive: true });
  stage.addEventListener('pointerleave', () => { tx = ty = 0; }, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (dialog.open && !document.hidden) draw(); }).observe(stage);
  window.addEventListener('resize', () => { if (dialog.open && !document.hidden) draw(); }, { passive: true });
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener?.('change', sync);
  new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  sync();
})();
