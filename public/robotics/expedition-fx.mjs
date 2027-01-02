import {Reflector} from '/vendor/three/Reflector.js';
import {scatter} from './stage-fx.mjs';
import {postProcess} from './expedition-post.mjs';

import {weather} from './expedition.mjs';

function textures(T,rand){
  const n=128,fields=[0,1,2].map(()=>new Uint8Array(n*n*4));
  const heights=Float32Array.from({length:n*n},(_,i)=>rand()*.5+.25*Math.sin(i%n*.49)+.25*Math.cos(Math.floor(i/n)*.49));
  for(let i=0;i<n*n;i++){
    const h=heights[i],v=199+42*h;
    fields[0].set([v,v,v,255],4*i);
    fields[1].set([128+65*(h-heights[(i+1)%heights.length]),128+65*(h-heights[(i+n)%heights.length]),245,255],4*i);
    fields[2].set([191+58*h,183+68*h,0,255],4*i);
  }
  return fields.map(data=>{
    const map=new T.DataTexture(data,n,n);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
    map.generateMipmaps=true;map.repeat.set(33,45);map.needsUpdate=true;
    return map;
  });
}

// Linear, floating-point equirectangular radiance map including a bright solar disc.
function panorama(T){
  const pixels=new Float32Array(256*128*4);
  for(let y=0;y<128;y++)for(let x=0;x<256;x++){
    const glow=18*Math.exp(-((x-74)**2+(y-82)**2)/9),h=Math.abs(y-64)/64;
    pixels.set([.09+.68*(1-h)**4+glow,.32+.54*(1-h)**3+glow*.83,.87+glow*.55,1],(y*256+x)*4);
  }
  const tex=new T.DataTexture(pixels,256,128,T.RGBAFormat,T.FloatType);
  tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true;
  return tex;
}

export function expeditionFX(T,renderer,scene,cam,world,sun,rig,quality){
  const hdr=quality!=='low'&&renderer.extensions.has('EXT_color_buffer_float')&&renderer.extensions.has('OES_texture_float_linear');
  const high=hdr&&quality==='high', hemi=scene.children.find(m=>m.isHemisphereLight);
  const {root,terrain,water,hoops}=world;
  const saved=renderer.shadowMap.enabled;
  let seed=157;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const maps=textures(T,rand);
  terrain.material.dispose();
  terrain.material=new T.MeshStandardMaterial({vertexColors:true,map:maps[0],normalMap:maps[1],aoMap:maps[2],roughnessMap:maps[2],roughness:.96});
  water.material.normalMap=maps[1].clone();
  water.material.normalMap.repeat.set(9,12);
  water.material.normalScale.set(.34,.34);
  root.traverse(m=>{
    if(m.isInstancedMesh){m.castShadow=true;m.material.onBeforeCompile=scatter;}
    if(m.isMesh)m.receiveShadow=true;
  });
  rig.traverse(m=>{if(m.isMesh)m.castShadow=true;});
  renderer.shadowMap.enabled=sun.castShadow=!!hdr;
  sun.shadow.mapSize.setScalar(high?1024:512);
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.2,far:65});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.04;
  scene.add(sun.target);
  const env=hdr?panorama(T):null;
  scene.environment=env;
  let mirror;
  if(hdr||world.shared){
    mirror=new Reflector(water.geometry.clone(),{textureWidth:high?768:320,textureHeight:high?512:224,color:0x8ccedc,clipBias:.002});
    mirror.rotation.copy(water.rotation);mirror.position.copy(water.position);mirror.position.y-=.035;
    water.material.transparent=true;water.material.opacity=.56;
    const reflect=mirror.onBeforeRender;
    mirror.onBeforeRender=function(...args){
      water.visible=false;
      try{reflect.apply(this,args);}finally{water.visible=true;}
    };
    scene.add(mirror);
  }
  const sky=new T.Group();root.add(sky);
  // Display the same radiance panorama that illuminates reflective surfaces.
  const dome=env?new T.Mesh(new T.SphereGeometry(82,48,24),
    new T.MeshBasicMaterial({map:env,side:T.BackSide,fog:false,depthWrite:false})):null;
  if(dome){dome.renderOrder=-10;sky.add(dome);}
  const moon=new T.Mesh(new T.SphereGeometry(1.85,32,24),new T.MeshBasicMaterial({color:0xdaecff,map:maps[0].clone(),fog:false}));
  moon.material.map.repeat.set(1,1);moon.position.set(10,5,-49);sky.add(moon);
  function particles(count,lines){
    const pts=new Float32Array(count*(lines?6:3)),g=new T.BufferGeometry();
    for(let i=0;i<count;i++){
      const x=rand()-.5,y=rand(),z=rand()-.5;
      if(lines)pts.set([x*22,y*14,z*22,x*22+.045,y*14+.35,z*22],i*6);
      else pts.set([x*110,y*48,z*110],i*3);
    }
    g.setAttribute('position',new T.BufferAttribute(pts,3));
    const opts={transparent:true,depthWrite:false,fog:false};
    return lines?new T.LineSegments(g,new T.LineBasicMaterial({...opts,color:0xc4eafa})):
      new T.Points(g,new T.PointsMaterial({...opts,size:1.55,sizeAttenuation:false}));
  }
  const stars=particles(4200,false),drops=particles(high?1700:720,true);
  sky.add(stars,drops);
  const post=hdr?postProcess(T,renderer,high):null;
  const blue=new T.Color(0x78c6fa),dark=new T.Color(0x081333),gray=new T.Color(0x7894ac);
  return {render(time,preset,calm){
    const {day,rain}=weather(preset,time);
    sky.position.copy(cam.position);
    scene.background.copy(dark).lerp(blue,day).lerp(gray,rain*day*.67);
    scene.fog.color.copy(scene.background);
    if(dome)dome.material.color.setScalar(.014+day*(1.12-.54*rain));
    scene.fog.far=world.shared?102-48*rain:66-24*rain;
    stars.material.opacity=(1-day)*(1-rain*.65);
    moon.material.color.setScalar((1-day)*2.4+.15);
    moon.visible=day<.9;
    drops.visible=rain>.01;drops.material.opacity=.36*rain;
    if(drops.visible){
      const pos=drops.geometry.attributes.position;
      for(let i=0;i<pos.count;i+=2){
        const y=((i*7.37-time*12)%14+14)%14-7;
        pos.setY(i,y);pos.setY(i+1,y+.35);
      }
      pos.needsUpdate=true;
    }
    hemi.intensity=.47+day*.96;
    hemi.color.set(0x779bff).lerp(new T.Color(0xeafaff),day);
    sun.target.position.copy(rig.position);
    sun.position.copy(rig.position).add(new T.Vector3(9,17,-11));
    sun.intensity=.6+day*(1.77-rain);
    sun.color.set(0x8cbcff).lerp(new T.Color(0xffebbf),day);
    scene.environmentIntensity=.09+day*.48;
    terrain.material.roughness=.96-.51*rain;
    water.material.normalMap.offset.set(time*.024,time*.031);
    hoops.forEach(m=>m.material.color.multiplyScalar(hdr?3:1));
    if(post)post.render(scene,cam,time,day,rain,calm);
    else renderer.render(scene,cam);
  },dispose(){
    post?.dispose();mirror?.removeFromParent();mirror?.geometry.dispose();mirror?.dispose();
    scene.environment=null;env?.dispose();scene.environmentIntensity=1;
    maps.forEach(m=>m.dispose());water.material.normalMap.dispose();moon.material.map.dispose();
    sun.target.removeFromParent();sun.target.position.setScalar(0);sun.target.updateMatrixWorld();
    sun.position.set(4,7,5);sun.color.set(0xffffff);sun.intensity=2.3;
    hemi.intensity=1.7;hemi.color.set(0xeafaff);
    renderer.shadowMap.enabled=saved;sun.castShadow=false;
  }};
}
