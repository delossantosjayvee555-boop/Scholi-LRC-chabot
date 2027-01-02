import {expeditionFX} from './expedition-fx.mjs';
import {landscape,gates,elevation,reached,weather} from './expedition.mjs';
import {soundscape} from './expedition-audio.mjs';
import {airworthy,startPose,stepPose} from './inventor.mjs';
import {island,surface,constrain} from './coast.mjs';
import {crew} from './crew.mjs';
import {powerLeds} from './led.mjs';

// Reuse the studio WebGL context, but never move the editable originals.
export function installController({T,renderer,canvas,robot,design,stop,resize,texture}){
  const get=id=>document.getElementById(id);
  const dialog=get('controller'), viewport=get('driveView'), calm=get('calm');
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(43,1,.1,90);
  const rig=new T.Group(), pad=new T.Group();
  const sun=new T.DirectionalLight(0xffffff,2.3);
  sun.position.set(4,7,5);
  scene.add(new T.HemisphereLight(0xeafaff,0x87a4ff,1.7),sun,rig,pad);
  const arena=new T.Group();scene.add(arena);
  const ground=new T.Mesh(new T.PlaneGeometry(15,11),new T.MeshBasicMaterial({color:0x101a39}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.025;
  arena.add(ground);
  const grid=new T.GridHelper(15,15,0x46539d,0x26386a);
  grid.scale.z=11/15;arena.add(grid);
  for(const sign of [-1,1]){
    for(const [w,d,x,z] of [[15,.065,0,sign*5.47],[.065,11,sign*7.47,0]]){
      const rail=new T.Mesh(new T.BoxGeometry(w,.08,d),new T.MeshBasicMaterial({color:0x68edff}));
      rail.position.set(x,0,z);arena.add(rail);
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
  const terrain=get('terrain'),audioButton=get('expSound');
  let fx,world,mode,types,next,time,sound,enabled=false;
  let team,worm=false,anticipation=0,moving=false;
  const coastMode=()=>mode==='coast';
  function spawn(slot=1,joining=false){
    if(joining){follow=false;worm=false;get('wormCam').setAttribute('aria-pressed','false');get('driveCamera').textContent='Follow robot'}
    pose.x=team.kind==='sea'?10:team.kind==='air'?-4:1;
    pose.z=[0,-3,3,-6,6,-9][slot-1];
    constrain(pose,team.kind);
  }
  function audio(){
    enabled=get('robotSound').checked;
    sound?.close();sound=null;
    if(enabled){
      try{sound=soundscape(design(),team?.kind||mode);}
      catch{enabled=false;audioButton.disabled=true;}
    }
    audioButton.textContent=enabled?'Sound on':'Sound off';
    audioButton.setAttribute('aria-pressed',String(enabled));
    wake();
  }
  audioButton.onclick=()=>{get('robotSound').checked=!enabled;audio();};
  function change(){
    team?.dispose();team=null;
    mode=terrain.value;
    worm=false;get('wormCam').setAttribute('aria-pressed','false');
    rig.visible=pad.visible=!coastMode();
    get('fieldUI').hidden=!coastMode();get('openCoast').hidden=coastMode();
    cam.far=coastMode()?155:90;cam.near=.06;
    if(coastMode())team=crew(T,scene,design(),texture,()=>pose,wake,spawn);
    fx?.dispose();fx=null;world?.dispose();world=null;
    arena.visible=mode==='grid';
    get('climate').hidden=arena.visible;
    if(!arena.visible){
      world=team?island(T,get("quality").value):landscape(T,mode,get('quality').value);scene.add(world.root);
      fx=expeditionFX(T,renderer,scene,cam,world,sun,rig,get('quality').value);
    }
    scene.background=world?new T.Color(0x9edfff):null;
    scene.fog=world?new T.Fog(0xbbeaff,17,65):null;
    follow=!!world||matchMedia('(max-width:700px)').matches;
    get('driveCamera').textContent=follow?(team?'Fleet view':'Wide view'):'Follow robot';
    reset();audio();fit();
  }
  get('climate').onchange=()=>{get('exitDrive').focus();draw();};
  get('openCoast').onclick=()=>{terrain.value='coast';change();get('exitDrive').focus()};
  terrain.onchange=()=>{change();get('exitDrive').focus();};
  function advance(input,dt){
    const old=pose.travel,oldX=pose.x,oldZ=pose.z;
    const thrust=input.has('forward')||input.has('back');
    if(team&&thrust&&!moving&&!calm.checked)anticipation=.14;
    moving=thrust;anticipation=Math.max(0,anticipation-dt);
    stepPose(pose,input,dt*(team?(anticipation?.3:1.65):1),flying,team?'coast':!!world);
    if(team){
      team.physics(pose,{x:oldX,z:oldZ},dt,calm.checked);
      pose.travel=old+Math.sign(pose.travel-old)*Math.hypot(pose.x-oldX,pose.z-oldZ);
    }
    sound?.update(pose,pose.travel!==old||input.has('left')||input.has('right'),world?weather(get('climate').value,time).rain:0);
  }
  function draw(){
    const {x,z,yaw,height,phase,travel}=pose;
    const base=team?surface(team.kind,x,z):elevation(mode,x,z);
    if(team){world.update(time,0);team.update(time,calm.checked,anticipation)}else if(world){
      if(reached(mode,pose,next))next++;
      world.update(time,next);
      const gate=gates[next];
      const bearing=gate?Math.atan2(gate[0]-x,gate[1]-z)-yaw:0;
      const angle=Math.atan2(Math.sin(bearing),Math.cos(bearing));
      const turn=Math.abs(angle)<.15?'↑':angle>0?'←':'→';
      get('routeInfo').textContent=gate?
        turn+' Rings '+next+'/'+gates.length+' · '+Math.round(Math.hypot(x-gate[0],z-gate[1]))+' m'+(mode==='air'?' · Aim ALT '+gate[2]:''):
        'Expedition complete · 5/5';
    }
    rig.position.set(x,base+.04+height+(mode==='sea'?.06*Math.sin(time*2.3):0),z);rig.rotation.y=yaw;
    pad.position.set(x,base+.04,z);pad.rotation.y=yaw;
    parts.forEach(({type,rotation,side},i)=>{
      const m=rig.children[i];m.quaternion.copy(rotation);
      if(type==='wheel')m.rotateX(travel/(.4*m.scale.y*rig.scale.x));
      if(type==='propeller')m.rotateY(phase*21);
      if(type==='leg'||type==='arm')m.rotateX(side*Math.sin(travel*5)*.48);
      if(type==='wing')m.rotateZ(side*Math.sin(phase*6)*.25);
    });
    const distance=Math.max(team?25:13,12/cam.aspect);
    if(worm){
      const dist=Math.max(4.8,4/cam.aspect);
      const cx=x+dist*Math.sin(yaw+.42),cz=z+dist*Math.cos(yaw+.42);
      const floor=team?Math.max(0,surface('land',cx,cz)):elevation(mode,cx,cz);
      cam.position.set(cx,floor+.23,cz);
      cam.lookAt(x,base+height+1.14,z);
    }else if(follow){
      const dist=team?Math.max(7.4,6/cam.aspect):6;
      cam.position.set(x-dist*Math.sin(yaw),base+height+(team?3.8:world?2.8:3.5),z-dist*Math.cos(yaw));
      if(team)cam.position.y=Math.max(cam.position.y,surface('land',cam.position.x,cam.position.z)+1.5);
      cam.lookAt(x,base+height+(team?1.13:world?1.61:.8),z);
    }else if(team){
      team.frame(cam);
    }else{
      cam.position.set(world?x:0,base+distance*.65,(world?z:0)+distance*.82);
      cam.lookAt(world?x:0,base+1.25,world?z:0);
    }
    if(fx)fx.render(time,get('climate').value,calm.checked);else renderer.render(scene,cam);
    get('driveStats').textContent='X '+x.toFixed(1)+'   Z '+(-z).toFixed(1)+(flying?'   ALT '+height.toFixed(1):'');
  }
  function tick(now){
    frame=0;
    if(!dialog.open||document.hidden)return;
    const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(.08,elapsed);last=now;
    if(!calm.checked)time+=elapsed;
    advance(new Set(held.values()),dt);draw();
    if(team?.online||sound||(!calm.checked&&world)||held.size||pose.target!==pose.height||(!calm.checked&&pose.height>0))frame=requestAnimationFrame(tick);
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
    advance(new Set([action]),.055);draw();wake();
  }
  for(const b of dialog.querySelectorAll('[data-drive]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(e.pointerId,b.dataset.drive);};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release(e.pointerId);
    b.onclick=e=>{if(e.detail===0){press('tap',b.dataset.drive);release('tap');}};
  }
  dialog.onkeydown=e=>{if(e.target.tagName==='INPUT')return;if((e.target.tagName!=='SELECT'||!e.code.startsWith('Arrow'))&&keys[e.code]&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();press(e.code,keys[e.code]);}};
  dialog.onkeyup=e=>release(e.code);
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{
    if(!dialog.open)return;
    clear();cancelAnimationFrame(frame);frame=0;if(document.hidden)sound?.pause();else{sound?.resume();wake();}
  });
  const fit=()=>{
    if(!dialog.open||!canvas.clientHeight)return;
    cam.aspect=canvas.clientWidth/canvas.clientHeight;cam.updateProjectionMatrix();
    resize();draw();
  };
  new ResizeObserver(fit).observe(viewport);
  function reset(){
    clear();moving=false;anticipation=0;next=0;time=0;get("routeInfo").textContent="";pose=startPose(flying);if(team)spawn(team.slot||1);if(calm.checked)pose.height=pose.target;
    draw();wake();
  }
  get('wormCam').onclick=()=>{worm=!worm;get('wormCam').setAttribute('aria-pressed',String(worm));draw()};
  get('driveCamera').onclick=()=>{worm=false;get('wormCam').setAttribute('aria-pressed','false');follow=!follow;get('driveCamera').textContent=follow?(team?'Fleet view':'Wide view'):'Follow robot';draw();};
  get('homeRobot').onclick=reset;
  get('landRobot').onclick=()=>{pose.target=pose.height>.02?0:1.6;if(calm.checked)pose.height=pose.target;draw();wake();};
  function launch(shared){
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
    types=new Set(data.map(p=>p.type));
    const sea=types.has('propeller')&&!flying;
    terrain.querySelector('[value="air"]').disabled=!flying;
    terrain.querySelector('[value="sea"]').disabled=!sea;
    terrain.querySelector('[value="land"]').disabled=sea&&!types.has('wheel');
    terrain.value=shared?'coast':flying?'air':sea?'sea':'land';
    change();
  };
  get('pilotRobot').onclick=()=>launch(false);
  get('pilotTogether').onclick=()=>launch(true);
  function exit(){
    if(!home)return;
    clear();cancelAnimationFrame(frame);frame=0;
    team?.dispose();team=null;cancelAnimationFrame(frame);frame=0;
    sound?.close();sound=null;fx?.dispose();fx=null;world?.dispose();world=null;
    leds.dispose();rig.clear();home.before(canvas);home=null;canvas.inert=false;resize();
  }
  get('exitDrive').onclick=()=>dialog.close();
  dialog.onclose=exit;
  addEventListener('hashchange',()=>{if(dialog.open)dialog.close();});
  return {active:()=>!!home};
}
