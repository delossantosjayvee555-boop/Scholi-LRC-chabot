// A single, non-interactive glass layer. No dashboard text or images are sampled.
const tau = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));

export function fracture(w, h, random = Math.random) {
  const cx = w / 2, cy = h / 2;
  const count = w < 600 ? 12 : 18;
  const angles = Array.from({length:count}, (_,i) => tau * (i + random() * .52) / count);
  const shards = [];
  function add(vertices, delay) {
    const x = vertices.reduce((s,v)=>s+v.x,0)/3;
    const y = vertices.reduce((s,v)=>s+v.y,0)/3;
    const angle = Math.atan2(y-cy,x-cx) + (random()-.5)*.45;
    const speed = Math.min(w,h)*(.42+random()*.75);
    shards.push({ x,y, points:vertices.map(v=>[v.x-x,v.y-y]), delay,
      dx:Math.cos(angle)*speed, dy:Math.sin(angle)*speed-h*.16,
      depth:random()*.73-.14, spin:(random()-.5)*7,
      pitch:(random()-.5)*8, roll:(random()-.5)*3, tint:random() });
  }
  let inner = angles.map(()=>({x:cx,y:cy}));
  // Shared vertices keep the fracture lines continuous until the pane separates.
  const rings=[.075,.22,.49,.78,1.55];
  rings.forEach((radius,k)=>{
    const outer=angles.map(a=>{
      const theta=a+(random()-.5)*.12;
      const r=radius*(k===rings.length-1?1:.8+.34*random());
      return {x:cx+cx*Math.cos(theta)*r,y:cy+cy*Math.sin(theta)*r};
    });
    for(let i=0;i<count;i++){
      const j=(i+1)%count, delay=k*29+random()*37;
      add([inner[i],outer[i],outer[j]],delay);
      if(k)add([inner[i],outer[j],inner[j]],delay);
    }
    inner=outer;
  });
  return shards;
}

function draw(ctx,shards,w,h,time){
  ctx.clearRect(0,0,w,h);
  for(const s of shards){
    const t=clamp((time-185-s.delay)/1040);
    const opacity=clamp((time-s.delay*.72)/75)*clamp((1-t)*3);
    if(!opacity)continue;
    const u=t*(1.7-.7*t);
    const ax=s.pitch*u, ay=s.spin*u, az=s.roll*u;
    const sx=Math.sin(ax),cx=Math.cos(ax),sy=Math.sin(ay),cy=Math.cos(ay);
    const sz=Math.sin(az),cz=Math.cos(az);
    const light=.5+.5*Math.sin(ax+ay*1.4+s.tint*6+time*.003);
    const points=s.points.map(([x,y])=>{
      // Rotate about the shard's own centroid, then project through the camera.
      const a=x*cy+y*sx*sy,b=y*cx;
      const z=(y*sx*cy-x*sy)/(Math.max(w,h)*1.6)+s.depth*u;
      const scale=1/Math.max(.32,1-z);
      return [w/2+(s.x-w/2+s.dx*u+a*cz-b*sz)*scale,
              h/2+(s.y-h/2+s.dy*u+h*.72*t*t+a*sz+b*cz)*scale];
    });
    const [[x,y],[x1,y1],[x2,y2]]=points;
    ctx.globalAlpha=opacity;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);ctx.lineTo(x2,y2);ctx.closePath();
    const paint=ctx.createLinearGradient(x,y,x2,y2);
    paint.addColorStop(0,'rgba(5,35,77,'+(.56+.22*light)+')');
    paint.addColorStop(.54,'rgba(19,113,166,'+(.27+.27*light)+')');
    paint.addColorStop(1,s.tint>.93?'#ffdb8cbd':'rgba(145,244,255,'+(.32+.48*light)+')');
    ctx.fillStyle=paint;ctx.fill();
    ctx.strokeStyle='rgba(218,253,255,'+(.22+light*.64)+')';
    ctx.lineWidth=.65+light;ctx.stroke();
    if(t>0){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);
      ctx.strokeStyle=light>.8?'#fffde2':'#67d6f2';
      ctx.lineWidth=.7+Math.abs(sx)*1.7;ctx.stroke();
    }
  }
  ctx.globalAlpha=1;
}

export function installGlass(panel,button){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,canvas;
  function stop(){
    cancelAnimationFrame(frame);
    canvas?.remove();
    canvas=null;
  }
  function play(){
    stop();
    if(reduced.matches||document.hidden)return;
    const w=panel.clientWidth,h=panel.clientHeight;
    if(!w||!h)return;
    canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    canvas.className='ranking-glass';
    canvas.setAttribute('aria-hidden','true');
    const scale=Math.min(devicePixelRatio||1,1.6,Math.sqrt(1800000/(w*h)));
    canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
    ctx.scale(scale,scale);
    const shards=fracture(w,h);
    panel.append(canvas);
    const start=performance.now();
    function tick(now){
      if(now-start>=1400||reduced.matches||!panel.isConnected)return stop();
      draw(ctx,shards,w,h,now-start);
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  button.hidden=reduced.matches;
  button.addEventListener('click',play);
  reduced.addEventListener('change',()=>{button.hidden=reduced.matches;stop();});
  document.addEventListener('visibilitychange',stop);
  window.addEventListener('pagehide',stop);
  play();
}
