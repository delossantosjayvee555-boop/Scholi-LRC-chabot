/* Export only the selected learning visual. Keep attribution attached outside chat. */
(function(root){
 'use strict';
 const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n};
 const styles=make('style','');
 styles.textContent=`
 .sv-tools{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:10px 0 4px;font:600 13px/1.35 system-ui,sans-serif}
 .sv-tools button,.sv-viewer .sv-close{color:#16405b;background:#f6fafc;border:1px solid #c2d5df;border-radius:9px;min-height:38px;padding:7px 11px;font:inherit;cursor:pointer;white-space:nowrap}
 .sv-tools button.sv-main{background:#075f69;color:white;border-color:#075f69}
 .sv-tools button:disabled{opacity:.5;cursor:default}
 .sv-tools button:enabled:hover,.sv-viewer .sv-close:hover{box-shadow:inset 0 0 0 2px #52afa9}
 .sv-tools button:focus-visible,.sv-viewer button:focus-visible{outline:3px solid #edac38;outline-offset:2px}
 .sv-tools [role=status]:not(:empty){flex-basis:100%;color:#31576a;font-weight:500}
 dialog.sv-viewer{box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:16px;width:min(1160px,96vw);height:92vh;height:92dvh;max-width:96vw;max-height:96dvh;border:0;border-radius:18px;background:white;color:#133750;box-shadow:0 20px 80px #0b23374f;font:600 15px/1.4 system-ui,sans-serif}
 .sv-viewer[open]{display:flex;flex-direction:column;gap:10px}
 .sv-viewer::backdrop{background:#061929cf}
 .sv-viewer .sv-top{display:flex;align-items:center;gap:12px;justify-content:space-between}
 .sv-viewer .sv-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px}
 .sv-viewer .sv-tools{margin:0}
 .sv-viewer .sv-stage{background:#e9f1f5;border-radius:12px;overflow:auto;overscroll-behavior:contain;min-height:90px;flex:1;display:grid;place-items:safe center}
 .sv-stage>img{display:block;max-width:none!important;max-height:none!important;height:auto!important;background:white;flex:none}
 .sv-viewer .sv-credit{font-size:13px;font-weight:400;max-height:15vh;overflow:auto;overflow-wrap:anywhere}
 .sv-viewer a,.sv-tools a{color:#075f69;text-decoration:underline}
 .scholi-visual>img{cursor:zoom-in}
 @media(max-width:540px){dialog.sv-viewer{padding:10px}.sv-tools button{padding:7px 9px;min-height:41px}}
 `;
 document.head.append(styles);
 function button(label,fn,primary=false){
  const b=make('button',primary?'sv-main':'',label);b.type='button';b.onclick=fn;return b;
 }
 function lines(ctx,text,width){
  const out=[];let line='';
  for(const word of String(text).split(/\s+/)){
   if(line&&ctx.measureText(line+' '+word).width>width){out.push(line);line=''}
   for(const c of (line?' ':'')+word){
    if(ctx.measureText(line+c).width>width){out.push(line);line=''}
    line+=c;
   }
  }
  if(line)out.push(line);return out;
 }
 function canvas(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);return [c,ctx];
 }
 function load(src,cors){
  const img=new Image();img.referrerPolicy='no-referrer';if(cors)img.crossOrigin='anonymous';
  return new Promise((ok,fail)=>{img.onload=()=>ok(img);img.onerror=fail;img.src=src});
 }
 async function raster(src,credit,type){
  const img=await load(src,/^https:/i.test(src));
  const w=img.naturalWidth,h=img.naturalHeight;
  if(!(w&&h))throw Error();
  const scale=Math.min(2400/w,3000/h,Math.sqrt(7500000/(w*h)));
  const width=Math.ceil(w*scale),height=Math.ceil(h*scale),total=Math.max(860,width);
  const font='22px system-ui, sans-serif',measure=canvas(1,1)[1];measure.font=font;
  const note=lines(measure,credit,total-64);
  const [c,ctx]=canvas(total,height+56+note.length*32);
  ctx.drawImage(img,(total-width)/2,0,width,height);
  ctx.fillStyle='#ecf5f6';ctx.fillRect(0,height,total,c.height-height);
  ctx.fillStyle='#173e51';ctx.font=font;
  note.forEach((line,i)=>ctx.fillText(line,32,height+42+i*32));
  return new Promise((ok,fail)=>c.toBlob(b=>b&&b.type===type?ok(b):fail(),type,.94));
 }
 function controls(info,open){
  const bar=make('div','sv-tools'),status=make('span','');
  status.setAttribute('role','status');
  if(open)bar.append(button('Expand',open,true));
  const report=t=>{status.textContent=t};
  function failed(){
   report('Export unavailable. Open the original image to save it.');
   if(info.src.startsWith('https:')){
    const a=make('a','','Open image');a.href=info.src;a.target='_blank';a.rel='noopener noreferrer';status.append(' ',a);
   }
  }
  for(const [label,type] of [['PNG','image/png'],['JPEG','image/jpeg']]){
   const b=button(label,async()=>{
    b.disabled=true;report('Preparing image…');
    try{
     const blob=await raster(info.src,info.credit,type),a=document.createElement('a');
     a.href=URL.createObjectURL(blob);a.download=info.name+'.'+label.toLowerCase();
     document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
     report(label+' download started.');
    }catch{failed()}finally{b.disabled=false}
   });
   b.title='Download '+label;bar.append(b);
  }
  bar.append(button('Copy image',async()=>{
   if(!navigator.clipboard?.write||!root.ClipboardItem)return report('Copy is unavailable here. Download PNG instead.');
   try{
    const png=raster(info.src,info.credit,'image/png');
    png.catch(()=>{});
    await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
    report('Image copied. Paste it into another app.');
   }catch{report('Could not copy. Allow clipboard access or download PNG.')}
  }),status);
  return bar;
 }
 function viewer(info){
  const dialog=make('dialog','sv-viewer'),head=make('div','sv-top'),stage=make('div','sv-stage');
  const title=make('strong','sv-title',info.title),img=make('img',''),pct=make('span','','100%');
  dialog.setAttribute('aria-label','Visual learning • '+info.title);
  const close=button('Close',()=>dialog.close());close.className='sv-close';head.append(title,close);
  img.alt=info.alt;img.referrerPolicy='no-referrer';stage.tabIndex=0;stage.append(img);
  let zoom=1;
  function resize(next=zoom){
   const x=(stage.scrollLeft+stage.clientWidth/2)/(stage.scrollWidth||1);
   const y=(stage.scrollTop+stage.clientHeight/2)/(stage.scrollHeight||1);
   zoom=Math.min(5,Math.max(1,next));pct.textContent=Math.round(zoom*100)+'%';
   minus.disabled=zoom<=1;plus.disabled=zoom>=5;
   if(!img.naturalWidth)return;
   img.style.width=Math.floor(zoom*Math.min(stage.clientWidth,stage.clientHeight*img.naturalWidth/img.naturalHeight))+'px';
   stage.scrollLeft=stage.scrollWidth*x-stage.clientWidth/2;
   stage.scrollTop=stage.scrollHeight*y-stage.clientHeight/2;
  }
  const minus=button('−',()=>resize(zoom-.5)),plus=button('+',()=>resize(zoom+.5),true);
  minus.setAttribute('aria-label','Zoom out');plus.setAttribute('aria-label','Zoom in');
  const actions=controls(info);actions.prepend(minus,pct,plus,button('Fit',()=>resize(1)));
  dialog.append(head,actions,stage,make('div','sv-credit',info.credit));
  dialog.onkeydown=e=>{if(['+','=','-','0'].includes(e.key)&&!e.ctrlKey&&!e.metaKey){e.preventDefault();resize(e.key==='0'?1:zoom+(e.key==='-'?-.5:.5))}};
  const observer=new ResizeObserver(()=>resize());
  dialog.onclose=()=>{observer.disconnect();dialog.remove()};
  document.body.append(dialog);dialog.showModal();observer.observe(stage);img.onload=()=>resize();img.src=info.src;
 }
 function install(container,img,title,credit){
  const info={src:img.src,alt:img.alt,title:title||'Learning visual',credit:'ScholiNexus · '+credit,
   name:'scholi-'+(title||'visual').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,54)};
  const open=()=>viewer(info);img.onclick=open;
  const bar=controls(info,open);
  if(img.parentNode===container)img.after(bar);else container.append(bar);
 }
 function figure(fig){
  const cap=fig.querySelector('figcaption'),img=fig.querySelector('img');
  const urls=[...cap.querySelectorAll('a')].map(a=>a.href);
  install(fig,img,cap.querySelector('strong')?.textContent.trim()||img.alt,[cap.textContent.trim(),...urls].join(' · '));
 }
 function presentation(section,v){
  const chart=v.kind==='chart',items=chart?v.rows:v.nodes.slice(0,6);
  if(!items?.length)return;
  const width=1320,measure=canvas(1,1)[1];measure.font='26px system-ui';
  const rows=items.map((item,i)=>({
   label:lines(measure,(i+1)+'. '+item.label,chart?450:1150),
   detail:lines(measure,chart?String(item.value)+' '+(v.unit||''):item.detail||'',chart?340:1150),
   value:item.value
  }));
  const title=lines(measure,v.title||v.topic||'Learning visual',980);
  const start=80+title.length*46;
  let height=start;
  for(const r of rows){
   r.top=height;
   r.height=chart?Math.max(r.label.length,r.detail.length,1)*36+42:(r.label.length+r.detail.length)*36+44;
   height+=r.height+12;
  }
  if(height>6000)return;
  const [c,ctx]=canvas(width,height+36);
  ctx.font='bold 32px system-ui';ctx.fillStyle='#123b52';
  title.forEach((line,i)=>ctx.fillText(line,48,61+i*46));
  const min=chart?Math.min(0,...rows.map(r=>r.value)):0;
  const max=chart?Math.max(0,...rows.map(r=>r.value)):1;
  const pos=n=>535+350*(n-min)/(max-min||1);
  rows.forEach((r,i)=>{
   ctx.fillStyle=i%2?'#f1f7fa':'#e6f4f1';ctx.fillRect(36,r.top,width-72,r.height);
   ctx.font='26px system-ui';ctx.fillStyle='#133750';
   r.label.forEach((line,j)=>ctx.fillText(line,60,r.top+40+j*36));
   if(chart&&v.chartType!=='line'){
    ctx.fillStyle='#a8bdc8';ctx.fillRect(pos(0),r.top,2,r.height);
    ctx.fillStyle='#047970';ctx.fillRect(pos(0),r.top+r.height/2-12,pos(r.value)-pos(0),24);
   }
   ctx.fillStyle='#234c61';
   r.detail.forEach((line,j)=>ctx.fillText(line,chart?915:60,r.top+40+(j+(chart?0:r.label.length))*36));
  });
  if(chart&&v.chartType==='line'){

   ctx.strokeStyle='#087869';ctx.lineWidth=5;ctx.beginPath();
   rows.forEach(r=>ctx.lineTo(pos(r.value),r.top+r.height/2));ctx.stroke();
   for(const r of rows){ctx.beginPath();ctx.arc(pos(r.value),r.top+r.height/2,8,0,Math.PI*2);ctx.fillStyle='#087869';ctx.fill()}
  }
  const img=new Image();img.src=c.toDataURL();img.alt=v.title;
  const notes=chart?[...new Set(items.map(r=>r.citation||'User supplied'))]:[v.topic];
  install(section,img,v.title,[v.title,...notes,v.notice].filter(Boolean).join(' · '));
 }
 root.ScholiVisualTools={figure,presentation};
})(window);
