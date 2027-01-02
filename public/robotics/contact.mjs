import {surface,constrain} from './coast.mjs';

export const channels=['x','z','yaw','height','travel','phase'];
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function velocity(now,old,seconds){
 return channels.map(k=>{
  if(!old||seconds<.008||seconds>1)return 0;
  const d=now[k]-old[k],v=(k==='yaw'?wrap(d):d)/seconds;
  return Math.abs(v)>8?0:+v.toFixed(3);
 });
}
// Bound extrapolation so a dropped connection cannot drive a robot across the island.
export function predict(peer,now,dt){
 const a=peer.pose,b=peer.target;
 const ahead=Math.min(.32,Math.max(0,(now-peer.at)/1000));
 const gain=Math.hypot(b.x-a.x,b.z-a.z)>6?1:1-Math.exp(-dt*22);
 channels.forEach((k,i)=>{
  const d=b[k]+peer.velocity[i]*ahead-a[k];
  a[k]+=(k==='yaw'?wrap(d):d)*gain;
 });
 a.height=Math.max(0,Math.min(10,a.height));
 constrain(a,peer.rig.kind);
}
// Sweep a chassis disc against another moving chassis, preserving tangential motion.
// Vertical intervals are in world coordinates, including terrain and flight height.
export function contact(a,old,body,b,prev,other,slot,id){
 const bottom=(v,r)=>surface(r.kind,v.x,v.z)+v.height;
 const y=bottom(a,body),h=bottom(b,other);
 if(y>=h+other.height||h>=y+body.height)return null;
 const x=old.x-prev.x,z=old.z-prev.z,dx=a.x-b.x-x,dz=a.z-b.z-z;
 const radius=body.radius+other.radius;
 const speed2=dx*dx+dz*dz,approach=x*dx+z*dz;
 const gap=x*x+z*z-radius*radius;
 let t=0;
 if(gap>0){
  const discriminant=approach*approach-speed2*gap;
  if(approach>=0||discriminant<0)return null;
  t=(-approach-Math.sqrt(discriminant))/speed2;
  if(t>1)return null;
 }
 let nx=x+dx*t,nz=z+dz*t;
 const len=Math.hypot(nx,nz);
 if(len<1e-6){nx=slot<id?-1:1;nz=0}else{nx/=len;nz/=len}
 const push=radius-((a.x-b.x)*nx+(a.z-b.z)*nz);
 if(push<=0)return null;
 a.x+=nx*(push+.001);a.z+=nz*(push+.001);
 constrain(a,body.kind);
 return {nx,nz,normalSpeed:Math.max(0,-dx*nx-dz*nz),ratio:other.mass/(body.mass+other.mass)};
}
