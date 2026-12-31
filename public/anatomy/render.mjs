import {hinge,paths,trace} from './motion.mjs';
// Orthographic triangle renderer. Depth and selection share a buffer, including on
// school devices where hardware graphics acceleration is disabled.
const cache = new Map();
export async function model(system) {
  if (cache.has(system)) return cache.get(system);
  const response = await fetch(new URL('./'+system+'.bin',import.meta.url));
  if (!response.ok) throw Error('Model unavailable');
  const raw = await response.arrayBuffer();
  const size = new DataView(raw).getUint32(0,true);
  const entries = JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,size)));
  let offset = 4+size+size%2;
  const parts = entries.map(([id,count,triangles])=>{
    const points = Float32Array.from(new Int16Array(raw,offset,count*3),x=>x/32);
    offset+=count*6;
    const indices = new Uint16Array(raw,offset,triangles*3);
    offset+=triangles*6;
    const normals=new Float32Array(count*3);
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
      const u=points[c]-points[a],v=points[c+1]-points[a+1],w=points[c+2]-points[a+2];
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
      for(let k=i;k<i+3;k++){
        const j=indices[k]*3;
        normals[j]+=nx; normals[j+1]+=ny; normals[j+2]+=nz;
      }
    }
    for(let j=0;j<normals.length;j+=3){
      const len=Math.hypot(normals[j],normals[j+1],normals[j+2])||1;
      normals[j]/=len;normals[j+1]/=len;normals[j+2]/=len;
    }
    return {id,points,indices,normals,screen:new Float32Array(count*4)};
  });
  cache.set(system,parts);
  return parts;
}
export function bounds(parts){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(const {points} of parts)for(let k=0;k<points.length;k++){
    const i=k%3; lo[i]=Math.min(lo[i],points[k]);hi[i]=Math.max(hi[i],points[k]);
  }
  return {center:lo.map((x,i)=>(x+hi[i])/2),size:lo.map((x,i)=>hi[i]-x)};
}
export function renderer(canvas){
  const ctx=canvas.getContext('2d');
  let depth,ids,light,img,w,h,lastParts;
  function draw(parts,colors,view,fast){
    const {yaw,pitch,zoom,cx,cy,center,span,selected,breath}=view;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height||!parts.length)return;
    const low=view.detail==='low',high=view.detail==='high';
    const budget=low?260000:fast?460000:high?2300000:1550000;
    const ratio=Math.min(low?.9:fast?1.05:Math.max(high?2:1.4,window.devicePixelRatio),Math.sqrt(budget/(width*height)));
    const W=Math.round(width*ratio),H=Math.round(height*ratio);
    if(W!==w||H!==h||canvas.width!==W||canvas.height!==H){
      w=canvas.width=W;h=canvas.height=H;
      depth=new Float32Array(w*h);ids=new Uint8Array(w*h);light=new Float32Array(w*h);
      img=ctx.createImageData(w,h);
    }
    lastParts=parts; depth.fill(-1e8);ids.fill(0);
    const sy=Math.sin(yaw),cyaw=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const scale=Math.min(w/span[0],h/span[1])*.87*zoom;
    const ox=w*(.5+cx),oy=h*(.5+cy);
    const mtn=view.motion||{};
    const palette=[[0,0,0]];
    const tissue=view.system!=='skeleton'&&!low;
    for(let m=0;m<parts.length;m++){
      const {id,points:p,indices:t,normals:n,screen:s}=parts[m];
      const color=colors[id];
      palette.push(color.map(x=>selected===id?x*1.13:!selected?x:x*.61));
      const joint=hinge(id,mtn);
      const sin=joint?Math.sin(joint[2]):0,cos=joint?Math.cos(joint[2]):1;
      const cage=mtn.ribs&&['ribs','sternum','cartilage'].includes(id);
      const lung=id.endsWith('lung'),muscle=id==='diaphragm';
      for(let i=0,j=0;i<p.length;i+=3,j+=4){
        let x=p[i],y=p[i+1],z=p[i+2];
        if(breath){
          if(lung){x*=1+.033*breath;z*=1+.035*breath;y-=(556-y)*.054*breath}
          if(muscle)y-=Math.max(0,y-200)*.137*breath;
        }
        if(joint){
          const dy=y-joint[0],dz=z-joint[1];
          y=joint[0]+dy*cos-dz*sin;z=joint[1]+dz*cos+dy*sin;
        }
        if(cage){x*=1+.036*mtn.ribs;y+=(z+110)*.065*mtn.ribs;z+=(z+110)*.038*mtn.ribs}
        if(mtn.knee&&id==='patella'){y-=13*mtn.knee;z-=5*mtn.knee}
        if(mtn.beat&&id==='ventricles'){
          x+=(28-x)*.094*mtn.beat;y+=(419-y)*.089*mtn.beat;z+=(26-z)*.11*mtn.beat;
        }
        if(mtn.fill&&id==='bladder'){
          x*=1+.18*mtn.fill;y+=(y+26)*.55*mtn.fill;z+=(z+13)*.23*mtn.fill;
        }
        if(mtn.swallow<.18&&id==='esophagus'){
          const delta=(y-600+250*mtn.swallow/.18)/16;
          if(Math.abs(delta)<3)x*=1+.45*Math.exp(-delta*delta);
        }
        if(mtn.mix&&id==='stomach'){
          const k=mtn.mix*Math.sin((y-240)*.064-mtn.swallow*42);
          x+=(x-44)*.067*k;z+=(z-25)*.06*k;
        }
        x-=center[0];y-=center[1];z-=center[2];
        const front=z*cyaw-x*sy;
        s[j]=ox+(x*cyaw+z*sy)*scale;
        s[j+1]=oy-(y*cp-front*sp)*scale;
        // Cutaway emphasis also writes the ID buffer, keeping hidden parts selectable.
        s[j+2]=(front*cp+y*sp+(view.cutaway&&id===selected?2400:0))*scale;
        const nz0=n[i+2]*cos+n[i+1]*sin,ny0=n[i+1]*cos-n[i+2]*sin;
        const f=nz0*cyaw-n[i]*sy,nx=n[i]*cyaw+nz0*sy,ny=ny0*cp-f*sp,nz=f*cp+ny0*sp;
        const lit=(nz<0?-1:1)*(-nx*.42+ny*.59+nz*.68);
        // Wrapped diffuse lighting softens the transition into shadow on tissue.
        const rim=1-Math.min(1,Math.abs(nz));
        s[j+3]=.4+.65*Math.max(0,tissue?(lit+.22)/1.22:lit)+.16*rim+.14*Math.max(0,lit)**14;
      }
      for(let i=0;i<t.length;i+=3){
        const a=t[i]*4,b=t[i+1]*4,c=t[i+2]*4;
        const x=s[a],y=s[a+1],bx=s[b],by=s[b+1],dx=s[c],dy=s[c+1];
        const l=Math.max(0,Math.ceil(Math.min(x,bx,dx))),r=Math.min(w-1,Math.floor(Math.max(x,bx,dx)));
        const top=Math.max(0,Math.ceil(Math.min(y,by,dy))),bot=Math.min(h-1,Math.floor(Math.max(y,by,dy)));
        if(l>r||top>bot)continue;
        const det=(bx-x)*(dy-y)-(by-y)*(dx-x);
        if(!det)continue;
        const ux=(dy-y)/det,uy=(x-dx)/det,vx=(y-by)/det,vy=(bx-x)/det;
        for(let py=top;py<=bot;py++){
          let u=(l-x)*ux+(py-y)*uy,v=(l-x)*vx+(py-y)*vy;
          for(let px=l,j=py*w+l;px<=r;px++,j++,u+=ux,v+=vx){
            if(u<0||v<0||u+v>1)continue;
            const z=(1-u-v)*s[a+2]+u*s[b+2]+v*s[c+2];
            if(z>depth[j]){
              depth[j]=z;ids[j]=m+1;
              light[j]=(1-u-v)*s[a+3]+u*s[b+3]+v*s[c+3];
            }
          }
        }
      }
    }
    const rgba=img.data,active=parts.findIndex(p=>p.id===selected)+1;
    const offsets=[-3,3,-3*w,3*w,-7*w-7,7*w+7,-7*w+7,7*w-7,14,-14,14*w,-14*w];
    for(let i=0,k=0;i<ids.length;i++,k+=4){
      const id=ids[i];
      if(!id){rgba[k+3]=0;continue}
      if(view.outline!==false && active===id&&(ids[i-1]!==id||ids[i+1]!==id||ids[i+w]!==id||ids[i-w]!==id)){
        rgba[k]=97;rgba[k+1]=245;rgba[k+2]=228;rgba[k+3]=255;continue;
      }
      let ao=0;
      if(!fast&&!low)for(let j=0;j<offsets.length;j++){
        const delta=depth[i+offsets[j]]-depth[i];
        if(delta>(j<4?2:6)&&delta<95)ao+=.032;
      }
      // Use thin seams in overview mode without drawing over route markers.
      const edge=view.outline!==false&&!active&&(ids[i-1]!==id||ids[i-w]!==id);
      const value=light[i]*(1-ao)*(edge?.77:1),c=palette[id],gloss=Math.max(0,value-1)*115;
      // Shade only after depth testing. Keep selected structures and
      // circulation cues in their guide colors and leave the pick buffer intact.
      if(view.hologram && active!==id){
        const intensity=light[i]*(1-ao)*(active ? .74 : 1);
        const hue=view.system==='circulation' ? .82 : .18;
        const rim=edge?85:0;
        rgba[k]=(c[0]*hue+18)*intensity+rim;
        rgba[k+1]=(c[1]*hue+158*(1-hue))*intensity+rim;
        rgba[k+2]=(c[2]*hue+235*(1-hue))*intensity+rim;
        rgba[k+3]=205;
        continue;
      }
      rgba[k]=c[0]*value+gloss;rgba[k+1]=c[1]*value+gloss;rgba[k+2]=c[2]*value+gloss;rgba[k+3]=255;
    }
    // Surface samples follow the same projection, cutaways and deformations
    // as the triangles. Skip hidden vertices and bound work in low detail.
    if(view.hologram){
      const stride=4*Math.max(1,Math.ceil(parts.reduce((sum,p)=>sum+p.screen.length/4,0)/(low?7000:fast?17000:34000)));
      for(let m=0;m<parts.length;m++){
        if(active===m+1)continue;
        const s=parts[m].screen;
        for(let j=0;j<s.length;j+=stride){
          const x=Math.round(s[j]),y=Math.round(s[j+1]);
          if(x<0||y<0||x>=w||y>=h)continue;
          const i=y*w+x;
          if(ids[i]!==m+1||Math.abs(depth[i]-s[j+2])>4)continue;
          const k=i*4;
          rgba[k]+=65;rgba[k+1]+=95;rgba[k+2]+=110;rgba[k+3]=255;
        }
      }
    }
    ctx.putImageData(img,0,0);
    if(view.routes)trace(ctx,paths(view.system,view.phase),([x,y,z])=>{
      x-=center[0];y-=center[1];z-=center[2];
      return [ox+(x*cyaw+z*sy)*scale,oy-(y*cp-(z*cyaw-x*sy)*sp)*scale];
    },ratio);
  }
  function pick(x,y){
    if(!ids)return;
    const px=Math.floor(x*w/canvas.clientWidth),py=Math.floor(y*h/canvas.clientHeight);
    for(let radius=0;radius<=5;radius++)for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
      if(px+i<0||px+i>=w)continue;
      const part=lastParts[ids[(py+j)*w+px+i]-1];
      if(part)return part.id;
    }
  }
  return {draw,pick};
}
