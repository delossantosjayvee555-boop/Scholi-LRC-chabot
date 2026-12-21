/* SCHOLINEXUS: scenic backgrounds that follow the module, parallax, reactive particles, day/night,
   optional ambient sound, knowledge constellation and owl reactions. No dependencies, no network.
   Replaces the old scholi-motion canvases when loaded before scholi-motion.js. */
(function () {
  'use strict';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MAP = { 'index': 'library', 'discover': 'network', 'academic': 'manuscripts', 'catalog': 'shelves', 'reading-list': 'shelves', 'toolkit': 'tree', 'teacher': 'manuscripts', 'documents': 'scan', 'framework': 'nodes', 'library-studio': 'workspace', 'reservation': 'workspace', 'reservation-card': 'workspace', 'requests-admin': 'workspace', 'writing': 'writing', '404': 'library' };
  const page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
  let scene = (document.currentScript && document.currentScript.dataset.scene) || MAP[page] || 'library', prev = scene, fade = 1;
  let night = ls('scholi_nexus_theme') ? ls('scholi_nexus_theme') === 'night' : (new Date().getHours() >= 18 || new Date().getHours() < 6);
  // The homepage opens with the animated library scene; the dock's first button switches it off.
  let scenic = ls('scholi_nexus_scenic') ? ls('scholi_nexus_scenic') === 'on' : page === 'index';
  let on = ls('scholi_motion') ? ls('scholi_motion') === 'on' : !reduce;
  let W = 0, H = 0, mx = .5, my = .5, sx = 0, sy = 0, px = -999, py = -999, cv, x, raf = 0, last = 0;
  const R = (i, k) => { const v = Math.sin(i * 127.1 + (k || 0) * 311.7) * 43758.5453; return v - Math.floor(v); };
  const pal = () => night ? { a: '#d4af37', b: '#22d3ee', d: '#050b1f', m: '#0b1d3f' } : { a: '#b9861b', b: '#1a49a8', d: '#f7f0df', m: '#ead9b3' };
  const bg = (c1, c2) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  function books(y, h, seed, off, cols, al) { x.globalAlpha = al; for (let i = 0, p = -40 + off; p < W + 40; i++) { const w = 14 + R(i, seed) * 18, bh = h * (.68 + R(i, seed + 1) * .32); x.fillStyle = cols[Math.floor(R(i, seed + 2) * cols.length)]; x.fillRect(p, y - bh, w - 2, bh); p += w; } x.globalAlpha = 1; x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, y, W, 5); }
  function rays(t, c) { for (let i = 0; i < 5; i++) { const X = W * (.1 + i * .2) + Math.sin(t / 3 + i) * 30; x.fillStyle = c; x.globalAlpha = .07 + .03 * Math.sin(t + i); x.beginPath(); x.moveTo(X, 0); x.lineTo(X + 60, 0); x.lineTo(X - W * .12, H); x.lineTo(X - W * .2, H); x.fill(); } x.globalAlpha = 1; }
  function net(t, p, n, dist) { x.lineWidth = 1; const pos = []; for (let i = 0; i < n; i++) pos.push([(R(i, 1) + Math.sin(t / 4 + i) * .02) * W + sx * 30, (R(i, 2) + Math.cos(t / 5 + i) * .02) * H + sy * 30]); for (let i = 0; i < n; i++) { for (let j = i + 1; j < n; j++) { const d = Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]); if (d < dist) { x.strokeStyle = p.b; x.globalAlpha = (1 - d / dist) * .45; x.beginPath(); x.moveTo(pos[i][0], pos[i][1]); x.lineTo(pos[j][0], pos[j][1]); x.stroke(); } } x.globalAlpha = 1; x.fillStyle = i % 5 ? p.b : p.a; x.beginPath(); x.arc(pos[i][0], pos[i][1], 2.5 + R(i, 3) * 2.5 * (1 + .3 * Math.sin(t * 2 + i)), 0, 7); x.fill(); } }
  function tree(X, Y, l, a, d, t, p) { if (d > 8) return; const nx = X + Math.cos(a) * l, ny = Y + Math.sin(a) * l; x.strokeStyle = night ? '#6b5a2a' : '#7a5a2a'; x.lineWidth = (9 - d) * 1.1; x.beginPath(); x.moveTo(X, Y); x.lineTo(nx, ny); x.stroke(); if (d > 5) { x.fillStyle = d % 2 ? p.a : p.b; x.beginPath(); x.arc(nx, ny, 3 + 1.4 * Math.sin(t * 2 + nx), 0, 7); x.fill(); } const sw = Math.sin(t / 2 + d) * .04; tree(nx, ny, l * .78, a - .38 + sw, d + 1, t, p); tree(nx, ny, l * .78, a + .38 + sw, d + 1, t, p); }
  function flying(t, p) {
    for (let i = 0; i < 14; i++) {
      const s = 12 + R(i, 21) * 16, span = H + 120, Y = H + 60 - ((R(i, 22) * span + t * (18 + R(i, 23) * 30)) % span), X = R(i, 24) * W + Math.sin(t / 2 + i) * 36 + sx * 40, flap = .35 + .3 * Math.sin(t * 3 + i * 2);
      x.save(); x.translate(X, Y); x.rotate(Math.sin(t / 3 + i) * .35); x.globalAlpha = .8;
      x.fillStyle = [p.a, p.b, '#c0367a', '#1f9d6b'][i % 4]; x.beginPath(); x.moveTo(0, 0); x.lineTo(-s, -s * flap); x.lineTo(-s, s * (.7 - flap)); x.lineTo(0, s * .7); x.lineTo(s, s * (.7 - flap)); x.lineTo(s, -s * flap); x.closePath(); x.fill();
      x.fillStyle = '#fffdf6'; x.beginPath(); x.moveTo(0, 3); x.lineTo(-s * .85, -s * flap + 3); x.lineTo(-s * .85, s * (.6 - flap)); x.lineTo(0, s * .6); x.lineTo(s * .85, s * (.6 - flap)); x.lineTo(s * .85, -s * flap + 3); x.closePath(); x.fill(); x.restore();
    }
    for (let i = 0; i < 26; i++) { const X = R(i, 31) * W, Y = R(i, 32) * H, k = Math.max(0, Math.sin(t * 1.6 + i * 1.7)), r = 2 + k * 7; x.strokeStyle = night ? '#ffd966' : '#c98f00'; x.globalAlpha = k * .9; x.lineWidth = 1.6; x.beginPath(); x.moveTo(X - r, Y); x.lineTo(X + r, Y); x.moveTo(X, Y - r); x.lineTo(X, Y + r); x.stroke(); }
    x.globalAlpha = 1;
  }
  const SC = {
    library: (t, p) => { bg(p.d, p.m); rays(t, p.a); books(H * .62, H * .3, 1, sx * 10, [p.m, '#16294d', '#1d3560'], .7); books(H * .82, H * .4, 5, sx * 30, night ? ['#0a1330', '#13244a', '#0e1a3a'] : ['#8a5a2b', '#a9783f', '#6b4423'], .85); books(H * 1.02, H * .5, 9, sx * 60, night ? ['#050b1f', '#0a1330'] : ['#4a2e14', '#3a2410'], .95); flying(t, p); },
    network: (t, p) => { bg(p.d, p.m); net(t, p, 36, 170); },
    manuscripts: (t, p) => { bg(p.d, p.m); for (let i = 0; i < 16; i++) { const X = R(i, 1) * W + sx * (20 + i * 3), Y = ((R(i, 2) * H - t * (12 + i * 2)) % (H + 140) + H + 140) % (H + 140) - 70, w = 70 + R(i, 3) * 40; x.save(); x.translate(X, Y); x.rotate(Math.sin(t / 3 + i) * .4); x.globalAlpha = .5; x.fillStyle = night ? '#e8eefc' : '#fffdf6'; x.fillRect(-w / 2, -w * .65, w, w * 1.3); x.fillStyle = p.a; for (let k = 0; k < 6; k++) x.fillRect(-w / 2 + 8, -w * .65 + 10 + k * 11, w * (.5 + R(k, i) * .4), 3); x.restore(); } x.globalAlpha = 1; },
    shelves: (t, p) => { bg(night ? '#1a1208' : '#ecd2a6', night ? '#2e1e0e' : '#b98a55'); for (let r = 0; r < 4; r++) books(H * (.28 + r * .22), H * .17, r * 3 + 2, sx * (8 + r * 6), ['#6e2b2b', '#2b4a6e', '#2b6e4a', '#a8822b', '#4a2b6e', '#7a4a2b'], 1); },
    tree: (t, p) => { bg(p.d, p.m); tree(W / 2 + sx * 20, H * 1.02, H * .17, -Math.PI / 2, 0, t, p); },
    scan: (t, p) => { bg(p.d, p.m); const w = Math.min(W * .5, 340), h = w * 1.3, X = W / 2 - w / 2 + sx * 20, Y = H / 2 - h / 2, k0 = (t * .4) % 1, sy2 = Y + k0 * h; x.fillStyle = night ? '#dfe8fb' : '#fffaf0'; x.globalAlpha = .85; x.fillRect(X, Y, w, h); x.globalAlpha = 1; for (let k = 0; k < 14; k++) { const yy = Y + 20 + k * (h - 40) / 14; x.fillStyle = yy < sy2 ? (R(k, 4) > .7 ? '#ef4444' : '#7b8aa8') : '#c7cfe0'; x.fillRect(X + 16, yy, (w - 32) * (.5 + R(k, 2) * .5), 5); } x.fillStyle = p.b; x.fillRect(X - 10, sy2, w + 20, 3); },
    nodes: (t, p) => { bg(p.d, p.m); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const X = W * (.15 + i * .14) + sx * 25, Y = H * (.2 + j * .2) + sy * 25, gap = i === 3 && j === 1; if (i < 5) { x.strokeStyle = p.b; x.globalAlpha = .35; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + W * .14, Y + (j < 3 && R(i, j) > .5 ? H * .2 : 0)); x.stroke(); } x.globalAlpha = 1; x.fillStyle = gap ? p.a : p.b; x.beginPath(); x.arc(X, Y, gap ? 8 + 4 * Math.sin(t * 3) : 5, 0, 7); x.fill(); } },
    games: (t) => { bg('#2b1055', '#0e7490'); for (let i = 0; i < 30; i++) { const X = R(i, 1) * W + sx * (10 + i), Y = ((R(i, 2) * H - t * (25 + i * 3)) % (H + 100) + H + 100) % (H + 100) - 50, r = 14 + R(i, 3) * 34; x.fillStyle = 'hsla(' + R(i, 4) * 360 + ',90%,65%,.45)'; x.beginPath(); x.arc(X + Math.sin(t + i) * 20, Y, r, 0, 7); x.fill(); } },
    workspace: (t, p) => { bg(night ? '#03060f' : '#eaf0fb', night ? '#071a33' : '#cfdcf3'); for (let i = 0; i < 40; i++) { const X = i / 40 * W + sx * 10; for (let k = 0; k < 12; k++) { const Y = (t * 60 * (.5 + R(i, 1)) + k * 28 + R(i, 2) * H) % H; x.fillStyle = 'rgba(' + (night ? '34,211,238' : '26,73,168') + ',' + ((1 - k / 12) * .45) + ')'; x.fillRect(X, Y - k * 14, 2, 10); } } x.strokeStyle = 'rgba(212,175,55,.35)'; for (let i = 0; i < 5; i++) x.strokeRect(W * (.1 + i * .17) + sx * 30, H * (.25 + .1 * Math.sin(i)), W * .14, H * .3); },
    writing: (t, p) => { bg(night ? '#10192e' : '#fbf6ea', night ? '#0b1224' : '#efe3c8'); const w = Math.min(W * .6, 420), X = W / 2 - w / 2 + sx * 12, Y = H * .16; x.globalAlpha = .6; x.fillStyle = night ? '#1a2744' : '#fffdf6'; x.fillRect(X, Y, w, H * .62); x.globalAlpha = 1; x.fillStyle = p.a; for (let k = 0; k < 9; k++) { const L = ((t * .8) % 12) - k; if (L > 0) x.fillRect(X + 24, Y + 34 + k * 28, Math.min(1, L) * (w - 48) * (.6 + R(k, 5) * .4), 3); } }
  };
  const pts = []; for (let i = 0; i < 70; i++) pts.push({ x: Math.random() * 1200, y: Math.random() * 800, vx: 0, vy: 0, r: Math.random() * 2 + .5 });
  function parts(t) { const p = pal(), nt = scenic && night; pts.forEach((q) => { const dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy); if (d > 0 && d < 130) { q.vx += dx / d * .4; q.vy += dy / d * .4; } q.vx *= .97; q.vy *= .97; q.x += q.vx + Math.sin(t + q.r) * .2; q.y += q.vy - .15; if (q.y < -5) q.y = H + 5; if (q.x < 0) q.x = W; if (q.x > W) q.x = 0; x.fillStyle = nt && q.r > 1.4 ? p.b : p.a; x.globalAlpha = nt ? .7 : .35; x.beginPath(); x.arc(q.x, q.y, q.r, 0, 7); x.fill(); }); x.globalAlpha = 1; }
  function draw(t) { const p = pal(); sx += ((mx - .5) - sx) * .06; sy += ((my - .5) - sy) * .06; const rs = document.documentElement.style; rs.setProperty('--nx-x', sx.toFixed(3)); rs.setProperty('--nx-y', sy.toFixed(3)); if (!scenic) { x.clearRect(0, 0, W, H); parts(t); return; } if (fade < 1) { fade = Math.min(1, fade + .03); SC[prev](t, p); x.globalAlpha = fade; SC[scene](t, p); x.globalAlpha = 1; } else SC[scene](t, p); if (!night) { x.fillStyle = 'rgba(247,243,232,.38)'; x.fillRect(0, 0, W, H); } parts(t); }
  function loop(ts) { raf = 0; if (!on || !scenic || document.hidden || document.body.classList.contains('chatting')) return; if (ts - last > (document.documentElement.classList.contains('lite') ? 100 : 50)) { last = ts; draw(ts / 1000); } raf = requestAnimationFrame(loop); }
  function start() { if (!cv || document.hidden) return; if (on && scenic && !document.body.classList.contains('chatting')) { if (!raf) raf = requestAnimationFrame(loop); } else { if (raf) cancelAnimationFrame(raf); raf = 0; fade = 1; draw(2); } }
  function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; if (!on) draw(2); }
  function setScene(s) { if (!SC[s] || s === scene) return; prev = scene; scene = s; fade = 0; sound.page(); start(); }
  function theme() { const c = document.documentElement.classList; c.toggle('nx-scenic', scenic); c.toggle('nx-night', scenic && night); c.toggle('nx-day', scenic && !night); if (cv && !on) draw(2); }
  const sound = (function () { let ac, nodes = [], onS = false; return { page() { if (!onS || !ac) return; const b = ac.createBuffer(1, ac.sampleRate * .35, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = b; f.type = 'bandpass'; f.frequency.value = 2500; g.gain.value = .12; n.connect(f); f.connect(g); g.connect(ac.destination); n.start(); }, toggle() { onS = !onS; if (onS) { ac = new (window.AudioContext || window.webkitAudioContext)(); const m = ac.createGain(); m.gain.value = .03; m.connect(ac.destination); [220, 277.2, 329.6, 440].forEach((fq, i) => { const o = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(); o.frequency.value = fq; l.frequency.value = .07 + i * .03; lg.gain.value = .4; g.gain.value = .5; l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(m); o.start(); l.start(); }); } else if (ac) { ac.close(); ac = null; } return onS; } }; })();
  const SUBS = [['000', 'Computer Science & Information', 'Where catalogs, computers and the web begin.'], ['100', 'Philosophy & Psychology', 'How we think, reason and behave.'], ['200', 'Religion', 'Beliefs, faiths and traditions.'], ['300', 'Social Sciences', 'Society, education, law and economics.'], ['400', 'Language', 'Grammar, linguistics and dictionaries.'], ['500', 'Science & Mathematics', 'Nature, numbers and discovery.'], ['600', 'Technology', 'Medicine, engineering and applied science.'], ['700', 'Arts & Recreation', 'Music, sports, painting and design.'], ['800', 'Literature', 'Poetry, drama, fiction and essays.'], ['900', 'History & Geography', 'Places and the story of humanity.']];
  function constellation() {
    const o = document.createElement('div'); o.className = 'nx-cons'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Knowledge constellation');
    const pos = SUBS.map((s, i) => [400 + Math.cos(i / 10 * 6.283) * 240, 230 + Math.sin(i / 10 * 6.283) * 170]); let h = '<svg viewBox="0 0 800 460">';
    pos.forEach((a, i) => [1, 3, 7].forEach((k) => { const b = pos[(i + k) % 10]; h += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>'; }));
    SUBS.forEach((s, i) => { h += '<g class="nd" tabindex="0" data-i="' + i + '"><circle cx="' + pos[i][0] + '" cy="' + pos[i][1] + '" r="11"/><text x="' + pos[i][0] + '" y="' + (pos[i][1] - 18) + '" text-anchor="middle">' + s[0] + '</text></g>'; });
    o.innerHTML = h + '</svg><div class="nx-info nx-glass">Select a subject to explore.</div><button type="button" class="nx-x">✕ Close</button>';
    const pick = (g) => { o.querySelectorAll('.nd').forEach((z) => z.classList.remove('sel')); g.classList.add('sel'); const s = SUBS[g.dataset.i]; o.querySelector('.nx-info').innerHTML = '<b>' + s[0] + ' — ' + s[1] + '</b><br>' + s[2] + '<br><a href="/academic.html?class=' + s[0] + '#ddc">Explore in the DDC Tutor →</a> · <a href="/catalog.html">Browse the catalog →</a>'; sound.page(); };
    o.querySelectorAll('.nd').forEach((g) => { g.onclick = () => pick(g); g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(g); } }; });
    o.querySelector('.nx-x').onclick = () => o.remove(); document.body.appendChild(o);
  }
  function owl() {
    const log = document.getElementById('log'); if (!log) return; const w = document.querySelector('.owl-wrap'); if (!w) return; let t;
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (!n.classList) return; if (n.classList.contains('me')) { clearTimeout(t); w.classList.remove('nx-done'); w.classList.add('nx-think'); } else if (n.classList.contains('bot')) { w.classList.remove('nx-think'); w.classList.add('nx-done'); t = setTimeout(() => w.classList.remove('nx-done'), 1800); } }))).observe(log, { childList: true });
  }
  function dock() {
    const d = document.createElement('div'); d.className = 'nx-dock nx-glass';
    const mk = (txt, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.title = label; b.setAttribute('aria-label', label); b.onclick = () => fn(b); d.appendChild(b); return b; };
    let ob, sb; const setMode = (v) => { scenic = v; ls('scholi_nexus_scenic', v ? 'on' : 'off'); ob.classList.toggle('on', !v); sb.classList.toggle('on', v); ob.setAttribute('aria-pressed', String(!v)); sb.setAttribute('aria-pressed', String(v)); theme(); start(); if (!on) draw(2); };
    ob = mk('🏛', 'Background: Original ScholiNexus design', () => setMode(false)); sb = mk('🎞', 'Background: Nexus scenic design (animated library scenes, glass panels)', () => setMode(true));
    ob.classList.toggle('on', !scenic); sb.classList.toggle('on', scenic); ob.setAttribute('aria-pressed', String(!scenic)); sb.setAttribute('aria-pressed', String(scenic));
    const nb = mk(night ? '☾' : '☀', 'Day or night (Nexus scenic design)', (b) => { night = !night; ls('scholi_nexus_theme', night ? 'night' : 'day'); b.textContent = night ? '☾' : '☀'; if (!scenic) setMode(true); else { theme(); if (!on) draw(2); } });
    const NM = { library: 'Cinematic library', network: 'Digital knowledge network', manuscripts: 'Floating manuscripts', shelves: 'Traditional bookshelves', tree: 'Knowledge tree', scan: 'Document scanning', nodes: 'Interconnected research nodes', games: 'Colorful learning universe', workspace: 'Information management center', writing: 'Scholarly workspace' };
    mk('🖼', 'Next scenic background (cycles all 10 scenes)', () => { const k = Object.keys(SC), nx = k[(k.indexOf(scene) + 1) % k.length]; if (!scenic) setMode(true); setScene(nx); ls('scholi_nexus_scene_' + page, nx); const t = document.createElement('div'); t.className = 'nx-toast nx-glass'; t.textContent = '🖼 ' + NM[nx]; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); });
    mk('♪', 'Toggle ambient sound', (b) => b.classList.toggle('on', sound.toggle()));
    mk(on ? '❚❚' : '▶', 'Pause or play background motion', (b) => { on = !on; ls('scholi_motion', on ? 'on' : 'off'); b.textContent = on ? '❚❚' : '▶'; start(); });
    mk('✦', 'Open the knowledge constellation', constellation); mk('📚', 'Research Hub: sources and Filipiniana', () => { location.href = '/research-hub.html'; }); mk('🎬', 'Watch the ScholiNexus film', () => { location.href = '/film.html'; }); document.body.appendChild(d);
    picker({ NM, nb, setMode, pick: (k) => { if (!scenic) setMode(true); setScene(k); ls('scholi_nexus_scene_' + page, k); if (!on) { fade = 1; draw(2); } } });
  }
  // The header's Display button: choose the scenery by name.
  function picker(api) {
    const btn = document.getElementById('fxBtn'); if (!btn) return;
    const m = document.createElement('div'); m.className = 'nx-menu'; m.id = 'nxMenu'; m.hidden = true; m.setAttribute('role', 'group'); m.setAttribute('aria-label', 'Scenery options');
    const ICON = { library: '📚', network: '🌐', manuscripts: '📜', shelves: '🗄️', tree: '🌳', scan: '📄', nodes: '🔗', games: '🎈', workspace: '💻', writing: '✍️' };
    const add = (parent, text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => { fn(); mark(); }; parent.appendChild(b); return b; };
    const head = document.createElement('b'); head.textContent = 'Choose the scenery'; m.appendChild(head);
    const grid = document.createElement('div'); grid.className = 'nx-scenes'; m.appendChild(grid);
    const items = Object.keys(SC).map((k) => [k, add(grid, ICON[k] + ' ' + api.NM[k], () => api.pick(k))]);
    const row = document.createElement('div'); row.className = 'nx-row'; m.appendChild(row);
    const plain = add(row, '🏛 Plain background', () => api.setMode(false));
    const time = add(row, '', () => api.nb.click());
    function mark() {
      items.forEach(([k, b]) => b.setAttribute('aria-pressed', String(scenic && k === scene)));
      plain.setAttribute('aria-pressed', String(!scenic));
      time.textContent = night ? '☀ Switch to day' : '☾ Switch to night';
    }
    const show = (v) => { m.hidden = !v; btn.setAttribute('aria-expanded', String(v)); btn.setAttribute('aria-pressed', String(v)); document.body.classList.toggle('fxopen', v); if (v) mark(); };
    btn.setAttribute('aria-controls', 'nxMenu'); btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => show(m.hidden));
    document.addEventListener('click', (e) => { if (!m.hidden && !m.contains(e.target) && !btn.contains(e.target) && !e.target.closest('.nx-dock')) show(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) { show(false); btn.focus(); } });
    document.body.appendChild(m);
  }
  function init() {
    cv = document.createElement('canvas'); cv.className = 'nx-canvas'; cv.setAttribute('aria-hidden', 'true'); document.body.insertBefore(cv, document.body.firstChild); x = cv.getContext('2d'); if (!x) return;
    { const sv = ls('scholi_nexus_scene_' + page); if (sv && SC[sv]) { scene = prev = sv; } } size(); theme(); dock(); owl(); start();
    addEventListener('resize', () => { size(); if (document.body.classList.contains('chatting')) draw(2); }); document.addEventListener('visibilitychange', start);
    let chatting = document.body.classList.contains('chatting'); new MutationObserver(() => { const next = document.body.classList.contains('chatting'); if (next !== chatting) { chatting = next; start(); } }).observe(document.body, {attributes:true,attributeFilter:['class']});
    addEventListener('pointermove', (e) => { mx = e.clientX / W; my = e.clientY / H; px = e.clientX; py = e.clientY; }, { passive: true });
    addEventListener('pointerdown', (e) => pts.forEach((q) => { const d = Math.hypot(q.x - e.clientX, q.y - e.clientY); if (d > 0 && d < 220) { q.vx += (q.x - e.clientX) / d * 6; q.vy += (q.y - e.clientY) / d * 6; } }), { passive: true });
  }
  window.ScholiNexus = { scene: setScene, scenes: Object.keys(SC) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
