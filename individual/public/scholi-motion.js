/* Animated "bot-nexus" background: linked nodes, travelling light pulses and drifting books.
   Light on devices: 30 frames a second, paused in hidden tabs, still picture when reduced motion is requested.
   No dependencies. */
(function () {
  'use strict';
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  const read = () => { try { return localStorage.getItem('scholi_motion'); } catch (e) { return null; } };
  const write = (v) => { try { localStorage.setItem('scholi_motion', v); } catch (e) { /* ignore */ } };
  let on = read() ? read() === 'on' : !(reduce && reduce.matches);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const scenes = [];

  function scene(host, opt) {
    const c = document.createElement('canvas'); c.className = 'sm-canvas'; c.setAttribute('aria-hidden', 'true');
    host.insertBefore(c, host.firstChild);
    const g = c.getContext('2d'); if (!g) return;
    let w = 0, h = 0, nodes = [], pulses = [], books = [];
    function size() {
      const r = c.getBoundingClientRect(); if (!r.width || !r.height) return false;
      if (Math.round(r.width) === w && Math.round(r.height) === h) return true;
      w = Math.round(r.width); h = Math.round(r.height);
      const d = Math.min(window.devicePixelRatio || 1, 1.5); c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
      const n = Math.max(18, Math.min(opt.max, Math.round((w * h) / 17000)));
      nodes = Array.from({ length: n }, (_, i) => ({ x: rnd(0, w), y: rnd(0, h), vx: rnd(-.35, .35), vy: rnd(-.35, .35), r: rnd(1.6, 3.6), gold: i % 5 === 0, p: rnd(0, 6.3) }));
      books = Array.from({ length: w < 600 ? 4 : 8 }, () => ({ x: rnd(0, w), y: rnd(0, h), s: rnd(9, 18), v: rnd(.15, .4), p: rnd(0, 6.3) }));
      pulses = [];
      return true;
    }
    function book(b, t) {
      g.save(); g.translate(b.x + Math.sin(t / 1400 + b.p) * 14, b.y); g.rotate(Math.sin(t / 1900 + b.p) * .25);
      const flap = .22 + Math.sin(t / 420 + b.p) * .14, s = b.s;
      g.strokeStyle = opt.book; g.lineWidth = 1.4; g.beginPath();
      for (const dir of [-1, 1]) {
        g.moveTo(0, -s * .42); g.quadraticCurveTo(dir * s * .5, -s * (.42 + flap), dir * s, -s * (.2 + flap));
        g.lineTo(dir * s, s * (.45 - flap)); g.quadraticCurveTo(dir * s * .5, s * (.3 - flap), 0, s * .42);
      }
      g.moveTo(0, -s * .42); g.lineTo(0, s * .42); g.stroke(); g.restore();
    }
    function draw(t, move) {
      g.clearRect(0, 0, w, h);
      const reach = Math.min(150, Math.max(95, w / 8)), links = [];
      for (const n of nodes) {
        if (!move) continue;
        n.x += n.vx; n.y += n.vy;
        if (n.x < 0 || n.x > w) { n.vx = -n.vx; n.x = Math.max(0, Math.min(w, n.x)); }
        if (n.y < 0 || n.y > h) { n.vy = -n.vy; n.y = Math.max(0, Math.min(h, n.y)); }
      }
      g.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < reach) { g.strokeStyle = 'rgba(' + opt.line + ',' + ((1 - d / reach) * opt.alpha).toFixed(3) + ')'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); links.push([a, b]); }
      }
      if (move && links.length && pulses.length < 9 && Math.random() < .14) { const l = links[Math.floor(Math.random() * links.length)]; pulses.push({ a: l[0], b: l[1], k: 0 }); }
      pulses = pulses.filter((p) => p.k < 1);
      for (const p of pulses) {
        const x = p.a.x + (p.b.x - p.a.x) * p.k, y = p.a.y + (p.b.y - p.a.y) * p.k;
        g.fillStyle = 'rgba(242,183,5,.25)'; g.beginPath(); g.arc(x, y, 7, 0, 6.3); g.fill();
        g.fillStyle = '#f2b705'; g.beginPath(); g.arc(x, y, 2.6, 0, 6.3); g.fill();
        if (move) p.k += .025;
      }
      for (const n of nodes) {
        const glow = 1 + Math.sin(t / 700 + n.p) * .3;
        g.fillStyle = n.gold ? 'rgba(242,183,5,.85)' : opt.dot; g.beginPath(); g.arc(n.x, n.y, n.r * glow, 0, 6.3); g.fill();
      }
      for (const b of books) { if (move) { b.y -= b.v; if (b.y < -24) { b.y = h + 24; b.x = rnd(0, w); } } book(b, t); }
    }
    scenes.push({ size, draw });
  }

  let last = 0, frame = 0;
  function loop(t) {
    frame = 0;
    if (!active()) return;
    if (t - last > 66) { last = t; scenes.forEach((s) => { if (s.size()) s.draw(t, true); }); }
    frame = requestAnimationFrame(loop);
  }
  const still = () => scenes.forEach((s) => { if (s.size()) s.draw(0, false); });
  const active = () => on && !document.hidden && !document.documentElement.classList.contains('nx-scenic') && !document.body.classList.contains('chatting');
  const start = () => { if (active()) { if (!frame) frame = requestAnimationFrame(loop); } else { if (frame) cancelAnimationFrame(frame); frame = 0; if (!document.hidden && !document.documentElement.classList.contains('nx-scenic')) still(); } };

  function init() {
    scene(document.body, { max: 70, line: '26,73,168', alpha: .38, dot: 'rgba(26,73,168,.55)', book: 'rgba(11,42,91,.3)' });
    const hero = document.getElementById('hero') || document.querySelector('.hero');
    if (hero) scene(hero, { max: 55, line: '190,214,255', alpha: .34, dot: 'rgba(255,255,255,.6)', book: 'rgba(255,217,102,.4)' });
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sm-toggle';
    const label = () => { b.innerHTML = (on ? '❚❚' : '▶') + '<span> ' + (on ? 'Pause' : 'Play') + ' motion</span>'; b.setAttribute('aria-label', (on ? 'Pause' : 'Play') + ' background motion'); b.setAttribute('aria-pressed', String(!on)); };
    b.onclick = () => { on = !on; write(on ? 'on' : 'off'); label(); start(); };
    label(); document.body.appendChild(b);
    document.addEventListener('visibilitychange', start);
    let wasActive = active(); const observer = new MutationObserver(() => { const next = active(); if (next !== wasActive) { wasActive = next; start(); } });
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']}); observer.observe(document.body,{attributes:true,attributeFilter:['class']});
    window.addEventListener('resize', () => { if (!on) still(); });
    start();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
