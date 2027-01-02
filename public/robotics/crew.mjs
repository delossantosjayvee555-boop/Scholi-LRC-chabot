import {fieldRig} from './field-rig.mjs';
import {coast,shore,surface} from './coast.mjs';
const colors=['#fff','#ffbd46','#f398ff','#94ff83','#ff927b','#b3afff','#6ffaff'];
import {channels,velocity,wrap,predict,contact} from './contact.mjs';
import {constrain} from './coast.mjs';
const get=id=>document.getElementById(id);
export function crew(T,scene,parts,texture,pose,wake,spawn){
 function label(rig,i){
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#091c35';ctx.beginPath();ctx.roundRect(2,2,124,60,23);ctx.fill();
  ctx.strokeStyle=colors[i];ctx.lineWidth=4;ctx.stroke();ctx.fillStyle=colors[i];ctx.font='bold 40px system-ui';ctx.textAlign='center';ctx.fillText('P'+i,64,46);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,transparent:true}));
  sprite.scale.set(1.2,.6,1);sprite.position.y=new T.Box3().setFromObject(rig.root).max.y+.43;
  rig.root.add(sprite);
 }
 const peers=new Map(),local=fieldRig(T,parts,texture,true);
 scene.add(local.root);
 const status=get('crewStatus'),map=get('coastMap').getContext('2d');
 const base=document.createElement('canvas');base.width=base.height=300;
 const g=base.getContext('2d');
 for(let i=0;i<150;i++)for(let j=0;j<150;j++){
  const x=i-75,z=j-107,y=coast(x,z);
  g.fillStyle=y<0?'#155479':y<.96?'#cbba83':y>12?'#90a6b3':y>7?'#4f8571':'#316856';
  g.fillRect(i*2,j*2,2,2);
 }
 g.strokeStyle='#ffffff36';
 for(let i=0;i<=300;i+=50){g.beginPath();g.moveTo(0,i);g.lineTo(300,i);g.moveTo(i,0);g.lineTo(i,300);g.stroke()}
 g.fillStyle='white';g.font='bold 20px system-ui';g.fillText('N ↑',130,24);
 g.font='bold 16px system-ui';g.fillText('RIDGE',32,68);g.fillText('SEA',226,90);
 let slot=0,timer,version=0,dead=false,last=0,failures=0,pilot,previous,sent=0;
 let impulseX=0,impulseZ=0,impactUntil=0;
 function ui(message,busy=false){
  get('joinCrew').hidden=!!slot||busy;get('leaveCrew').hidden=!slot&&!busy;
  if(status.textContent!==message)status.textContent=message;
 }
 function leave(message='Solo exploration'){
  clearTimeout(timer);version++;
  if(pilot)send('leave').catch(()=>{});
  pilot=null;slot=0;previous=null;impulseX=impulseZ=impactUntil=0;
  peers.forEach(p=>p.rig.dispose());peers.clear();ui(message);if(!dead)wake();
 }
 async function send(op){
  const v=pose(),now=performance.now();
  const speed=velocity(v,previous,(now-sent)/1000);
  previous={...v};sent=now;
  const data={action:'robotRoom',op,auto:true,pilot,velocity:speed,parts:op==='match'?parts:undefined,
   pose:channels.map(k=>+(k==='yaw'?wrap(v.yaw):v[k]).toFixed(4)),
   known:Object.fromEntries([...peers].map(([k,p])=>[k,p.rev]))};
  const r=await fetch('/api/chat/account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(5000),keepalive:op==='leave'});
  const j=await r.json();
  if(!r.ok)throw Object.assign(Error(r.status===401?'Solo · Sign in to play together.':r.status===403?'Solo · Multiplayer needs plan access.':r.status===409?'Coast busy · Try again.':'Connection interrupted.'),{stop:r.status<500});
  return j;
 }
 async function sync(op){
  const id=version,start=performance.now();
  if(!slot)ui('Finding pilots…',true);
  try{
   const j=await send(op);
   if(dead||id!==version)return;
   if(j.renew)return sync('match');
   if(slot!==j.slot){
    slot=j.slot;spawn(slot,true);previous=null;
   }
   failures=0;
   const now=performance.now();
   for(const [key,p] of peers)if(!j.peers.some(r=>r.slot===key)){p.rig.dispose();peers.delete(key)}
   for(const r of j.peers){
    const target=Object.fromEntries(channels.map((k,i)=>[k,r.pose[i]]));
    let peer=peers.get(r.slot);
    if(!peer||peer.rev!==r.rev){
     peer?.rig.dispose();
     const rig=fieldRig(T,JSON.parse(r.model),texture,false);label(rig,r.slot);scene.add(rig.root);
     peer={rig,rev:r.rev,pose:{...target}};peers.set(r.slot,peer);
    }
    peer.target=target;peer.velocity=r.velocity;peer.at=now-r.age-Math.min(140,(now-start)/2);
   }
   ui('Pilot '+slot+' · '+(peers.size+1)+'/6 online');wake();
   const interval=document.hidden?3000:peers.size?125:600;
   timer=setTimeout(()=>sync('sync'),Math.max(12,interval-(performance.now()-start)));
  }catch(e){
   if(dead||id!==version)return;
   if(e.stop||++failures>4){leave(e.stop?e.message:'Solo · Connection lost');return}
   ui('Reconnecting…',true);timer=setTimeout(()=>sync(slot?'sync':'match'),500*failures);
  }
 }
 function join(){
  if(dead||pilot)return;
  pilot=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  failures=0;sync('match');
 }
 get('joinCrew').onclick=join;
 get('leaveCrew').onclick=()=>leave();
 // The controller resets its pose immediately after constructing the coast.
 queueMicrotask(join);
 function marker(v,i){
  const x=(v.x+75)*2,y=(v.z+107)*2;
  map.save();map.translate(x,y);map.fillStyle=colors[i];map.strokeStyle='#07172b';map.lineWidth=3;
  map.save();map.rotate(-v.yaw);map.beginPath();map.moveTo(0,13);map.lineTo(-8,-8);map.lineTo(8,-8);map.closePath();map.fill();map.stroke();map.restore();
  if(i){map.font='bold 20px system-ui';map.strokeText(i,10,-4);map.fillText(i,10,-4)}map.restore();
 }
 return {kind:local.kind,get slot(){return slot},get online(){return peers.size>0},
 physics(v,old,dt,calm){
  const now=performance.now();
  v.x+=impulseX*dt;v.z+=impulseZ*dt;
  impulseX*=Math.exp(-9*dt);impulseZ*=Math.exp(-9*dt);
  constrain(v,local.kind);
  for(const [i,p] of peers){
   const before={...p.pose};
   predict(p,now,Math.max(.001,dt));
   if(Math.hypot(p.pose.x-before.x,p.pose.z-before.z)>4)Object.assign(before,p.pose);
   const hit=contact(v,old,local,p.pose,before,p.rig,slot,i);
   if(!hit||now<impactUntil||hit.normalSpeed<.001)continue;
   const rebound=Math.min(3.5,hit.normalSpeed/Math.max(dt,.008)*hit.ratio*.8);
   impulseX=hit.nx*rebound;impulseZ=hit.nz*rebound;
   impactUntil=now+380;
   get('bumpNotice').textContent='Bump · P'+i;
  }
  get('bumpNotice').hidden=now>=impactUntil;
 },
 frame(cam){
  const pilots=[pose(),...[...peers.values()].map(p=>p.pose)];
  const center=k=>(Math.max(...pilots.map(p=>p[k]))+Math.min(...pilots.map(p=>p[k])))/2;
  const x=center('x'),z=center('z'),y=Math.max(...pilots.map(p=>surface('land',p.x,p.z)+p.height));
  const d=Math.min(108,Math.max(15,...pilots.map(p=>3.6*Math.max((Math.abs(p.x-x)+2)/cam.aspect,Math.abs(p.z-z)+2))));
  cam.position.set(x,y+d*.68,z+d*.79);cam.lookAt(x,y*.72+1,z);
 },
 update(t,calm,anticipation){
  const now=performance.now(),dt=Math.min(.15,(now-last)/1000);last=now;
  const v=pose();local.update(v,t,dt,calm,anticipation);map.drawImage(base,0,0);
  for(const [i,p] of peers){
   p.rig.update(p.pose,t,dt,calm);marker(p.pose,i);
  }
  marker(v,0);
  get('coastReadout').textContent=(v.x>shore(v.z)?'Open sea':coast(v.x,v.z)>6?'High ridge':'Coastal trail')+' · '+(Math.max(0,coast(v.x,v.z))+v.height).toFixed(1)+' m · '+(slot?'P'+slot+' / ':'')+'You in white';
 },dispose(){dead=true;leave();local.dispose();for(const k of ['joinCrew','leaveCrew'])get(k).onclick=null}};
}
