import {ratio,projectionDeck} from './graphics.mjs';
import { PARTS, gearSpeed } from './components.mjs';
// Interactive 3D holographic robot: drag or arrow keys rotate, wheel or +/- zoom.
export async function startHologram(canvas, opts) {
  const T = await import('/vendor/three/three.module.js');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.1, 50), robot = new T.Group();
  const groups = new Map(), moves = new Map(), skins = new Map();
  let neon=true;
  let chosen = null, demo = null, solo = false, spread = 0, t = 0, fitted = new Set(PARTS.map((p) => p.id));
  for (const p of PARTS) {
    const g = new T.Group(), spin = new T.Group(); g.add(spin); g.userData.id = p.id;
    const skin = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, depthWrite: false });
    const line = new T.LineBasicMaterial({ color: 0x0369a1 });
    const add = (geo, x = 0, y = 0, z = 0, to = spin) => {
      const m = new T.Mesh(geo, skin); m.position.set(x, y, z);
      m.add(new T.LineSegments(new T.EdgesGeometry(geo, 20), line)); to.add(m); return m;
    };
    const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (r, h, n = 16) => new T.CylinderGeometry(r, r, h, n);
    if (p.id === 'chassis') add(box(1.4, 1.1, 0.9));
    else if (p.id === 'battery') { add(box(0.9, 0.45, 0.3)); add(box(0.12, 0.1, 0.12), 0.3, 0.27, 0); }
    else if (p.id === 'board') { add(box(0.8, 0.55, 0.06)); add(box(0.25, 0.25, 0.08), 0, 0, 0.07); add(new T.SphereGeometry(0.06), 0.28, 0.16, 0.08); }
    else if (p.id.startsWith('motor')) { add(cyl(0.22, 0.45)).rotation.z = Math.PI / 2; add(box(0.12, 0.3, 0.08), p.pos[0] < 0 ? -0.27 : 0.27, 0, 0); }
    else if (p.id.startsWith('wheel')) { add(cyl(0.45, 0.25, 20)).rotation.z = Math.PI / 2; add(box(0.28, 0.7, 0.08)); }
    else if (p.id === 'gears') for (const [r, x, n] of [[0.36, -0.2, 16], [0.18, 0.34, 8]]) {
      const w = new T.Group(); w.position.x = x; spin.add(w); add(cyl(r, 0.12, n), 0, 0, 0, w).rotation.x = Math.PI / 2;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; add(box(0.07, 0.07, 0.12), Math.cos(a) * r, Math.sin(a) * r, 0, w).rotation.z = a; }
    }
    else if (p.id === 'sensor') { add(box(0.7, 0.3, 0.2)); for (const x of [-0.18, 0.18]) add(cyl(0.1, 0.16), x, 0, 0.14).rotation.x = Math.PI / 2; add(new T.TorusGeometry(0.2, 0.012, 6, 24), 0, 0, 0.45).name = 'wave'; }
    else if (p.id === 'arm') { add(box(0.18, 0.7, 0.18), 0, 0.3, 0); add(box(0.6, 0.16, 0.16), 0.3, 0.65, 0); for (const y of [0.56, 0.74]) add(box(0.22, 0.05, 0.1), 0.7, y, 0); }
    else { add(cyl(0.06, 0.4)); for (const a of [0, 1, 2]) { const h = new T.Group(); h.rotation.y = a * 2.094; h.position.y = 0.2; spin.add(h); add(box(0.6, 0.04, 0.16), 0.32, 0, 0, h).rotation.x = 0.35; } }
    g.position.set(...p.pos); robot.add(g); groups.set(p.id, g); moves.set(p.id, spin); skins.set(p.id, [skin, line]);
  }
  // Decorative parts belong to the assembled view only. They never
  // participate in picking, the component list or a pupil's saved design.
  const accents=[];
  const glow=new T.MeshBasicMaterial({color:0x86fbff});
  const support=new T.MeshBasicMaterial({color:0x6251ae});
  function accent(id,geometry,material,x,y,z,assembled=false){
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.raycast=()=>{};
    moves.get(id).add(mesh);
    accents.push({mesh,assembled});
    return mesh;
  }
  for(const side of [-1,1]){
    accent('sensor',new T.CircleGeometry(.079,24),glow,side*.18,0,.223);
    const wheel=side===-1?'wheelL':'wheelR';
    accent(wheel,new T.TorusGeometry(.29,.016,6,32),glow,side*.13,0,0).rotation.y=side*Math.PI/2;

  }
  accent('sensor',new T.BoxGeometry(.14,.27,.13),support,0,-.27,0,true);
  accent('propeller',new T.CylinderGeometry(.054,.054,.86,12),support,0,-.62,0,true);
  accent('arm',new T.BoxGeometry(.37,.13,.13),support,-.19,0,0,true);
  for(const side of [-1,1]){
    const wheel=side<0?'wheelL':'wheelR';
    accent(wheel,new T.CircleGeometry(.205,24),support,side*.136,0,0).rotation.y=side*Math.PI/2;
    accent(wheel,new T.CircleGeometry(.092,24),glow,side*.142,0,0).rotation.y=side*Math.PI/2;
    accent('chassis',new T.BoxGeometry(.16,.045,.042),glow,side*.52,-.37,.46);
  }
  const animate = () => {
    t += 0.04; const s = moves.get(demo);
    if (demo === 'gears') { s.children[0].rotation.z += 0.03; s.children[1].rotation.z += gearSpeed(0.03, 16, 8); }
    else if (demo === 'arm') s.rotation.z = Math.sin(t) * 0.5;
    else if (demo === 'propeller') s.rotation.y += 0.35;
    else if (demo === 'sensor') { const w = s.getObjectByName('wave'); w.scale.setScalar(1 + (t % 1.5)); w.position.z = 0.3 + (t % 1.5) * 0.5; }
    else if (demo?.startsWith('wheel') || demo?.startsWith('motor')) s.rotation.x += 0.1;
    else s.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
  };
  const apply = () => {
    for(const {mesh,assembled} of accents){
      mesh.visible=neon&&(!assembled||(!solo&&!spread&&fitted.has('chassis')));
    }
    for (const p of PARTS) {
      const g = groups.get(p.id), [skin, line] = skins.get(p.id), on = p.id === chosen;
      g.visible = solo ? on : fitted.has(p.id);
      g.position.set(...p.pos).multiplyScalar(solo ? 0 : 1 + spread);
      g.scale.setScalar(solo ? 2 : 1);
      if(neon){
        const sensor=p.id==='sensor', wheel=p.id.startsWith('wheel');
        skin.opacity=on ? .96 : chosen ? .25 : p.id==='chassis' ? .88 : .95;
        skin.depthWrite=!chosen||on;
        skin.color.set(on?0xf59e0b:sensor?0x189ede:wheel?0x241b55:0x5643ae);
        line.color.set(on?0xffeb92:sensor||p.id==='board'?0x71faff:0xd0caff);
        continue;
      }
      skin.depthWrite=false;
      skin.opacity = on ? 0.5 : 0.14; skin.color.set(on ? 0xfbbf24 : 0x38bdf8); line.color.set(on ? 0xb45309 : 0x0369a1);
    }
    draw();
  };
  const stopDemo = () => { const s = moves.get(demo); if (s) { s.rotation.set(0, 0, 0); s.scale.setScalar(1); } demo = null; };
  const grid = new T.GridHelper(8, 16, 0x7dd3fc, 0xbae6fd); grid.position.y = -1.45;
  const deck=projectionDeck(T,-1.43,2.65);
  scene.add(robot, grid, deck);
  grid.visible=false;
  robot.rotation.y=.48;
  let dist = 7, last = null, down = null, frame = 0;
  const draw = () => { const d = dist * (1 + (solo ? 0 : spread * 0.7)); camera.position.set(0, d * 0.22, d); camera.lookAt(0, solo ? 0 : 0.2, 0); renderer.render(scene, camera); };
  const tick = () => { const idle = !opts.calm() && !last && !chosen; if ((demo || idle) && !document.hidden && canvas.offsetParent) { if (idle) robot.rotation.y += 0.005; if (demo) animate(); draw(); } frame = requestAnimationFrame(tick); };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(ratio());
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw();
  };
  const turn = (dx, dy) => { robot.rotation.y += dx; robot.rotation.x = Math.max(-0.6, Math.min(0.6, robot.rotation.x + dy)); draw(); };
  const zoom = (d) => { dist = Math.max(4, Math.min(11, dist + d)); draw(); };
  canvas.onpointerdown = (e) => { last = [e.clientX, e.clientY]; down = [...last]; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (!last) return; turn((e.clientX - last[0]) / 100, (e.clientY - last[1]) / 200); last = [e.clientX, e.clientY]; };
  canvas.onpointercancel = () => { last = null; };
  canvas.onpointerup = (e) => {
    last = null; if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    for (const hit of ray.intersectObjects(robot.children.filter((g) => g.visible), true)) {
      let o = hit.object; while (o && !o.userData.id) o = o.parent;
      if (o && o.userData.id !== 'chassis') return opts.pick(o.userData.id);
    }
    if (ray.intersectObject(groups.get('chassis'), true).length) opts.pick('chassis');
  };
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY / 200); }, { passive: false });
  canvas.onkeydown = (e) => {
    const k = { ArrowLeft: () => turn(-0.2, 0), ArrowRight: () => turn(0.2, 0), ArrowUp: () => turn(0, -0.1), ArrowDown: () => turn(0, 0.1), '+': () => zoom(-0.5), '=': () => zoom(-0.5), '-': () => zoom(0.5) }[e.key];
    if (k) { e.preventDefault(); k(); }
  };
  new ResizeObserver(resize).observe(canvas); resize(); tick();
  return {
    projection(on){
      neon=on;deck.visible=on;grid.visible=!on;
      canvas.classList.toggle('projection',on);
      apply();
    },
    resize, stop: () => cancelAnimationFrame(frame),
    zoom,
    select: (id) => { stopDemo(); chosen = id; if (!id) solo = false; apply(); },
    solo: (on) => { solo = on && !!chosen; apply(); },
    explode: (k) => { spread = k; apply(); },
    fit: (set) => { fitted = set; apply(); },
    demo: (on) => { stopDemo(); if (on) demo = chosen; draw(); return !!demo; },
  };
}
