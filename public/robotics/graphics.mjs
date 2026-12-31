export const ratio = () => Math.min(devicePixelRatio, {low:0.75,medium:1.25,high:2}[document.querySelector('#quality').value] ?? 1);

// One line draw call for the projector. Outside the robot's selection tree.
export function projectionDeck(T,y,radius){
  const vertices=[],colors=[];
  for(let ring=0;ring<5;ring++){
    const color=new T.Color([0x8168e9,0x574cae,0xbea7ff,0x52479c,0x8975f3][ring]);
    const r=radius*(.61+ring*.095);
    for(let i=0;i<128;i++){
      for(const j of [i,i+1]){
        const a=j*Math.PI/64;
        vertices.push(r*Math.sin(a),y,r*Math.cos(a));
        colors.push(color.r,color.g,color.b);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.72,depthWrite:false}));
}
