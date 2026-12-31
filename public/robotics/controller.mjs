import {airworthy,startPose,stepPose} from './inventor.mjs';
import {powerLeds} from './led.mjs';

// Reuse the studio WebGL context, but never move the editable originals.
export function installController({T,renderer,canvas,robot,design,stop,resize}){
  const get=id=>document.getElementById(id);
  const dialog=get('controller'), viewport=get('driveView'), calm=get('calm');
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(43,1,.1,90);
  const rig=new T.Group(), pad=new T.Group();
  const sun=new T.DirectionalLight(0xffffff,2.3);
  sun.position.set(4,7,5);
  scene.add(new T.HemisphereLight(0xeafaff,0x87a4ff,1.7),sun,rig,pad);
  const ground=new T.Mesh(new T.PlaneGeometry(15,11),new T.MeshBasicMaterial({color:0x101a39}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.025;
  scene.add(ground);
  const grid=new T.GridHelper(15,15,0x46539d,0x26386a);
  grid.scale.z=11/15;scene.add(grid);
  for(const sign of [-1,1]){
    for(const [w,d,x,z] of [[15,.065,0,sign*5.47],[.065,11,sign*7.47,0]]){
      const rail=new T.Mesh(new T.BoxGeometry(w,.08,d),new T.MeshBasicMaterial({color:0x68edff}));
      rail.position.set(x,0,z);scene.add(rail);
    }
  }
  for(const r of [.78,1]){
    const ring=new T.Mesh(new T.RingGeometry(r-.035,r,48),new T.MeshBasicMaterial({color:0x6effdf}));
    ring.rotation.x=-Math.PI/2;pad.add(ring);
  }
  const heading=new T.Mesh(new T.ConeGeometry(.2,.38,3),new T.MeshBasicMaterial({color:0xffda68}));
  heading.rotation.x=Math.PI/2;heading.position.z=1.2;pad.add(heading);
  const keys={KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right',ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',KeyE:'up',KeyQ:'down'};
  const held=new Map();
  let pose,flying,parts,leds,frame=0,last=0,follow=false,home;
  function draw(){
    const {x,z,yaw,height,phase,travel}=pose;
    rig.position.set(x,.04+height,z);rig.rotation.y=yaw;
    pad.position.set(x,.02,z);pad.rotation.y=yaw;
    parts.forEach(({type,rotation,side},i)=>{
      const m=rig.children[i];m.quaternion.copy(rotation);
      if(type==='wheel')m.rotateX(travel/(.4*m.scale.y*rig.scale.x));
      if(type==='propeller')m.rotateY(phase*21);
      if(type==='leg'||type==='arm')m.rotateX(side*Math.sin(travel*5)*.48);
      if(type==='wing')m.rotateZ(side*Math.sin(phase*6)*.25);
    });
    const distance=Math.max(13,12/cam.aspect);
    if(follow){
      cam.position.set(x-6*Math.sin(yaw),height+3.5,z-6*Math.cos(yaw));
      cam.lookAt(x,height+.8,z);
    }else{
      cam.position.set(0,distance*.65,distance*.82);
      cam.lookAt(0,1.25,0);
    }
    renderer.render(scene,cam);
    get('driveStats').textContent='X '+x.toFixed(1)+'   Z '+(-z).toFixed(1)+(flying?'   ALT '+height.toFixed(1):'');
  }
  function tick(now){
    frame=0;
    if(!dialog.open||document.hidden)return;
    const dt=Math.min(.08,(now-last)/1000);last=now;
    stepPose(pose,new Set(held.values()),dt,flying);draw();
    if(held.size||pose.target!==pose.height||(!calm.checked&&pose.height>0))frame=requestAnimationFrame(tick);
  }
  function wake(){
    if(!frame){last=performance.now();frame=requestAnimationFrame(tick);}
  }
  function release(id){
    const action=held.get(id);held.delete(id);
    if(action)get(action+'Key').classList.toggle('held',[...held.values()].includes(action));
  }
  function clear(){for(const id of held.keys())release(id);}
  function press(id,action){
    if(!dialog.open||held.has(id)||(!flying&&['up','down'].includes(action)))return;
    held.set(id,action);get(action+'Key').classList.add('held');
    stepPose(pose,new Set([action]),.055,flying);draw();wake();
  }
  for(const b of dialog.querySelectorAll('[data-drive]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(e.pointerId,b.dataset.drive);};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release(e.pointerId);
    b.onclick=e=>{if(e.detail===0){press('tap',b.dataset.drive);release('tap');}};
  }
  dialog.onkeydown=e=>{if(keys[e.code]&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();press(e.code,keys[e.code]);}};
  dialog.onkeyup=e=>release(e.code);
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{
    if(!dialog.open)return;
    clear();cancelAnimationFrame(frame);frame=0;if(!document.hidden)wake();
  });
  const fit=()=>{
    if(!dialog.open||!canvas.clientHeight)return;
    cam.aspect=canvas.clientWidth/canvas.clientHeight;cam.updateProjectionMatrix();
    resize();draw();
  };
  new ResizeObserver(fit).observe(viewport);
  function reset(){
    clear();pose=startPose(flying);if(calm.checked)pose.height=pose.target;
    draw();wake();
  }
  get('driveCamera').onclick=()=>{follow=!follow;get('driveCamera').textContent=follow?'Wide view':'Follow robot';draw();};
  get('homeRobot').onclick=reset;
  get('landRobot').onclick=()=>{pose.target=pose.height>.02?0:1.6;if(calm.checked)pose.height=pose.target;draw();wake();};
  get('pilotRobot').onclick=()=>{
    stop();
    const data=design();
    flying=airworthy(data);
    get('altitudeKeys').hidden=!flying;
    get('driveTitle').textContent=flying?'Flight controller':'Robot controller';
    const box=new T.Box3().setFromObject(robot),center=box.getCenter(new T.Vector3());
    center.y=box.min.y;
    rig.scale.setScalar(Math.min(1,2.65/Math.max(...box.getSize(new T.Vector3()).toArray())));
    parts=robot.children.map((m,i)=>{
      const clone=m.clone(true);clone.position.sub(center);rig.add(clone);
      return {type:data[i].type,rotation:m.quaternion.clone(),side:m.position.x<0?-1:1};
    });
    leds=powerLeds(T,rig,data);
    home=canvas.nextSibling;
    canvas.inert=true;viewport.append(canvas);dialog.showModal();
    follow=matchMedia('(max-width:700px)').matches;
    get('driveCamera').textContent=follow?'Wide view':'Follow robot';
    reset();fit();
  };
  function exit(){
    if(!home)return;
    clear();cancelAnimationFrame(frame);frame=0;
    leds.dispose();rig.clear();home.before(canvas);home=null;canvas.inert=false;resize();
  }
  get('exitDrive').onclick=()=>dialog.close();
  dialog.onclose=exit;
  addEventListener('hashchange',()=>{if(dialog.open)dialog.close();});
  return {active:()=>!!home};
}
