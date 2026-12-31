// Depth-aware, single-pass expedition compositing. Reproject the scene for camera blur.
export function postProcess(T,renderer,high){
  const target=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(2,2)});
  const stage=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,2);
  const previous=new T.Matrix4(),vp=new T.Matrix4(),size=new T.Vector2();
  const uniforms={
    frame:{value:target.texture},depthMap:{value:target.depthTexture},px:{value:new T.Vector2()},
    inverseVP:{value:new T.Matrix4()},previous:{value:previous},eye:{value:new T.Vector3()},
    clock:{value:0},day:{value:1},rain:{value:0},blur:{value:0}
  };
  const mat=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D frame,depthMap;
    uniform mat4 inverseVP,previous;
    uniform vec2 px;
    uniform vec3 eye;
    uniform float clock,day,rain,blur;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      float z=texture2D(depthMap,v).r;
      vec4 w=inverseVP*vec4(v*2.-1.,z*2.-1.,1.);
      vec3 world=w.xyz/w.w;
      vec4 old=previous*vec4(world,1.);
      vec2 velocity=clamp(v-.5-.5*old.xy/max(old.w,.001),-.018,.018)*blur;
      vec3 c=texture2D(frame,v).rgb;
      if(length(velocity)>.0003){
        c=.55*c+.25*texture2D(frame,v-velocity*.4).rgb+.2*texture2D(frame,v-velocity).rgb;
      }
      vec3 glow=vec3(0.);
      float occ=0.;
      for(int i=0;i<12;i++){
        float f=float(i),a=f*2.4;
        vec2 off=vec2(cos(a),sin(a))*px*(1.5+f*.95);
        glow+=max(texture2D(frame,v+off).rgb-1.05,0.)/(1.+f*.22);
        float dz=z-texture2D(depthMap,v+off*.65).r;
        occ+=smoothstep(.0003,.002,dz)*(1.-smoothstep(.002,.009,dz));
      }
      c*=1.-occ*.042;
      c+=glow*.082;
      vec3 ray=normalize(world-eye);
      float dist=min(42.,length(world-eye)),mist=0.,shaft=0.;
      const int N=${high?10:5};
      for(int i=0;i<N;i++){
        vec3 p=eye+ray*(float(i)+.5)*dist/float(N);
        float n=noise(p.xz*.24+clock*.045);
        float density=exp(-max(0.,p.y)*.34)*(.3+n);
        mist+=density;
        shaft+=density*smoothstep(.56,.87,noise((p.xz-p.y*vec2(.53,-.65))*.36));
      }
      float fog=dist*(.008+rain*.013)/float(N);
      vec3 tint=mix(vec3(.034,.075,.16),vec3(.69,.83,.99),day);
      c=mix(c,tint,1.-exp(-mist*fog));
      c+=shaft*fog*mix(vec3(.1,.2,.45),vec3(1.,.86,.54),day)*(.3+max(0.,-ray.z));
      c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.09);
      c=max(vec3(0.),c*mix(vec3(.91,1.,1.12),vec3(1.06,1.,.97),day));
      c=c*(1.+c*.17)/(1.+c*.84);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);stage.add(quad);
  let first=true;
  return {render(scene,cam,time,day,rain,calm){
    renderer.getDrawingBufferSize(size);
    const scale=Math.min(1,(high?1800:1152)/Math.max(size.x,size.y));
    target.setSize(Math.max(1,Math.round(size.x*scale)),Math.max(1,Math.round(size.y*scale)));
    uniforms.px.value.set(1/target.width,1/target.height);
    renderer.setRenderTarget(target);
    try{renderer.render(scene,cam);}finally{renderer.setRenderTarget(null);}
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    uniforms.inverseVP.value.copy(vp).invert();uniforms.eye.value.copy(cam.position);
    uniforms.day.value=day;uniforms.rain.value=rain;uniforms.clock.value=time;
    uniforms.blur.value=first||calm?0:.46;
    renderer.render(stage,screen);previous.copy(vp);first=false;
  },dispose(){target.dispose();quad.geometry.dispose();mat.dispose();}};
}
