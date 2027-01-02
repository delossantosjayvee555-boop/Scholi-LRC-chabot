import { TEMPLATES, part, shipStyles } from './design.mjs';

// Keep the default kit intact. Alternative kits use standard editable parts,
// so storage, undo, the gallery and Program work without a schema change.
export const kits = {
  Original:null,
  Polar:['#d8e9ff','#3258ac','#11ced5','#202b50'],
  Ember:['#ff762e','#822844','#ffe867','#292239'],
  Orbit:['#7854da','#262753','#79ffe8','#131532']
};
export function kit(name,style='Original'){
  const parts=TEMPLATES[name](style);
  const colors=kits[style];
  if(!colors)return parts;
  if(style==='Orbit' && name==='Fantasy flyer'){
    for(const x of [-1.5,1.5])parts.push(part('motor',[x,.55,0]),part('propeller',[x,.95,0]));
  }
  const boat=parts.filter(p=>p.type==='propeller').length===1;
  for(const p of parts){
    const main=['body','head'].includes(p.type);
    const trim=['board','sensor','light','eye'].includes(p.type);
    p.color=colors[main?0:trim?2:p.type==='wheel'?3:1];
    if(shipStyles[name])continue;
    if(style==='Polar'){
      if(main){p.sx*=1.12;p.sz*=1.08;}
      if(p.type==='wheel'){p.sy=p.sz=1.15;}
      if(p.type==='wing')p.sz=1.3;
    }else if(style==='Ember'){
      if(main){p.sy*=1.09;p.pattern='stripes';}
      if(p.type==='propeller')p.sx=1.14;
      if(p.type==='arm')p.sx=1.3;
    }else{
      if(main){if(!boat)p.material='metal';p.sz*=1.12;}
      if(p.type==='eye'||p.type==='light')p.material='glow';
      if(p.type==='wheel')p.sx=1.3;
      if(p.type==='propeller')p.sz=1.5;
      if(p.type==='wing')p.sx=1.12;
    }
  }
  return parts;
}
export function airworthy(parts){
  const n=t=>parts.filter(p=>p.type===t).length;
  return n('propeller')>=2 || (n('wing')>0 && (!n('wheel') || n('propeller')>0));
}
export function startPose(flying){
  return {x:0,z:0,yaw:Math.PI,height:0,target:flying?1.6:0,travel:0,phase:0};
}
export function stepPose(p,input,dt,flying,expedition=false){
  const clamp=(n,b)=>Math.min(b,Math.max(-b,n));
  const axis=(a,b)=>Number(input.has(a))-Number(input.has(b));
  p.yaw+=axis('left','right')*dt*2;
  if(flying){
    const lift=axis('up','down');
    if(lift)p.target=Math.max(0,Math.min(expedition==='coast'?10:3.6,p.height+lift*dt*2));
    p.height+=clamp(p.target-p.height,dt*2);
  }
  const delta=axis('forward','back')*dt*3.4;
  const x=clamp(p.x+Math.sin(p.yaw)*delta,expedition==='coast'?72:expedition?8:5.8);
  const z=Math.max(expedition==='coast'?-104:expedition?-58:-4,Math.min(expedition==='coast'?40:4,p.z+Math.cos(p.yaw)*delta));
  p.travel+=Math.sign(delta)*Math.hypot(x-p.x,z-p.z);
  p.x=x;p.z=z;
  if(p.height>0||delta)p.phase+=dt;
}
