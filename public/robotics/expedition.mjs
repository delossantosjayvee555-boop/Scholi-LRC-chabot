// A navigable corridor through a deterministic low-poly landscape.
export const gates=[[0,-9,1.6],[3,-20,2.7],[-2,-32,1.4],[-4,-43,2.6],[0,-54,1.6]];
export function elevation(mode,x,z){
  if(mode==='sea'||mode==='grid')return 0;
  const hill=Math.sin(z*.19)*.6+.28*Math.cos(x*.37)+2.5*Math.exp(-((z+32)**2)/85);
  if(mode==='land')return hill;
  return Math.max(0,1.45*hill-.35);
}
export function reached(mode,p,i){
  const g=gates[i];
  return !!g && Math.hypot(p.x-g[0],p.z-g[1],mode==='air'?p.height-g[2]:0)<1.45;
}
export function landscape(T,mode){
  const root=new T.Group(), sea=mode==='sea', air=mode==='air';
  let seed=316;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const surface=(x,z)=>{
    const edge=Math.max(0,Math.abs(x)-9);
    if(sea)return -1.2+Math.min(edge*.36,3)+Math.sin(z*.33+x*.2);
    return elevation(mode,x,z)+(air?-.09:0)+Math.min(edge*.42,4)*Math.sin(z*.22+x*.28)-Math.min(edge*.22,1.9);
  };
  const terrain=new T.PlaneGeometry(96,130,96,130).rotateX(-Math.PI/2).translate(0,0,-27).toNonIndexed();
  const pos=terrain.attributes.position, colors=[];
  for(let i=0;i<pos.count;i+=3){
    const x=pos.getX(i),z=pos.getZ(i),h=surface(x,z);
    const k=gates.findIndex(g=>g[1]<=z);
    const [ax,az]=gates[k-1]||[0,0], [bx,bz]=gates[k]||[0,-60];
    const trail=Math.abs(x-ax-(bx-ax)*(z-az)/(bz-az))<2;
    const shade=h<.12&&(sea||Math.abs(x)>10||air)?0xf2d792:
      !sea&&!air&&trail?0xd4a36a:h>2?0x71a56b:0x58ae72;
    const c=new T.Color(shade).multiplyScalar(.68+.27*rand());
    for(let j=i;j<i+3;j++){
      pos.setY(j,surface(pos.getX(j),pos.getZ(j)));
      colors.push(c.r,c.g,c.b);
    }
  }
  terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  terrain.computeVertexNormals();
  root.add(new T.Mesh(terrain,new T.MeshLambertMaterial({vertexColors:true})));
  const batches=new Map();
  function add(shape,color,x,y,z,w,h,d=w){
    if(!batches.has(shape))batches.set(shape,[]);
    batches.get(shape).push({color,x,y,z,w,h,d});
  }
  const cone=new T.ConeGeometry(1,1,7), rock=new T.DodecahedronGeometry(1), block=new T.BoxGeometry();
  for(let i=0;i<125;i++){
    const x=(rand()-.5)*100,z=i<85?rand()*115-85:(i%2?20:-80)+rand()*6;
    if(Math.abs(x)<26&&z<17&&z>-71)continue;
    const h=6+rand()*16;
    add(cone,0x496888,x,h*.5-3,z,8+rand()*9,h);
    add(cone,0xe8f9ff,x,h*.87-3,z,3.6,h*.27);
  }
  for(let i=0;i<12;i++){
    const h=9+rand()*7,x=i*5-27;
    add(cone,0x517998,x,h*.5-3,-66,8,h);
    add(cone,0xf3ffff,x,h*.87-3,-66,2.2,h*.27);
  }
  for(let i=0;i<630;i++){
    const x=(i%2?1:-1)*(10+rand()*20),z=rand()*92-73,y=surface(x,z);
    if(y<.22)continue;
    const h=1.2+rand()*3.4;
    add(block,0x704536,x,y+.15*h,z,.17,h*.97);
    add(cone,0x14695a,x,y+.58*h,z,h*.28,h*.75);
    add(cone,0x259364,x,y+.86*h,z,h*.21,h*.59);
  }
  for(let i=0;i<38;i++){
    const x=rand()*70-35,y=12+rand()*6,z=rand()*110-85;
    for(let j=0;j<3;j++)add(rock,0xffffff,x+j*2,y+rand(),z,3,1,1.6);
  }
  const level=mode==='land'?-1:0;
  add(block,0x108ead,0,level-.1,-27,105,.2,130);
  for(let i=0;i<680;i++)add(block,0x71e5ef,rand()*60-30,level+.015,rand()*93-75,.25+rand(),.018,.07);
  for(const [geo,items] of batches){
    const batch=new T.InstancedMesh(geo,new T.MeshLambertMaterial({}),items.length);
    items.forEach(({color,x,y,z,w,h,d},i)=>{
      batch.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
      batch.setColorAt(i,new T.Color(color));
    });
    root.add(batch);
  }
  const hoops=gates.map(([x,z,a])=>{
    const m=new T.Mesh(new T.TorusGeometry(1.87,.098,6,48),new T.MeshBasicMaterial({color:0xffbb25}));
    m.position.set(x,elevation(mode,x,z)+(air?a+.75:.85),z);
    root.add(m);return m;
  });
  const birds=Array.from({length:7},()=>{
    const b=new T.Group();
    for(const sign of [-1,1]){
      const wing=new T.Mesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:0x18334a}));
      wing.scale.set(.44,.065,.19);wing.position.x=sign*.39;b.add(wing);
    }
    root.add(b);return b;
  });
  return {root,update(time,next){
    hoops.forEach((m,i)=>{m.visible=i>=next;m.material.color.set(i===next?0xffb21c:0xffffff);});
    birds.forEach((b,i)=>{
      const t=time*.38+i*1.25;
      b.position.set(11*Math.sin(t),5+i%3+Math.cos(t),-8-i*8+3*Math.cos(t));
      b.children.forEach((m,j)=>{m.rotation.z=(j?1:-1)*Math.sin(11*t)*.44;});
    });
  },dispose(){
    root.removeFromParent();
    root.traverse(m=>{if(m.isInstancedMesh)m.dispose();m.geometry?.dispose();m.material?.dispose();});
  }};
}
