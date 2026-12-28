import {Reflector} from '/vendor/three/Reflector.js';

// Generate a small floating-point HDR panorama of a studio with three softboxes.
function panorama(T) {
  const pixels = new Float32Array(128*64*4);
  for (let y=0;y<64;y++) for (let x=0;x<128;x++) {
    const panel = (cx,cy,w,h) => Math.exp(-(((x-cx)/w)**2+((y-cy)/h)**2));
    const key=panel(39,47,12,5)*7, rim=panel(94,38,5,12)*4;
    const sky=.1+y/110+panel(60,60,35,3)*2;
    pixels.set([sky+key,sky+key+.65*rim,sky+key+rim,1],4*(y*128+x));
  }
  const image = new T.DataTexture(pixels,128,64,T.RGBAFormat,T.FloatType);
  image.mapping=T.EquirectangularReflectionMapping;
  image.needsUpdate=true;
  return image;
}

// An inexpensive back-scattering approximation for translucent plastic.
export function scatter(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      vec3 through = normalize(directionalLights[0].direction + normal * .32);
      float transmission = pow(max(0.,dot(-through,geometryViewDir)),3.);
      float wrap = max(0.,.35-dot(normal,directionalLights[0].direction));
      reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * (.09*wrap+.24*transmission);
    #endif
  `);
}

export function stageEffects(T,renderer,scene,sun) {
  const quality = document.querySelector('#quality'), calm=document.querySelector('#calm');
  const hdr = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear');
  let mirror, environment, high, medium;
  sun.shadow.mapSize.set(512,512);
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:20});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.035;
  renderer.shadowMap.type=T.PCFSoftShadowMap;

  const grain = new Uint8Array(128*128*4);
  let seed=42;
  const noise=()=> (seed=seed*16807%2147483647)/2147483647;
  for (let i=0;i<grain.length;i+=4) {
    const n=185+noise()*70;
    grain.set([n,n,n,255],i);
  }
  const map = new T.DataTexture(grain,128,128);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(3,3);
  map.needsUpdate=true;
  const floor = new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshStandardMaterial({
    color:0x194676,map,transparent:true,opacity:.81,roughness:.68,depthWrite:false
  }));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-1.52;
  floor.receiveShadow=true;
  floor.renderOrder=-2;
  scene.add(floor);

  // Approximate ground ambient occlusion with the projected area of nearby parts.
  const contacts = Array.from({length:12},()=>new T.Vector4());
  floor.material.onBeforeCompile = shader => {
    shader.uniforms.contacts={value:contacts};
    shader.fragmentShader='uniform vec4 contacts[12];\n'+shader.fragmentShader.replace(
      '#include <aomap_fragment>',`#include <aomap_fragment>
      vec2 ground=(vMapUv/3.-.5)*vec2(8.,-8.);
      float visibility=1.;
      for(int i=0;i<12;i++){
        vec4 c=contacts[i];
        vec2 delta=ground-c.xy;
        visibility*=1.-c.w*exp(-dot(delta,delta)*c.z);
      }
      reflectedLight.indirectDiffuse*=visibility;
      reflectedLight.indirectSpecular*=visibility;`);
  };
  const dust = new T.BufferGeometry();
  const positions = new Float32Array(3*95);
  for(let i=0;i<positions.length;i+=3) positions.set([noise()*8-4,noise()*5-2,noise()*5-4],i);
  dust.setAttribute('position',new T.BufferAttribute(positions,3));
  const particles = new T.Points(dust,new T.PointsMaterial({size:.035,color:0x80eeff,transparent:true,opacity:.62,depthWrite:false}));
  scene.add(particles);

  // Blend two consecutive exposures in linear space. Drop history on pause,
  // editing, quality changes or resize to avoid a stale image.
  const frames=[0,1].map(()=>new T.WebGLRenderTarget(1,1));
  const screen=new T.Scene(), ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const mix = new T.ShaderMaterial({
    uniforms:{current:{value:null},previous:{value:null}},
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 v;uniform sampler2D current,previous;
      void main(){
        gl_FragColor=mix(texture2D(current,v),texture2D(previous,v),.18);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),mix));
  let last=0;
  function configure() {
    high=quality.value==='high';
    medium=quality.value!=='low';
    renderer.shadowMap.enabled=sun.castShadow=medium;
    renderer.toneMapping=medium?T.ACESFilmicToneMapping:T.NoToneMapping;
    renderer.toneMappingExposure=1.12;
    scene.environment=medium && hdr ? (environment ??= panorama(T)) : null;
    scene.environmentIntensity=.48;
    if(high && hdr && !mirror) {
      mirror=new Reflector(new T.PlaneGeometry(8,8),{textureWidth:384,textureHeight:384,multisample:0,color:0x758eb0,clipBias:.003});
      mirror.rotation.x=-Math.PI/2;
      mirror.position.y=-1.54;
      scene.add(mirror);
    }
    if(mirror) mirror.visible=high;
    floor.visible=particles.visible=medium;
    last=0;
  }
  quality.addEventListener('change',configure);
  configure();
  const at = new T.Vector3();
  return (camera,model,playing) => {
    if(medium) {
      model.updateWorldMatrix(true,true);
      contacts.forEach((c,i)=>{
        const m=model.children[i];
        if(!m?.isMesh) return c.set(0,0,0,0);
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        at.setFromMatrixPosition(m.matrixWorld);
        const r=Math.max(.2,m.geometry.boundingSphere.radius*m.scale.x*model.scale.x);
        c.set(at.x,at.z,1/(r*r),.8*Math.exp(-Math.max(0,at.y+1.5-r)*2));
      });
      if(playing && !calm.checked) particles.rotation.y=performance.now()*.00013;
    }
    if(!high || !playing || calm.checked) {
      last=0;
      renderer.render(scene,camera);
      return;
    }
    const now=performance.now(), [dest,prev]=frames;
    dest.setSize(renderer.domElement.width,renderer.domElement.height);
    renderer.setRenderTarget(dest);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    mix.uniforms.current.value=dest.texture;
    mix.uniforms.previous.value=last && now-last<140 && prev.width===dest.width && prev.height===dest.height ? prev.texture : dest.texture;
    renderer.render(screen,ortho);
    last=now;
    frames.reverse();
  };
}
