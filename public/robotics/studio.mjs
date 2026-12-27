import { TYPES, SHAPES, MATERIALS, PATTERNS, TEMPLATES, part, check, SHAPEABLE, PERSONALITIES, greeting } from './design.mjs';
const $ = (s) => document.querySelector(s);
const KEY = 'rlab-design';
export async function startStudio() {
  const T = await import('/vendor/three/three.module.js');
  const canvas = $('#studio'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.1, 60), robot = new T.Group();
  const sun = new T.DirectionalLight(0xffffff, 2); sun.position.set(3, 6, 5);
  const grid = new T.GridHelper(8, 16, 0x7dd3fc, 0xbae6fd); grid.position.y = -1.5;
  scene.add(new T.HemisphereLight(0xffffff, 0x94a3b8, 1.6), sun, grid, robot);
  let parts = [], sel = -1, yaw = 0.5, pitch = 0.3, dist = 9, drag = null;
  const undo = [], redo = [];
  let persona = 'Helpful';
  $('#persona').replaceChildren(...Object.keys(PERSONALITIES).map((k) => new Option(k, k)));
  try { const d = JSON.parse(localStorage.getItem(KEY)); parts = d.parts.map((p) => part(p.type, [p.x, p.y, p.z], p)); $('#rname').value = d.name; $('#rpurpose').value = d.purpose; if (d.personality) persona = d.personality; } catch { parts = TEMPLATES['Land rover'](); }
  $('#persona').value = PERSONALITIES[persona] ? persona : 'Helpful';
  const texture = (color, pattern) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffffffb0';
    for (let i = 0; i < 4; i++) if (pattern === 'stripes') g.fillRect(i * 16, 0, 7, 64); else for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(i * 16 + 8, j * 16 + 8, 4, 0, 7); g.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  };
  const geometry = (p) => {
    const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h) => new T.CylinderGeometry(a, b, h, 24), ball = (r) => new T.SphereGeometry(r, 24, 16);
    if (SHAPEABLE.includes(p.type)) {
      const [w, h, d] = { body: [1.2, 1.2, 0.96], head: [0.8, 0.8, 0.64], eye: [0.24, 0.24, 0.24], arm: [0.25, 1.1, 0.25], leg: [0.3, 0.9, 0.3], wing: [1.6, 0.08, 0.7], sensor: [0.6, 0.25, 0.2], light: [0.28, 0.28, 0.28] }[p.type];
      const unit = { box: () => box(1, 1, 1), ball: () => ball(0.5), cylinder: () => cyl(0.5, 0.5, 1), cone: () => cyl(0.07, 0.55, 1) }[p.shape] ?? (() => box(1, 1, 1));
      return unit().scale(w, h, d);
    }
    if (p.type === 'wheel') return cyl(0.4, 0.4, 0.25).rotateZ(Math.PI / 2);
    if (p.type === 'motor') return cyl(0.18, 0.18, 0.4).rotateZ(Math.PI / 2);
    return { propeller: () => box(1.3, 0.06, 0.18), battery: () => box(0.8, 0.45, 0.35), board: () => box(0.7, 0.5, 0.08) }[p.type]();
  };
  const draw = () => {
    camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(0, 0, 0); renderer.render(scene, camera);
  };
  canvas.snapshot = () => {
    draw();
    const thumb=document.createElement('canvas');
    thumb.width=240; thumb.height=160;
    const ctx=thumb.getContext('2d');
    ctx.fillStyle='#eff6ff'; ctx.fillRect(0,0,240,160);
    const scale=Math.min(240/canvas.width,160/canvas.height);
    const w=canvas.width*scale,h=canvas.height*scale;
    ctx.drawImage(canvas,(240-w)/2,(160-h)/2,w,h);
    return thumb.toDataURL('image/jpeg',0.8);
  };
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; renderer.setPixelRatio($('#low').checked ? 1 : Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); };
  const rebuild = () => {
    for (const m of [...robot.children]) { robot.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
    parts.forEach((p, i) => {
      const plain = p.pattern === 'plain';
      const mat = new T.MeshStandardMaterial({ color: plain ? p.color : '#ffffff', map: plain ? null : texture(p.color, p.pattern), metalness: p.material === 'metal' ? 0.7 : 0, roughness: p.material === 'metal' ? 0.3 : 0.6, transparent: p.material === 'glass', opacity: p.material === 'glass' ? 0.45 : 1, emissive: p.material === 'glow' ? p.color : i === sel ? '#7c4a03' : '#000000' });
      const m = new T.Mesh(geometry(p), mat); m.position.set(p.x, p.y, p.z); m.scale.set(p.sx, p.sy, p.sz); m.rotation.set(...[p.rx, p.ry, p.rz].map(T.MathUtils.degToRad)); m.userData.i = i;
      if (i === sel) m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 20), new T.LineBasicMaterial({ color: 0xb45309 })));
      robot.add(m);
    });
    draw();
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ name: $('#rname').value, purpose: $('#rpurpose').value, personality: $('#persona').value, parts })); } catch {} };
  const refresh = () => {
    const p = parts[sel];
    $('#edit').disabled = !p;
    $('#selName').textContent = p ? TYPES[p.type] : 'No part selected';
    if (p) { for (const k of ['color','material','pattern','shape','sx','sy','sz','y','rx','ry','rz']) $('#e-' + k).value = p[k]; $('#e-shape').disabled = !SHAPEABLE.includes(p.type); }
    $('#partSelect').replaceChildren(new Option('Choose a part…', -1), ...parts.map((q, i) => new Option(`${i + 1}. ${TYPES[q.type]}`, i))); $('#partSelect').value = sel;
    const problems = check(parts);
    $('#checks').textContent = problems.length ? problems.join(' ') : 'All build checks pass.';
    $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
    rebuild(); save();
  };
  const snap = () => { undo.push(JSON.stringify(parts)); if (undo.length > 50) undo.shift(); redo.length = 0; };
  const travel = (from, to) => { if (!from.length) return; to.push(JSON.stringify(parts)); parts = JSON.parse(from.pop()); sel = -1; refresh(); };
  const ray = new T.Raycaster();
  const aim = (e) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); };
  const onPlane = (e, y) => { aim(e); return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), new T.Vector3()); };
  const add = (type, at) => { if (parts.length >= 60) { $('#checks').textContent = 'Your robot has 60 parts, the most this studio allows.'; return; } snap(); const p = part(type); if (at) Object.assign(p, part(type, [at.x, p.y, at.z])); parts.push(p); sel = parts.length - 1; refresh(); };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId); aim(e);
    const hit = ray.intersectObjects(robot.children, false)[0];
    drag = { x: e.clientX, y: e.clientY, i: hit ? hit.object.userData.i : -1, moved: false };
    if (hit) { sel = drag.i; const at = onPlane(e, parts[sel].y); drag.off = at ? [parts[sel].x - at.x, parts[sel].z - at.z] : null; refresh(); }
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (drag.i < 0) { yaw -= dx / 120; pitch = Math.max(0.05, Math.min(1.4, pitch + dy / 150)); drag.x = e.clientX; drag.y = e.clientY; drag.moved = true; draw(); return; }
    const p = parts[drag.i], at = onPlane(e, p.y); if (!at || !drag.off) return;
    if (!drag.moved) snap(); drag.moved = true;
    Object.assign(p, part(p.type, [at.x + drag.off[0], p.y, at.z + drag.off[1]], { ...p, x: at.x + drag.off[0], z: at.z + drag.off[1] })); rebuild();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { const moved = drag?.moved && drag.i >= 0; drag = null; if (moved) refresh(); };
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(4, Math.min(16, dist + e.deltaY / 150)); draw(); }, { passive: false });
  canvas.onkeydown = (e) => {
    const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (!step) return; e.preventDefault();
    const p = parts[sel]; if (!p) { yaw += step[0] * 2; draw(); return; }
    snap(); p.x = Math.max(-3, Math.min(3, p.x + step[0])); p.z = Math.max(-3, Math.min(3, p.z + step[1])); refresh();
  };
  $('#palette').replaceChildren(...Object.entries(TYPES).map(([type, name]) => {
    const b = document.createElement('button'); b.textContent = '+ ' + name;
    b.onpointerdown = () => {
      const done = (e) => { removeEventListener('pointerup', done); removeEventListener('pointercancel', done); if (e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY) === canvas) add(type, onPlane(e, part(type).y)); };
      addEventListener('pointerup', done); addEventListener('pointercancel', done);
    };
    b.onclick = () => add(type); return b;
  }));
  for (const [id, list] of [['#e-material', MATERIALS], ['#e-pattern', PATTERNS], ['#e-shape', SHAPES]]) $(id).replaceChildren(...list.map((v) => new Option(v, v)));
  $('#template').replaceChildren(new Option('Start from a template…', ''), ...Object.keys(TEMPLATES).map((k) => new Option(k, k)));
  $('#template').onchange = (e) => { if (!e.target.value) return; snap(); parts = TEMPLATES[e.target.value](); sel = -1; e.target.value = ''; refresh(); };
  for (const k of ['color','material','pattern','shape','sx','sy','sz','y','rx','ry','rz']) $('#e-' + k).onchange = (e) => { const p = parts[sel]; if (!p) return; snap(); p[k] = ['sx','sy','sz','y','rx','ry','rz'].includes(k) ? Number(e.target.value) : e.target.value; refresh(); };
  $('#partSelect').onchange = (e) => { sel = Number(e.target.value); refresh(); };
  $('#copy').onclick = () => { const p = parts[sel]; if (!p || parts.length >= 60) return; snap(); parts.push(part(p.type, [p.x + 0.4, p.y, p.z + 0.4], { ...p, x: p.x + 0.4, z: p.z + 0.4 })); sel = parts.length - 1; refresh(); };
  $('#del').onclick = () => { if (!parts[sel]) return; snap(); parts.splice(sel, 1); sel = -1; refresh(); };
  $('#undo').onclick = () => travel(undo, redo); $('#redo').onclick = () => travel(redo, undo);
  const hello = () => { $('#hello').textContent = greeting($('#rname').value, $('#persona').value, $('#rpurpose').value); };
  $('#rname').oninput = $('#rpurpose').oninput = $('#persona').onchange = () => { hello(); save(); }; hello();
  $('#greet').onclick = () => window.ScholiVoice?.speak($('#hello').textContent, { style: 'natural' });
  const zoom = (d) => { dist = Math.max(4, Math.min(16, dist + d)); draw(); };
  $('#zin').onclick = () => zoom(-1); $('#zout').onclick = () => zoom(1);
  $('#low').addEventListener('change', resize);
  new ResizeObserver(resize).observe(canvas); refresh(); resize();
}
