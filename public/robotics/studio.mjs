import {kit,kits} from './inventor.mjs';
import {installController} from './controller.mjs';
import {partGeometry,finishPart} from './robot-style.mjs';
import {stageEffects,scatter} from './stage-fx.mjs';
import {installRun} from './run-demo.mjs';
import {ratio,projectionDeck} from './graphics.mjs';
import { shipStyles, TYPES, SHAPES, MATERIALS, PATTERNS, TEMPLATES, part, check, SHAPEABLE, PERSONALITIES, greeting } from './design.mjs';
const $ = (s) => document.querySelector(s);
const KEY = 'rlab-design';
export async function startStudio() {
  const T = await import('/vendor/three/three.module.js');
  const canvas = $('#studio'), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.1, 60), robot = new T.Group();
  const sun = new T.DirectionalLight(0xffffff, 2); sun.position.set(3, 6, 5);
  const grid = new T.GridHelper(8, 16, 0x52f7ff, 0x136684); grid.position.y = -1.5;
  grid.material.transparent=true;grid.material.opacity=.2;grid.material.depthWrite=false;
  scene.add(new T.HemisphereLight(0xffffff, 0x94a3b8, 1.6), sun, grid, robot);
  let parts = [], sel = -1, yaw = 0.5, pitch = 0.3, dist = 6.35, drag = null;
  // Keep the display platform separate from the editable, raycastable parts.
  for (const [radius, width, color] of [[1.9,.015,0x67deff],[2.38,.012,0xae8bff]]) {
    const rim = new T.Mesh(new T.RingGeometry(radius, radius + width, 128), new T.MeshBasicMaterial({color, side:T.DoubleSide}));
    rim.rotation.x = -Math.PI/2;
    rim.position.y = -1.49;
    scene.add(rim);
  }
  const edge = new T.DirectionalLight(0x61eeff, 2.4);
  edge.position.set(-3, 2, -4);
  scene.add(edge);
  let guide = null, frame = 0;
  const spin = $('#spinBot');
  const undo = [], redo = [];
  let persona = 'Helpful';
  $('#persona').replaceChildren(...Object.keys(PERSONALITIES).map((k) => new Option(k, k)));
  try { const d = JSON.parse(localStorage.getItem(KEY)); parts = d.parts.map((p) => part(p.type, [p.x, p.y, p.z], p)); $('#rname').value = d.name; $('#rpurpose').value = d.purpose; if (d.personality) persona = d.personality; } catch { parts = TEMPLATES['Land rover'](); }
  $('#persona').value = PERSONALITIES[persona] ? persona : 'Helpful';
  if(parts.some(p=>p.type==='wing'||p.type==='propeller'))dist=7.3;
  const texture = (color, pattern) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffffffb0';
    for (let i = 0; i < 4; i++) if (pattern === 'stripes') g.fillRect(i * 16, 0, 7, 64); else for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(i * 16 + 8, j * 16 + 8, 4, 0, 7); g.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  };
  const geometry = p => partGeometry(T,p);
  const deck=projectionDeck(T,-1.47,2.8);
  scene.add(deck);
  const renderStage = stageEffects(T,renderer,scene,sun);
  let controller;
  const draw = () => {
    if(controller?.active())return;
    deck.visible=!demo.stage.visible;
    if (demo.stage.visible) {
      camera.position.set(0, 3.5, Math.max(10, 12.5/camera.aspect));
      camera.lookAt(0,0,1);
      renderStage(camera,demo.carrier,demo.playing());
      return;
    }
    const angle = Math.round(T.MathUtils.radToDeg(yaw));
    $('#bearing').textContent = ((angle % 360 + 360) % 360) + '°';
    camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(0, 0, 0); renderStage(camera,robot,!!frame);
  };
  function stopSpin() {
    cancelAnimationFrame(frame);
    frame = 0;
    spin.textContent = $('#calm').checked ? 'Showcase +45°' : 'Showcase 360°';
    spin.setAttribute('aria-pressed','false');
  }
  const demo = installRun({T,scene,robot,canvas,draw,stopSpin,design:()=>parts});
  $('#calm').addEventListener('change',stopSpin);
  stopSpin();
  function turn(direction) {
    stopSpin();
    yaw += direction * Math.PI / 4;
    draw();
  }
  $('#leftTurn').onclick = () => turn(-1);
  $('#rightTurn').onclick = () => turn(1);
  $('#frontBot').onclick = () => { stopSpin(); yaw = 0; pitch = .24; dist = 6.35; draw(); };
  spin.onclick = () => {
    if (frame) return stopSpin();
    if ($('#calm').checked) return turn(1);
    const start = performance.now(), origin = yaw;
    spin.textContent = 'Pause spin';
    spin.setAttribute('aria-pressed','true');
    function orbit(now) {
      if (document.hidden || !canvas.offsetWidth || $('#calm').checked) return stopSpin();
      const t = Math.min(1, Math.max(0, now - start) / 10000);
      yaw = origin + t * Math.PI * 2;
      draw();
      if (t < 1) frame = requestAnimationFrame(orbit);
      else stopSpin();
    }
    frame = requestAnimationFrame(orbit);
  };
  addEventListener('hashchange', stopSpin);
  document.addEventListener('visibilitychange', stopSpin);
  canvas.addEventListener('pointerdown', stopSpin);
  canvas.addEventListener('keydown', stopSpin);
  canvas.snapshot = () => {
    demo.cancel();
    ghost.visible = false;
    draw();
    ghost.visible = true;
    const thumb=document.createElement('canvas');
    thumb.width=240; thumb.height=160;
    const ctx=thumb.getContext('2d');
    ctx.fillStyle='#10284a'; ctx.fillRect(0,0,240,160);
    const scale=Math.min(240/canvas.width,160/canvas.height);
    const w=canvas.width*scale,h=canvas.height*scale;
    ctx.drawImage(canvas,(240-w)/2,(160-h)/2,w,h);
    return thumb.toDataURL('image/jpeg',0.8);
  };
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; renderer.setPixelRatio(ratio()); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); };
  controller=installController({T,renderer,canvas,robot,resize,texture,design:()=>parts,stop:()=>{stopSpin();demo.cancel();}});
  const ghost = new T.Group();
  scene.add(ghost);
  function showStep() {
    for (const mesh of ghost.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
    ghost.clear();
    $('#steps').hidden = !guide;
    if (!guide) return;
    const group = guide.groups[guide.index];
    $('#carryPart').hidden=$('#place').hidden = !group;
    if (!group) {
      $('#buildHint').textContent = guide.name + ' complete! Try a new color or show it in 360°.';
      return;
    }
    const tips = {
      body:'Start with a strong base.', battery:'Turn to the back. Add a battery for power.', board:'Add a tiny computer to follow instructions.',
      wheel:'Add wheels so it can roll.', motor:'Give the moving parts a motor.', sensor:'Help it notice what is nearby.',
      head:'Give it a head above the body.', eye:'Add eyes to make a face.', leg:'Give it legs to stand on.',
      arm:'Add a way to reach things.', wing:'Spread the wings on both sides.', propeller:'Add a spinning blade to push air or water.',
      light:'Light the way in the dark.'
    };
    const type = group[0].type;
    $('#buildHint').textContent = guide.name + ' · Step ' + (guide.index+1) + ' of ' + guide.groups.length + ' — ' + tips[type];
    $('#carryPart').textContent='Drag '+(group.length>1?group.length+' × ':'')+TYPES[type]+' to outline';
    $('#place').textContent = 'Add ' + (group.length > 1 ? group.length + ' × ' : '') + TYPES[type];
    for (const p of group) {
      const mesh = new T.Mesh(geometry(p), new T.MeshBasicMaterial({color:0x71ffff, wireframe:true, transparent:true, depthTest:false, depthWrite:false, opacity:.65}));
      mesh.renderOrder = 2;
      mesh.position.set(p.x,p.y,p.z);
      mesh.scale.set(p.sx,p.sy,p.sz);
      mesh.rotation.set(...[p.rx,p.ry,p.rz].map(T.MathUtils.degToRad));
      ghost.add(mesh);
    }
  }
  const rebuild = () => {
    for (const m of [...robot.children]) { for (const line of m.children) { line.geometry.dispose(); line.material.dispose(); } robot.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
    parts.forEach((p, i) => {
      const plain = p.pattern === 'plain';
      const mat = new T.MeshStandardMaterial({ color: plain ? p.color : '#ffffff', map: plain ? null : texture(p.color, p.pattern), metalness: p.material === 'metal' ? 0.7 : 0, roughness: p.material === 'metal' ? 0.3 : 0.6, transparent: p.material === 'glass', opacity: p.material === 'glass' ? 0.45 : 1, emissive: p.material === 'glow' ? p.color : i === sel ? '#7c4a03' : '#000000' });
      const m = new T.Mesh(geometry(p), mat); m.position.set(p.x, p.y, p.z); m.scale.set(p.sx, p.sy, p.sz); m.rotation.set(...[p.rx, p.ry, p.rz].map(T.MathUtils.degToRad)); m.userData.i = i;
      if($('#showDetails').checked)finishPart(T,m,p,parts,i===sel);
      else if(i===sel)m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry,20),new T.LineBasicMaterial({color:0xffdd54})));
      if (p.material === 'plastic') mat.onBeforeCompile = scatter;
      m.castShadow = m.receiveShadow = true;
      robot.add(m);
    });
    draw();
  };
  $('#showDetails').onchange=()=>{demo.cancel();rebuild();};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ name: $('#rname').value, purpose: $('#rpurpose').value, personality: $('#persona').value, parts })); } catch {} };
  const refresh = () => {
    demo.cancel();
    const p = parts[sel];
    $('#edit').disabled = !p;
    for(const b of $('#paints').children)b.setAttribute('aria-pressed',String(b.dataset.color===p?.color));
    $('#selName').textContent = p ? TYPES[p.type] : 'No part selected';
    if (p) { for (const k of ['color','material','pattern','shape','sx','sy','sz','y','rx','ry','rz']) $('#e-' + k).value = p[k]; $('#e-shape').disabled = !SHAPEABLE.includes(p.type); }
    $('#partSelect').replaceChildren(new Option('Choose a part…', -1), ...parts.map((q, i) => new Option(`${i + 1}. ${TYPES[q.type]}`, i))); $('#partSelect').value = sel;
    const counts = new Map();
    for (const {type} of parts) counts.set(type,(counts.get(type) || 0)+1);
    $('#outlineTitle').textContent = 'Robot overview · ' + parts.length + (parts.length === 1 ? ' part' : ' parts');
    $('#outlineList').replaceChildren(...Array.from(counts,([type,count]) => {
      const row = document.createElement('li');
      row.textContent = count + ' × ' + TYPES[type];
      return row;
    }));
    const problems = check(parts);
    $('#checks').textContent = guide?.groups[guide.index] ? 'Follow the blue outline. You can change any part as you go.' : problems.length ? problems.join(' ') : 'All build checks pass.';
    $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
    $('#runRobot').disabled = !!guide?.groups[guide.index] || problems.length > 0;
    $('#pilotTogether').disabled=$('#pilotRobot').disabled=$('#runRobot').disabled;
    $('#runMessage').textContent = guide?.groups[guide.index] ? 'Finish your guide first.' : problems[0] || '';
    showStep(); rebuild(); save();
  };
  const snapshot = () => JSON.stringify({parts,guide,template:chosenKit,variant:chosenVariant});
  const snap = () => { undo.push(snapshot()); if (undo.length > 50) undo.shift(); redo.length = 0; };
  const travel = (from,to)=>{
    if(!from.length)return;
    to.push(snapshot());
    ({parts,guide,template:chosenKit,variant:chosenVariant}=JSON.parse(from.pop()));
    syncKit();sel=-1;refresh();
  };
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
    Object.assign(p, part(p.type, [at.x + drag.off[0], p.y, at.z + drag.off[1]], { ...p, x: at.x + drag.off[0], z: at.z + drag.off[1] }));
    robot.children[drag.i].position.set(p.x,p.y,p.z);draw();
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
  $('#template').replaceChildren(new Option('Choose a robot…', ''), ...Object.keys(TEMPLATES).map((k) => new Option(k, k)));
  let chosenKit=JSON.stringify(parts)===JSON.stringify(TEMPLATES['Land rover']())?'Land rover':'',chosenVariant='Original';
  $('#variant').replaceChildren(...Object.keys(kits).map(k=>new Option(k,k)));
  function syncKit(){
    $('#template').value=chosenKit;
    for(const option of $('#variant').options){
      const label=shipStyles[chosenKit]?.[option.value];
      option.textContent=label?option.value+' · '+label:option.value;
    }
    $('#variant').value=chosenVariant;
    $('#variant').disabled=!chosenKit||chosenKit==='Free invention';
    $('#guide').hidden=chosenKit==='Free invention';
    $('#guide').textContent='Guide me · '+(chosenKit||'Land rover');
  }
  syncKit();
  function loadKit(name,style){
    if(!name){syncKit();return;}
    snap();guide=null;chosenKit=name;chosenVariant=style;syncKit();
    parts=kit(name,style);
    dist=parts.some(p=>p.type==='wing'||p.type==='propeller') ? 7.3 : 6.35;
    sel=-1;refresh();
  }
  $('#template').onchange=e=>loadKit(e.target.value,'Original');
  $('#variant').onchange=e=>loadKit(chosenKit,e.target.value);
  $('#guide').onclick = () => {
    const name = $('#template').value || 'Land rover';
    const model = kit(name,chosenVariant);
    if (!model.length) { $('#checks').textContent = 'Choose a robot template for a guide.'; return; }
    snap();
    const groups = [];
    for (const p of model) {
      if (groups.at(-1)?.[0].type !== p.type) groups.push([]);
      groups.at(-1).push(p);
    }
    guide = {name,groups,index:0};
    parts = []; sel = -1;
    refresh();
    $('#place').focus();
  };
  // Use projected socket positions, so a rotated or zoomed model still fits.
  const carry=$('#carryPart');
  let placement;
  function dragTo(e){
    if(!placement||placement.id!==e.pointerId)return;
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width*2-1,y=1-(e.clientY-rect.top)/rect.height*2;
    let distance=Infinity,anchor,target;
    for(const mesh of ghost.children){
      const point=mesh.position.clone().project(camera);
      const gap=Math.hypot((x-point.x)*rect.width/2,(y-point.y)*rect.height/2);
      if(gap<distance){distance=gap;anchor=mesh.position;target=point;}
    }
    if(!target){placement.ready=false;return;}
    placement.ready=distance<Math.max(35,rect.height*.115);
    const delta=new T.Vector3(x,y,target.z).unproject(camera).sub(anchor);
    placement.preview.position.copy(placement.ready?new T.Vector3():delta);
    for(const m of placement.preview.children)m.material.color.set(placement.ready?0x54ffb3:0xffc75a);
    carry.textContent=placement.ready?'Release to attach':'Match the blue outline';
    draw();
  }
  function drop(e){
    if(!placement||placement.id!==e.pointerId)return;
    const {preview,ready,label}=placement;
    placement=null;scene.remove(preview);
    preview.children.forEach(m=>m.material.dispose());
    carry.textContent=label;
    if(ready&&e.type==='pointerup')$('#place').click();
    else draw();
  }
  carry.onpointerdown=e=>{
    if(placement||!ghost.children.length)return;
    stopSpin();carry.setPointerCapture(e.pointerId);
    const preview=ghost.clone(true);
    for(const m of preview.children){
      m.material=new T.MeshBasicMaterial({transparent:true,opacity:.82,depthWrite:false,depthTest:false});
      m.renderOrder=3;
    }
    scene.add(preview);
    placement={id:e.pointerId,preview,label:carry.textContent};
    dragTo(e);
  };
  carry.onpointermove=dragTo;
  carry.onpointerup=carry.onlostpointercapture=carry.onpointercancel=drop;
  carry.onclick=e=>{if(!e.detail)$('#place').click();};
  $('#place').onclick = () => {
    const group = guide?.groups[guide.index];
    if (!group) return;
    if (parts.length + group.length > 60) { $('#buildHint').textContent = 'Remove a part to make room.'; return; }
    snap();
    parts.push(...structuredClone(group));
    guide.index++;
    sel = -1;
    refresh();
  };
  $('#finish').onclick = () => { guide = null; refresh(); };
  for (const k of ['color','material','pattern','shape','sx','sy','sz','y','rx','ry','rz']) $('#e-' + k).onchange = (e) => { const p = parts[sel]; if (!p) return; snap(); p[k] = ['sx','sy','sz','y','rx','ry','rz'].includes(k) ? Number(e.target.value) : e.target.value; refresh(); };
  for(const [name,color] of Object.entries({Aqua:'#46edff',Indigo:'#5643cc',Coral:'#ff5362',Gold:'#ffbf38',Mint:'#48dc92',Pink:'#ff75ce',Snow:'#f5f8ff',Ink:'#17213a'})){
    const b=document.createElement('button');
    b.type='button';b.title=name;b.setAttribute('aria-label','Paint '+name);
    b.style.backgroundColor=color;b.dataset.color=color;
    b.onclick=()=>{const input=$('#e-color');input.value=color;input.dispatchEvent(new Event('change'));};
    $('#paints').append(b);
  }
  $('#partSelect').onchange = (e) => { sel = Number(e.target.value); refresh(); };
  $('#copy').onclick = () => { const p = parts[sel]; if (!p || parts.length >= 60) return; snap(); parts.push(part(p.type, [p.x + 0.4, p.y, p.z + 0.4], { ...p, x: p.x + 0.4, z: p.z + 0.4 })); sel = parts.length - 1; refresh(); };
  $('#del').onclick = () => { if (!parts[sel]) return; snap(); parts.splice(sel, 1); sel = -1; refresh(); };
  $('#undo').onclick = () => travel(undo, redo); $('#redo').onclick = () => travel(redo, undo);
  const hello = () => { $('#hello').textContent = greeting($('#rname').value, $('#persona').value, $('#rpurpose').value); };
  $('#rname').oninput = $('#rpurpose').oninput = $('#persona').onchange = () => { hello(); save(); }; hello();
  $('#greet').onclick = () => window.ScholiVoice?.speak($('#hello').textContent, { style: 'natural' });
  const zoom = (d) => { dist = Math.max(4, Math.min(16, dist + d)); draw(); };
  $('#zin').onclick = () => zoom(-1); $('#zout').onclick = () => zoom(1);
  $('#quality').addEventListener('change', resize);
  new ResizeObserver(resize).observe(canvas); refresh(); resize();
}
