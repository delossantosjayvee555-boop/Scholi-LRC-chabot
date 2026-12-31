import {SHAPEABLE} from './design.mjs';
export function partGeometry(T,p){
    const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h) => new T.CylinderGeometry(a, b, h, 24), ball = (r) => new T.SphereGeometry(r, 24, 16);
    if (SHAPEABLE.includes(p.type)) {
      const [w, h, d] = { body: [1.2, 1.2, 0.96], head: [0.8, 0.8, 0.64], eye: [0.24, 0.24, 0.24], arm: [0.25, 1.1, 0.25], leg: [0.3, 0.9, 0.3], wing: [1.6, 0.08, 0.7], sensor: [0.6, 0.25, 0.2], light: [0.28, 0.28, 0.28] }[p.type];
      const unit = { box: () => box(1, 1, 1), ball: () => ball(0.5), cylinder: () => cyl(0.5, 0.5, 1), cone: () => cyl(0.07, 0.55, 1) }[p.shape] ?? (() => box(1, 1, 1));
      return unit().scale(w, h, d);
    }
    if (p.type === 'wheel') return cyl(0.4, 0.4, 0.25).rotateZ(Math.PI / 2);
    if (p.type === 'motor') return cyl(0.18, 0.18, 0.4).rotateZ(Math.PI / 2);
    return { propeller: () => box(1.3, 0.06, 0.18), battery: () => box(0.8, 0.45, 0.35), board: () => box(0.7, 0.5, 0.08) }[p.type]();
  };

// All detailing stays in local space, below the editable mesh. Group the
// colored facets into one draw call per part, even on a 60-part invention.
export function finishPart(T,mesh,p,parts,selected=false){
  const ink=0x101735,steel=0x504b92,ice=0x8affff,white=0xe5efff,amber=0xffbf50;
  const edge=selected?0xffdd54:0xd8dbff;
  const add=node=>{node.raycast=()=>{};mesh.add(node);};
  const lines=new T.EdgesGeometry(mesh.geometry,19);
  if(lines.attributes.position.count){
    add(new T.LineSegments(lines,new T.LineBasicMaterial({color:edge})));
  }else lines.dispose();
  // Back faces give curved objects a continuous silhouette as they turn.
  const shell=new T.Mesh(mesh.geometry.clone(),new T.MeshBasicMaterial({
    side:T.BackSide,color:selected?amber:p.shape==='ball'?ice:ink,
    transparent:p.material==='glass',opacity:p.material==='glass' ? .26 : 1,depthWrite:false
  }));
  shell.scale.setScalar(selected?1.055:1.028);
  shell.renderOrder=-1;
  add(shell);
  const xyz=[],rgb=[];
  function stamp(g,color,x,y,z,rx=0,ry=0,rz=0){
    g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
    const a=g.attributes.position,c=new T.Color(color);
    for(let i=0;i<(g.index?.count??a.count);i++){
      const j=g.index?g.index.getX(i):i;
      xyz.push(a.getX(j),a.getY(j),a.getZ(j));rgb.push(c.r,c.g,c.b);
    }
    g.dispose();
  }
  const box=(c,w,h,d,...pose)=>stamp(new T.BoxGeometry(w,h,d),c,...pose);
  const disc=(c,r,d,...pose)=>stamp(new T.CylinderGeometry(r,r,d,24),c,...pose);
  const ring=(c,r,w,...pose)=>stamp(new T.RingGeometry(r-w,r,32),c,...pose);
  const half=Math.PI/2, has=t=>parts.some(q=>q.type===t);
  const sides=[-1,1];
  const body=parts.find(q=>q.type==='body');
  const count=t=>parts.filter(q=>q.type===t).length;
  const sign=Math.sign(p.x);
  // Mounting brackets are cosmetic and only used at the corresponding
  // mounting positions. A custom part never gains a hidden dependency.
  const standard=body&&body.x===0&&body.y===0&&body.z===0&&!p.rx&&!p.ry&&!p.rz;
  switch(p.type){
    case 'wheel':
      for(const s of sides){
        disc(steel,.302,.018,s*.13,0,0,0,0,half);
        ring(ice,.284,.017,s*.14,0,0,0,s*half);
        disc(ink,.182,.026,s*.146,0,0,0,0,half);
        disc(ice,.095,.032,s*.15,0,0,0,0,half);
      }
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8;
        box(ink,.26,.058,.024,0,.4*Math.sin(a),.4*Math.cos(a),-a);
      }
      break;
    case 'board':
      box(ink,.66,.46,.025,0,0,.044);
      box(steel,.27,.25,.04,0,0,.065);
      box(ice,.17,.027,.01,0,0,.09);
      for(const s of sides)for(let i=0;i<4;i++)box(i===3?amber:ice,.07,.026,.012,s*.23,.135-i*.09,.064);
      break;
    case 'battery':
      box(ink,.7,.33,.02,0,0,-.18);
      for(let i=0;i<4;i++)box(i===3?steel:ice,.105,.19,.02,i*.15-.225,0,-.2);
      break;
    case 'sensor':
      if(p.shape!=='box')break;
      if(standard&&p.y===1)box(steel,.16,.34,.16,0,-.26,0);
      box(ink,.58,.23,.035,0,0,.11);
      for(const s of sides){
        disc(steel,.106,.055,s*.15,0,.145,half);
        disc(ice,.08,.06,s*.15,0,.15,half);
        disc(0x139dda,.052,.02,s*.15,0,.178,half);
      }
      break;
    case 'eye':
      disc(ice,.082,.028,0,0,.114,half);
      disc(ink,.05,.016,0,0,.13,half);
      disc(white,.019,.01,-.018,.02,.14,half);
      break;
    case 'head':
      if(p.shape==='box'){
        if(count('leg')===4){
          for(const side of sides)stamp(new T.ConeGeometry(.17,.36,4),amber,side*.29,.52,0,0,0,-side*.23);
          box(white,.38,.2,.2,0,-.19,.4);
          box(ink,.14,.08,.05,0,-.13,.51);
        }
        box(ink,.77,.37,.065,0,.1,.33);
        box(steel,.26,.047,.026,0,-.21,.32);
      }
      break;
    case 'body':
      if(p.shape==='cylinder'){
        for(const s of sides)disc(s===1?steel:ink,.508,.064,0,s*.44,0);
        if(has('sensor')){
          box(ink,.84,.22,.21,0,-.44,.46);
          for(let i=-5;i<=5;i++)box(ice,.039,.31,.08,i*.071,-.67,.49);
        }
        ring(ice,.41,.018,0,.605,0,-half);
      }
      if(p.shape!=='box')break;
      if(has('propeller')&&!has('wheel')){
        if(count('propeller')===2){
          for(const side of sides)box(steel,1.0,.24,.26,side*.94,.87,0,0,0,side*.54);
        }else{
          // Flared bow and keel on the boat.
          box(ink,1.04,.3,.88,0,-.7,0);
          for(const side of sides)box(steel,.72,.46,.12,side*.28,-.24,.65,0,side*.51);
          box(ice,.76,.07,.07,0,-.55,.69);
        }
      }
      if(has('arm')&&has('wheel')&&!has('light')){
        if(has('sensor')){
          for(const side of sides)box(ink,.095,.2,.8,side*.51,.62,0);
          box(steel,1.15,.13,.15,0,.66,-.36);
        }else{
          box(steel,.86,.55,.62,0,.8,-.05);
          box(ink,1,.1,.74,0,1.09,-.05);
          for(let i=-1;i<=1;i++)disc(amber,.095,.12,i*.24,1.16,-.05);
        }
      }
      box(ink,1.23,.12,.99,0,-.43,0);
      box(steel,1.22,.052,.98,0,.49,0);
      for(const s of sides){
        for(let i=0;i<4;i++)box(ink,.025,.25,.052,s*.604,.07,.2-i*.13,-.25);
        box(ice,.15,.044,.045,s*.455,-.42,.503);
      }
      if(has('light')){
        box(white,.32,.09,.025,0,.34,.49);
        box(white,.09,.32,.025,0,.34,.49);
      }
      break;
    case 'arm':
      if(p.shape!=='box')break;
      if(standard&&Math.abs(p.x)===1)box(steel,.41,.18,.2,-sign*.25,.26,0);
      if(!has('wheel')&&!has('leg')&&p.x===0){
        box(steel,1.05,.12,.23,.51,.38,0);
        box(ink,.24,.22,.26,1,.32,0);
        for(const side of sides)box(amber,.08,.21,.14,1+side*.14,.19,0);
      }
      disc(steel,.17,.28,0,.38,0,0,0,half);
      disc(ice,.09,.286,0,.38,0,0,0,half);
      box(ink,.28,.13,.27,0,-.46,0);
      for(const s of sides)box(steel,.068,.15,.21,s*.105,-.59,0);
      break;
    case 'leg':
      box(ink,.37,.15,.48,0,-.39,.055);
      box(ice,.24,.032,.015,0,-.38,.3);
      break;
    case 'propeller':
      if(standard&&p.y===1)disc(steel,.054,.28,0,-.16,0);
      disc(ink,.125,.14,0,0,0);
      disc(ice,.08,.02,0,.073,0);
      for(const s of sides)box(amber,.09,.068,.185,s*.575,0,0);
      break;
    case 'wing':
      if(p.shape==='box')for(let i=-3;i<=3;i++)box(ice,.017,.085,.66,.21*i,0,0);
      break;
    case 'motor':
      if(standard&&p.y===.6&&!p.x)disc(steel,.086,.34,0,-.19,0);
      if(standard&&p.y===-.7)box(steel,.18,.44,.2,-sign*.13,.2,0);
      disc(ink,.185,.065,0,0,0,0,0,half);
      break;
    case 'light':
      disc(ink,.144,.055,0,-.106,0);
      break;
  }
  if(!xyz.length)return;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true})));
}
