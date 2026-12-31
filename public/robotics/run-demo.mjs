import {soundscape} from './expedition-audio.mjs';
import {powerLeds} from './led.mjs';
// A visual demonstration. The Program screen handles code and physics.
export function movement(parts) {
  const has = type => parts.some(p => p.type === type);
  if (has('wheel')) return 'Roll';
  if (has('leg')) return 'Walk';
  if (has('wing') || parts.filter(p => p.type === 'propeller').length > 1) return 'Fly';
  if (has('propeller')) return 'Glide';
  if (has('arm')) return 'Reach';
  return 'Hop';
}

export function installRun({T, scene, robot, canvas, draw, stopSpin, design}) {
  const get = id => document.getElementById(id);
  const run = get('runRobot'), note = get('runMessage'), stop = get('stopRobot');
  const calm = get('calm');
  const stage = new T.Group(), carrier = new T.Group();
  const star = new T.Shape();
  for (let i=0; i<10; i++) {
    const a = i*Math.PI/5, r = i%2 ? .13 : .29;
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a)*r, Math.cos(a)*r);
  }
  star.closePath();
  const shape = new T.ExtrudeGeometry(star,{depth:.05,bevelSize:.02,bevelThickness:.02,bevelSegments:1});
  const gold = new T.MeshStandardMaterial({color:0xffdf49,emissive:0xffa600,emissiveIntensity:.7});
  const stars = [.24,.55,.88].map(at => {
    const mesh = new T.Mesh(shape,gold);
    mesh.userData.at = at;
    stage.add(mesh);
    return mesh;
  });
  const pad = new T.Mesh(new T.RingGeometry(.67,.76,48),new T.MeshBasicMaterial({color:0x75ffde,side:T.DoubleSide}));
  pad.rotation.x = -Math.PI/2;
  stage.add(pad,carrier);
  scene.add(stage);
  stage.visible = false;
  let leds, frame = 0, step = 0, mode, name, pose, count;
  const toggle=get('robotSound');
  let sound,stepTimer;
  function silence(){
    clearTimeout(stepTimer);
    sound?.close();sound=null;
  }
  function startSound(){
    if(!toggle.checked||sound)return;
    try{sound=soundscape(design(),'grid');}
    catch{toggle.checked=false;toggle.disabled=true;}
  }
  toggle.onchange=()=>{
    if(!toggle.checked)silence();
    else if(stage.visible&&frame)startSound();
  };
  function reset(message = '') {
    cancelAnimationFrame(frame);
    frame = 0;
    silence();
    stage.visible = false;
    robot.visible = true;
    leds?.dispose();
    leds = null;
    carrier.clear(); // Copies share the original geometry and materials.
    note.textContent = message;
    stop.hidden = true;
    run.textContent = message ? '▶ Run again' : '▶ Run my robot';
    draw();
  }
  function cancel() { if (stage.visible || (!run.disabled && note.textContent)) reset(); }
  stop.onclick = () => reset();
  for (const event of ['pointerdown','keydown','wheel']) canvas.addEventListener(event,cancel);
  for (const id of ['leftTurn','rightTurn','spinBot','frontBot','zin','zout']) get(id).addEventListener('click',cancel);
  calm.addEventListener('change',cancel);
  addEventListener('hashchange',cancel);
  document.addEventListener('visibilitychange',cancel);
  function display(t) {
    const u = Math.min(1,t/.93), angle = Math.PI*u;
    const beat = Math.sin(angle*12), lift = Math.abs(beat);
    const height = mode==='Fly' ? 1.25*Math.sin(angle) : mode==='Hop' ? .55*lift : mode==='Walk' ? .09*lift : 0;
    if(calm.checked)startSound();
    sound?.update({travel:angle*2.4,height:mode==='Fly'?height:0,phase:angle*2},u<1);
    if(calm.checked&&sound){
      clearTimeout(stepTimer);stepTimer=setTimeout(silence,360);
    }
    carrier.position.set(-2.35*Math.cos(angle), -1.48+height, 2.35*Math.sin(angle));
    carrier.rotation.y = angle - (Math.max(0,t-.93)/.07)*Math.PI;
    pad.position.set(carrier.position.x,-1.47,carrier.position.z);
    pose.forEach(({type,rotation,side},i) => {
      const mesh = carrier.children[i];
      mesh.quaternion.copy(rotation);
      if (type==='wheel') mesh.rotateX(angle*2.35/(.4*mesh.scale.y*carrier.scale.x));
      if (type==='propeller') mesh.rotateY(angle*32);
      if (type==='leg') mesh.rotateX(beat*side*.42);
      if (type==='arm') mesh.rotateX(-beat*side*.55 - (mode==='Reach' ? lift : 0));
      if (type==='wing' && mode==='Fly') mesh.rotateZ(beat*side*.22);
    });
    let score = 0;
    for (const star of stars) {
      const at = star.userData.at;
      star.visible = u < at;
      if (!star.visible) score++;
      star.position.set(-2.35*Math.cos(at*Math.PI),-.48+(mode==='Fly'?1.25*Math.sin(at*Math.PI):0),2.35*Math.sin(at*Math.PI));
      star.rotation.y = .55*Math.sin(angle*5);
    }
    if (score !== count) {
      count = score;
      note.textContent = name + ' · ' + mode + ' demo · ★ ' + score + ' / 3';
    }
    draw();
  }
  run.onclick = () => {
    if (stage.visible) {
      if (calm.checked) {
        if (++step === 4) return reset(name + ' collected all 3 stars! ★★★');
        display([0,.26,.55,.88][step]);
      } else if (frame) {
        cancelAnimationFrame(frame);
        silence();
        frame = 0;
        run.textContent = '▶ Resume';
      } else {
        run.textContent = 'Ⅱ Pause';
        resume();
      }
      return;
    }
    const parts = design();
    stopSpin();
    mode = movement(parts);
    name = get('rname').value.trim() || 'Your robot';
    const box = new T.Box3().setFromObject(robot);
    const center = box.getCenter(new T.Vector3());
    center.y = box.min.y;
    carrier.scale.setScalar(Math.min(1,2.45/Math.max(...box.getSize(new T.Vector3()).toArray())));
    pose = robot.children.map((mesh,i) => {
      const clone = mesh.clone(true);
      clone.position.sub(center);
      carrier.add(clone);
      return {type:parts[i].type,rotation:mesh.quaternion.clone(),side:mesh.position.x<0?-1:1};
    });
    leds = powerLeds(T,carrier,parts);
    count = -1;
    step = elapsed = 0;
    stage.visible = true;
    robot.visible = false;
    stop.hidden = false;
    run.textContent = calm.checked ? 'Next move' : 'Ⅱ Pause';
    display(0);
    if (!calm.checked) resume();
  };
  let elapsed = 0;
  function resume() {
    startSound();
    const start = performance.now()-elapsed;
    function tick(now) {
      elapsed = Math.max(0,now-start);
      if (elapsed >= 8500) return reset(name + ' collected all 3 stars! ★★★');
      display(elapsed/8500);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  return {stage,carrier,playing:()=>!!frame,cancel};
}
