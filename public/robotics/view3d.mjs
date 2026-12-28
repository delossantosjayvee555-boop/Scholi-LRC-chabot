import {powerLeds} from './led.mjs';
import {ratio} from './graphics.mjs';
// Phase 7: draws the physics result with the pupil's own parts.
import * as T from '/vendor/three/three.module.js';
import { SIZE } from './program.mjs';
export function startView(canvas) {
  const low = document.querySelector('#quality').value==='low', gl = new T.WebGLRenderer({ canvas, antialias: !low }), cam = new T.PerspectiveCamera(50, 4 / 3, 0.1, 100);
  let leds;
  let scene = new T.Scene(), robot = new T.Group(), top = false;
  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, ...o });
  const mesh = (g, m, x, y, z) => { const n = new T.Mesh(g, m); n.position.set(x, y, z); return n; };
  const geo = { box: () => new T.BoxGeometry(1, 1, 1), ball: () => new T.SphereGeometry(0.5, 16, 12), cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1, 20), cone: () => new T.ConeGeometry(0.5, 1, 20) };
  function draw() {
    const p = robot.position, mid = SIZE - 1;
    if (top) { cam.position.set(mid, 18, mid + 0.1); cam.lookAt(mid, 0, mid); } else { cam.position.set(p.x - 3, p.y + 6, p.z + 8); cam.lookAt(p); }
    gl.render(scene, cam);
  }
  const place = ([x, y, z, yaw]) => { robot.position.set(x, y, z); robot.rotation.y = yaw; draw(); };
  return {
    place,
    flash(on) { if (leds) { leds.boost(on); draw(); return; } robot.traverse((o) => o.material?.emissive?.set(on ? 0xfacc15 : 0x000000)); draw(); },
    camera() { top = !top; draw(); },
    resize() { const w = canvas.clientWidth || 360; gl.setPixelRatio(ratio()); gl.setSize(w, w * 0.75, false); draw(); },
    load(mission, parts, pose, running) {
      leds?.dispose();
      leds = null;
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      scene = new T.Scene(); scene.background = new T.Color(0xf8fafc); robot = new T.Group();
      scene.add(new T.HemisphereLight(0xffffff, 0x64748b, 2.5));
      if (mission.arena === 'underwater') scene.background = new T.Color(0x7dd3fc);
      if (mission.arena === 'mountain') {
        for (let i=0; i<6; i++) scene.add(mesh(new T.ConeGeometry(2, 3+i%3, 6),mat(0x64748b),2*i,1,-3));
      }
      const floor = mission.floor ?? { land: 0xbbf7d0, water: 0x0ea5e9, air: 0xe0e7ff }[mission.arena];
      for (const t of mission.tasks ?? []) { const [x, z] = t.split(',').map(Number); scene.add(mesh(new T.ConeGeometry(0.4, 0.8, 12), mat(0x16a34a), x * 2, 0.4, z * 2)); }
      for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) scene.add(mesh(new T.BoxGeometry(1.9, 0.1, 1.9), mat((x + z) % 2 ? floor : 0xffffff), x * 2, -0.1, z * 2));
      if (mission.goal) scene.add(mesh(new T.CylinderGeometry(0.8, 0.8, 0.12, 24), mat(0xeab308), mission.goal[0] * 2, 0, mission.goal[1] * 2));
      for (const w of mission.walls) { const [x, z] = w.split(',').map(Number); scene.add(mesh(new T.BoxGeometry(1.8, 2, 1.8), mat(0x64748b), x * 2, 1, z * 2)); }
      const model = new T.Group();
      for (const q of parts) {
        const kind = q.type === 'wheel' ? 'cylinder' : q.type === 'propeller' ? 'box' : q.shape;
        const n = mesh((geo[kind] ?? geo.box)(), mat(q.color, q.material === 'metal' ? { metalness: 0.7 } : q.material === 'glass' ? { transparent: true, opacity: 0.5 } : {}), q.x, q.y, q.z);
        const base = { wheel: [0.7, 0.25, 0.7], propeller: [1.2, 0.08, 0.2], eye: [0.25, 0.25, 0.25], body: [1.2, 1.2, 1] }[q.type] ?? [0.5, 0.5, 0.5];
        n.scale.set(base[0] * q.sx, base[1] * q.sy, base[2] * q.sz);
        n.rotation.set(...[q.rx, q.ry, q.rz].map((d) => d * Math.PI / 180));
        if (q.type === 'wheel') n.rotation.z += Math.PI / 2;
        model.add(n);
      }
      if (running && parts.some(p => p.type === 'light') && parts.some(p => p.type === 'battery')) {
        leds = powerLeds(T,model,parts);
      }
      model.scale.setScalar(0.6); model.rotation.y = Math.PI / 2;
      robot.add(model); scene.add(robot); place(pose);
    },
  };
}
