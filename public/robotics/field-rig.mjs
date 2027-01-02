import {partGeometry,finishPart} from './robot-style.mjs';
import {airworthy} from './inventor.mjs';
import {surface} from './coast.mjs';

export const domain=parts=>airworthy(parts)?'air':parts.some(p=>p.type==='propeller')?(parts.some(p=>p.type==='wheel')?'amphibious':'sea'):'land';
// Two equal links in the hip's sagittal plane. Clamp unreachable foot targets.
export function solveLeg(down,forward,length){
 const reach=Math.min(1,Math.hypot(down,forward)/(2*length));
 const bend=Math.acos(reach);
 return [Math.atan2(forward,down)+bend,-2*bend];
}
function armor(T,w,h,d){
 const path=new T.Shape(),r=.045;
 const x=w/2-r,y=h/2-r;
 path.moveTo(-x,-y);path.lineTo(x,-y);path.lineTo(x,y);path.lineTo(-x,y);path.closePath();
 const g=new T.ExtrudeGeometry(path,{depth:d-2*r,bevelSegments:3,bevelSize:r,bevelThickness:r}).center();
 const a=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<a.count;i++)uv.setXY(i,a.getX(i)/w+.5,a.getY(i)/h+.5);
 return g;
}
// Planar Boolean difference before extrusion makes actual through-holes.
export function grille(T){
 const s=new T.Shape();
 s.moveTo(-.39,-.08);s.lineTo(.39,-.08);s.lineTo(.39,.08);s.lineTo(-.39,.08);s.closePath();
 for(let i=-3;i<=3;i++){
  const hole=new T.Path();hole.absarc(i*.105,0,.035,0,Math.PI*2,true);s.holes.push(hole);
 }
 return new T.ExtrudeGeometry(s,{depth:.02,curveSegments:5,bevelThickness:.006,bevelSize:.005,bevelSegments:2}).center();
}
function detail(T,m,w,h,d){
 // Irregular exposed alloy along the two chamfered shoulders.
 const chips=[];
 for(const side of [-1,1])for(let i=0;i<20;i++){
  const x=(i/20-.5)*(w-.15),y=h/2-.012,z=side*(d/2-.01);
  const l=.005+.028*(.5+.5*Math.sin(i*43+side));
  chips.push(x,y+.009,z-side*.016,x+l,y,z,x,y-.012,z+side*.009);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(chips,3));
 m.add(new T.Mesh(geo,new T.MeshBasicMaterial({color:0xc8d5dc,side:T.DoubleSide})));
}
export function fieldRig(T,parts,texture,full){
 const root=new T.Group(),body=new T.Group(),kind=domain(parts),moves=[];
 root.add(body);
 for(const p of parts){
  const mat=new T.MeshStandardMaterial({color:p.pattern==='plain'?p.color:0xffffff,
   map:p.pattern==='plain'?null:texture(p.color,p.pattern),metalness:p.material==='metal'?.75:.12,
   roughness:p.material==='metal'?.31:.58,transparent:p.material==='glass',opacity:p.material==='glass'?.48:1,
   emissive:p.material==='glow'||p.type==='light'?p.color:0,emissiveIntensity:1.7});
  const shell=p.shape==='box'&&['body','head'].includes(p.type);
  const dims=p.type==='head'?[.8,.8,.64]:[1.2,1.2,.96];
  const joint=new T.Group();body.add(joint);
  joint.position.set(p.x,p.y,p.z);joint.rotation.set(...[p.rx,p.ry,p.rz].map(T.MathUtils.degToRad));
  const side=(p.x<0?-1:1)*(p.z<0?-1:1);
  if(p.type==='leg'&&p.shape==='box'&&!p.rx&&!p.ry&&!p.rz){
   const l=.45*p.sy,knee=new T.Group();joint.position.y+=l;
   knee.position.y=-l;joint.add(knee);
   for(const link of [joint,knee]){
    const segment=new T.Mesh(new T.BoxGeometry(.29*p.sx,l,.29*p.sz),mat);
    segment.position.y=-l/2;link.add(segment);
   }
   knee.add(new T.Mesh(new T.CylinderGeometry(.135*p.sz,.135*p.sz,.32*p.sx,12).rotateZ(Math.PI/2),new T.MeshStandardMaterial({color:0x233958})));
   moves.push((v,stride,speed)=>{
    const wave=side*Math.sin(stride),step=side*Math.cos(stride);
    const f=step*l*.48*speed;
    const dy=surface(kind,v.x+(p.x*Math.cos(v.yaw)+(p.z+f)*Math.sin(v.yaw))*body.scale.x,v.z+(-p.x*Math.sin(v.yaw)+(p.z+f)*Math.cos(v.yaw))*body.scale.x)-surface(kind,v.x,v.z);
    const [a,b]=solveLeg(Math.max(l,2*l-Math.max(0,wave)*l*.48*speed-Math.max(0,dy)/body.scale.x),f,l);
    joint.rotation.x=-a;knee.rotation.x=-b;
   });
   continue;
  }
  const m=new T.Mesh(shell?armor(T,...dims):partGeometry(T,p),mat);
  m.scale.set(p.sx,p.sy,p.sz);joint.add(m);
  if(full||parts.length<26)finishPart(T,m,p,parts);
  if(shell){
   detail(T,m,...dims);
   if(p.type==='body'){
    const plate=new T.Mesh(grille(T),new T.MeshStandardMaterial({color:0x263b54,metalness:.7,roughness:.32}));
    plate.position.set(0,.33,-.504);m.add(plate);
   }
  }
  moves.push((v,stride,speed,t)=>{
   if(p.type==='wheel')m.rotation.x=v.travel/(.4*p.sy*body.scale.x);
   if(p.type==='propeller')m.rotation.y=v.phase*21;
   if(p.type==='arm'||p.type==='leg')m.rotation.x=side*Math.sin(stride-.32)*.48*speed;
   if(p.type==='wing')m.rotation.z=side*Math.sin(t*5)*(.025+.08*speed);
   if(p.type==='sensor')m.rotation.y=Math.sin(t*2)*.15;
  });
 }
 const box=new T.Box3().setFromObject(body),center=box.getCenter(new T.Vector3());
 center.y=box.min.y;
 body.scale.setScalar(Math.min(1,2.65/Math.max(...box.getSize(new T.Vector3()).toArray())));
 body.position.copy(center).multiplyScalar(-body.scale.x);
 root.traverse(m=>{if(m.isMesh)m.castShadow=true});
 const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({
  transparent:true,opacity:.34,depthWrite:false,color:0x051c32,polygonOffset:true,polygonOffsetFactor:-2
 }));
 shadow.rotation.x=-Math.PI/2;shadow.scale.set(.98,.74,1);root.add(shadow);
 let previous=0,velocity=0,sway=0;
 const bounds=box.getSize(new T.Vector3()).multiplyScalar(body.scale.x);
 const radius=Math.max(.32,Math.hypot(bounds.x,bounds.z)*.39);
 const mass=Math.max(.35,bounds.x*bounds.z*bounds.y);
 return {root,kind,radius,mass,height:bounds.y,update(v,t,dt,calm,anticipation=0){
  const y=surface(kind,v.x,v.z),dx=Math.sin(v.yaw),dz=Math.cos(v.yaw);
  const speed=Math.min(1,Math.abs(v.travel-previous)/Math.max(.001,dt*3));
  previous=v.travel;
  const acceleration=speed-velocity;
  velocity+=acceleration*Math.min(1,dt*11);
  sway+=(acceleration-sway)*Math.min(1,dt*16);
  const grounded=kind==='land'||kind==='amphibious'||(kind==='air'&&v.height<.1);
  shadow.visible=grounded&&y>.08;
  shadow.position.y=-.008;
  const slope=(x,z)=>Math.atan2(surface(kind,v.x+x*.7,v.z+z*.7)-surface(kind,v.x-x*.7,v.z-z*.7),1.4);
  root.position.set(v.x,y+.055+v.height+(kind==='sea'?-.122+.036*Math.sin(t*2.4):0),v.z);
  root.rotation.set((grounded?-slope(dx,dz):0)+(calm?0:.095*sway-.12*Math.sin(Math.PI*anticipation/.14)),v.yaw,(grounded?slope(dz,-dx):kind==='sea'?.045*Math.sin(t*1.85):0),'YXZ');
  moves.forEach(f=>f(v,v.travel*5,velocity,t));
 },dispose(){
  root.removeFromParent();
  const resources=new Set();
  root.traverse(m=>{if(m.geometry&&!m.isSprite)resources.add(m.geometry);if(m.material){resources.add(m.material);if(m.material.map)resources.add(m.material.map)}});
  resources.forEach(r=>r.dispose());
 }};
}
