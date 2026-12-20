// Illustrative classroom cycles, slowed down and independent of real transit time.
const wave=t=>(1-Math.cos(t*2*Math.PI))/2;
export const periods={breathing:5.2,circulation:2.8,digestion:14,urinary:8,skeleton:4.5};
export function cycle(system,id,t){
  const amount=wave(t),rise=t<.5;
  if(system==='breathing')return {breath:amount,label:rise?'Inhale · Air enters':'Exhale · Air leaves'};
  if(system==='circulation'){
    const beat=t<.4?wave(t/.4):0;
    return {beat,label:t<.4?'Contraction · Blood leaves':'Relaxation · Chambers refill'};
  }
  if(system==='digestion')return {mix:wave(t*4),swallow:t,label:t<.18?'Swallow · Muscle wave':t<.34?'Stomach · Mixing':t<.68?'Small intestine · Absorption':'Colon · Water recovery'};
  if(system==='urinary')return {fill:(1-Math.cos(Math.PI*Math.min(1,t/.8)))/2*(t>.8?1-wave((t-.8)*2.5):1),drain:t,label:t<.8?'Urine enters the bladder':'Bladder empties · Outlet omitted'};
  if(['skull','jaw','hyoid'].includes(id))return {jaw:amount,label:rise?'Jaw opens':'Jaw closes'};
  if(['ribs','sternum','cartilage','spine','discs'].includes(id))return {ribs:amount,label:rise?'Inhale · Ribs lift':'Exhale · Ribs settle'};
  if(['pelvis','femur','tibia','patella','fibula','foot','sacrum'].includes(id))return {knee:amount,label:rise?'Knee flexion':'Knee extension'};
  return {elbow:amount,label:rise?'Elbow flexion':'Elbow extension'};
}
// Rigid groups share a hinge. The signs reflect +Y superior, +Z anterior.
export function hinge(id,m){
  if(m.elbow&&['radius','ulna','hand'].includes(id))return [230,-32,-.86*m.elbow];
  if(m.knee&&['tibia','fibula','foot'].includes(id))return [-405,-42,.61*m.knee];
  if(m.jaw&&id==='jaw')return [690,-6,.27*m.jaw];
}
const sky='#70c9ff',red='#ff706a',mint='#64fbe7',gold='#ffd777';
const airway=[[0,598,-1],[0,550,-8],[0,490,-24]];
const veins=[[-10,146,13],[-10,211,18],[-16,300,3],[-16,410,7]];
const arch=[[38,355,19],[9,420,20],[7,478,9],[20,498,-22],[18,446,-47],[11,388,-39],[10,300,-9],[8,205,16],[7,120,12]];
const food=[[1,594,-12],[4,544,-21],[0,465,-42],[1,401,-29],[8,350,-7],[52,326,32],[67,287,60],[36,263,57],[2,264,26],[-33,235,7]];
const gut=[[-33,235,7],[25,208,26],[49,171,17],[-45,165,18],[-32,134,35],[44,122,30],[10,80,36],[-65,85,17]];
const colon=[[-65,85,17],[-83,135,8],[-75,237,14],[-43,225,57],[26,208,53],[81,242,13],[77,162,-16],[77,104,8],[41,65,1],[8,42,-20]];
export function paths(system,t){
  // Lines are projected with the same camera as the geometry. These are
  // simplified route diagrams, not traced vessel or bowel lumens.
  const lines=[];
  const line=(color,points,progress,count=1)=>lines.push({color,points,progress,count});
  if(system==='breathing'){
    const f=wave(t);
    line(mint,airway,f,3);
    for(const sign of [-1,1])
      line(mint,[[0,490,-24],[sign*35,461,-30],[sign*60,416,-25],[sign*85,356,-37]],f,3);
  }else if(system==='circulation'){
    const out=Math.min(t/.4,1),into=Math.max(0,(t-.4)/.6);
    line(sky,veins,t,4);line(sky,[[-15,501,6],[-15,420,9]],t,2);
    line(sky,[[-15,420,9],[-2,393,29],[9,363,35]],into);
    line(sky,[[9,363,35],[-4,431,43],[-45,460,22]],out);
    line(red,[[63,439,-24],[24,416,-7],[38,355,19]],into);
    line(red,arch,.72*out+.28*t,6);
  }else if(system==='digestion'){
    if(t<.34)line(gold,food,t/.34);
    else if(t<.68)line(gold,gut,(t-.34)/.34);
    else line(gold,colon,(t-.68)/.32);
    if(t>.25&&t<.55)line(mint,[[-49,310,45],[-20,280,12],[-27,237,8]],(t-.25)/.3,2);
  }else if(system==='urinary'&&t<.8){
    for(const s of [-1,1])line(gold,[[48*s,237,-32],[31*s,186,-9],[32*s,125,12],[30*s,89,11],[27*s,59,-10],[30*s,25,-50],[19*s,0,-51],[14*s,0,-29]],t/.4,2);
  }
  return lines;
}

export function trace(ctx,lines,project,ratio){
  if(!lines.length)return;
  ctx.save();ctx.lineJoin=ctx.lineCap='round';
  for(const {color,points,progress,count} of lines){
    const p=points.map(project);
    function sample(t){
      const u=Math.min(.999999,Math.max(0,t))*(p.length-1),j=Math.floor(u),v=u-j;
      return [0,1].map(k=>{
        const a=p[Math.max(0,j-1)][k],b=p[j][k],c=p[j+1][k],d=p[Math.min(j+2,p.length-1)][k];
        return b+.5*v*(c-a+v*(2*a-5*b+4*c-d+v*(3*(b-c)+d-a)));
      });
    }
    ctx.beginPath();ctx.moveTo(...p[0]);
    for(let j=1;j<=60;j++)ctx.lineTo(...sample(j/60));
    ctx.lineWidth=4*ratio;ctx.strokeStyle='#041a3680';ctx.stroke();
    ctx.lineWidth=1.7*ratio;ctx.strokeStyle=color+'d0';ctx.stroke();
    for(let j=0;j<count;j++){
      const t=count===1?progress:(progress+j/count)%1;
      const [x,y]=sample(t);
      ctx.shadowBlur=9*ratio;ctx.shadowColor=color;
      ctx.beginPath();ctx.arc(x,y,(count===1?5:3.6)*ratio,0,Math.PI*2);
      ctx.fillStyle=color;ctx.fill();ctx.shadowBlur=0;
      ctx.lineWidth=ratio*1.5;ctx.strokeStyle='white';ctx.stroke();
    }
  }
  ctx.restore();
}
