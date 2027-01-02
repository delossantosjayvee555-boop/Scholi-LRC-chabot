// One deterministic height field for rendering, vehicle contact and foot placement.
export const shore=z=>5+4*Math.sin(z*.108)+2*Math.sin(z*.21);
export function coast(x,z){
 const d=shore(z)-x;
 const ridge=(cx,cz,w,h)=>h*Math.exp(-((x-cx)**2+(z-cz)**2)/(w*w));
 const hills=ridge(-19,-33,17,11)+ridge(-49,-73,22,19)+ridge(-58,12,18,13)+ridge(-9,-83,12,6);
 const folds=.45*Math.sin(.24*x+.12*z)+.38*Math.sin(.32*z)*Math.cos(.19*x);
 return d<0?Math.max(-5,d*.32):Math.min(1,d/8)*(1.3+hills+folds);
}
export function surface(kind,x,z){
 return kind==='sea'?0:Math.max(0,coast(x,z));
}
export function constrain(p,kind){
 p.z=Math.max(-104,Math.min(40,p.z));p.x=Math.max(-72,Math.min(72,p.x));
 if(kind==='land')p.x=Math.min(p.x,shore(p.z)-1.4);
 if(kind==='sea')p.x=Math.max(p.x,shore(p.z)+1.4);
}
export function island(T,quality){
 const root=new T.Group(),n=quality==='low'?144:240;
 const geo=new T.PlaneGeometry(216,216,n,n).rotateX(-Math.PI/2).translate(0,0,-32);
 const pos=geo.attributes.position,colors=[];
 let seed=389;
 const random=()=> (seed=seed*16807%2147483647)/2147483647;
 const trail=z=>-17+6*Math.sin(z*.115);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),h=coast(x,z);
  pos.setY(i,h);
  const c=new T.Color(h<.96?0xf5d797:Math.abs(x-trail(z))<2.4?0xc79761:h>16?0xd9edff:h>11?0x758490:h>3?0x65995a:0x51a577);
  c.multiplyScalar(.82+.23*random());colors.push(c.r,c.g,c.b);
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const terrain=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
 const water=new T.Mesh(new T.PlaneGeometry(238,238),new T.MeshStandardMaterial({color:0x098ba1,roughness:.18,metalness:.25}));
 water.rotation.x=-Math.PI/2;water.position.z=-32;root.add(terrain,water);
 const trees=[],rocks=[],snow=[],buoys=[],clouds=[];
 for(let i=0;i<680;i++){
  const x=-random()*96,z=random()*190-127,h=coast(x,z);
  if(h<1.2||h>15||Math.abs(x-trail(z))<4||x>-8||Math.sin(x*.21+z*.12)<-.12)continue;
  const size=.65+random()*1.3;
  trees.push([x,h,z,size]);
 }
 for(let i=0;i<45;i++){
  const x=i<22?-92+random()*6:random()*190-95,z=i<22?random()*190-126:(i%2?60:-124),h=12+random()*25;
  rocks.push([x,h*.42,z,h]);snow.push([x,h*.82,z,h*.22]);
 }
 for(let z=-100;z<41;z+=12)buoys.push([shore(z)+11,.35,z,1]);
 for(let i=0;i<66;i++)clouds.push([random()*170-85,24+random()*10,random()*170-118,1+random()]);
 function batch(shape,color,items,w,h,d,y){
  const m=new T.InstancedMesh(shape,new T.MeshStandardMaterial({color,roughness:.85}),items.length);
  items.forEach(([x,base,z,r],i)=>m.setMatrixAt(i,new T.Matrix4().makeScale(w*r,h*r,d*r).setPosition(x,base+r*y,z)));
  root.add(m);
 }
 const cone=()=>new T.ConeGeometry(1,1,9);
 batch(new T.CylinderGeometry(.1,.14,1,6),0x654531,trees,1,1.5,1,.5);
 batch(cone(),0x145848,trees,.92,2.5,.92,1.7);
 batch(cone(),0x27826a,trees,.65,1.8,.65,2.52);
 batch(cone(),0x48607a,rocks,.56,1,.56,0);batch(cone(),0xf8fbff,snow,.57,1,.57,0);
 batch(new T.CylinderGeometry(.14,.28,1,10),0xff612f,buoys,1,1,1,0);
 batch(new T.OctahedronGeometry(),0xffffff,clouds,4,.63,1.7,0);
 const hoops=[[-19,-33],[-49,-73],[27,-64],[46,-20]].map(([x,z])=>{
  const hoop=new T.Mesh(new T.TorusGeometry(2.5,.095,8,48),new T.MeshBasicMaterial({color:x<0?0xffbf50:0x69ffff}));
  hoop.position.set(x,surface('land',x,z)+1.45,z);root.add(hoop);return hoop;
 });
 const birds=Array.from({length:9},()=>{
  const b=new T.Group();
  for(const s of [-1,1]){
   const m=new T.Mesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:0x193246}));
   m.position.x=.43*s;m.scale.set(.49,.06,.14);b.add(m);
  }
  root.add(b);return b;
 });
 return {shared:true,root,water,terrain,hoops,update(t){
  hoops.forEach(m=>m.material.color.set(m.position.x<0?0xffbf50:0x69ffff));
  birds.forEach((b,i)=>{b.position.set(10+16*Math.sin(.26*t+i),7+i%3,-i*7+6*Math.cos(t*.3+i));b.children.forEach((m,j)=>m.rotation.z=(j?1:-1)*.5*Math.sin(t*9+i));});
 },dispose(){
  root.removeFromParent();root.traverse(m=>{if(m.isInstancedMesh)m.dispose();m.geometry?.dispose();m.material?.dispose()});
 }};
}
