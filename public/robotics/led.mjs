// Attach light to the moving lamp, never to the camera or the saved design.
// Integrate a spherical fog density along the viewing ray for a soft halo.
export function powerLeds(T, model, parts) {
  const lamps = [];
  parts.forEach((part,i) => {
    if (part.type !== 'light') return;
    const mesh = model.children[i], color = new T.Color(part.color);
    const peak = Math.max(color.r,color.g,color.b);
    if (peak < .001) color.set(0xfff4ca);
    else color.multiplyScalar(1/peak);
    const original = mesh.material;
    mesh.material = original.clone();
    mesh.material.emissive.copy(color);
    mesh.material.emissiveIntensity = 3;
    // Limit dynamic lights on school tablets. Every bulb still emits a halo.
    const bulb = new T.Group();
    bulb.position.copy(mesh.position);
    if (lamps.length < 4) bulb.add(new T.PointLight(color,1.8,3.8,1.6));
    const haze = new T.Mesh(new T.PlaneGeometry(1.7,1.7),new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{tint:{value:color}},
      vertexShader:`varying vec2 coord;
        void main(){
          coord=uv*2.-1.;
          vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
          center.xy+=position.xy*length(modelViewMatrix[0].xyz);
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader:`uniform vec3 tint; varying vec2 coord;
        void main(){
          float rr=dot(coord,coord);
          float halfPath=sqrt(max(0.,1.-rr));
          float fog=2.*halfPath*exp(-5.*rr);
          gl_FragColor=vec4(tint,.42*fog);
        }`
    }));
    bulb.add(haze);
    model.add(bulb);
    lamps.push({mesh,original,bulb,haze});
  });
  return {
    boost(on) {
      for (const {bulb,mesh} of lamps) {
        mesh.material.emissiveIntensity = on ? 6 : 3;
        for (const light of bulb.children) if (light.isPointLight) light.intensity = on ? 4 : 1.8;
      }
    },
    dispose() {
      for (const {mesh,original,bulb,haze} of lamps) {
        model.remove(bulb);
        mesh.material.dispose();
        mesh.material = original;
        haze.geometry.dispose();
        haze.material.dispose();
      }
    }
  };
}
