import {systems,guide} from './guide.mjs';
import {model,renderer,bounds} from './render.mjs';

const markup=`
<link rel="stylesheet" href="/anatomy/lab.css">
<dialog aria-labelledby="title">
  <header><div class="brand"><img src="/favicon.svg" width="36" height="36" alt=""><div><small>SCHOLI NEXUS</small><strong id="title">3D Anatomy Lab</strong></div></div>
    <nav aria-label="Body systems"></nav><button id="close" aria-label="Close anatomy lab" title="Back to chat">×</button>
  </header>
  <main>
    <section class="stage">
      <div class="hud"><span id="angle"></span><span id="percent"></span></div>
      <canvas tabindex="0" aria-label="3D model. Drag or use arrow keys to rotate. Pinch or use plus and minus to zoom. Shift and drag to pan. Choose parts from the list."></canvas>
      <div class="status" role="status"></div>
      <div class="toolbar">
        <button id="minus" aria-label="Zoom out" title="Zoom out">−</button>
        <button id="plus" aria-label="Zoom in" title="Zoom in">+</button>
        <i></i>
        <button id="pan" aria-pressed="false" title="Move the model">Pan</button>
        <button id="turn" title="Rotate by 90 degrees">Turn 90°</button>
        <button id="reset" title="Reset orientation and zoom">Reset</button>
      </div>
      <div id="hint">Drag to rotate · Scroll or pinch to zoom · Select a part</div>
    </section>
    <aside>
      <div id="info" aria-live="polite">
        <small id="category"></small>
        <h2></h2><p id="function"></p>
      </div>
      <div class="actions">
        <button id="focus">Zoom to part</button><button id="solo" aria-pressed="false">Isolate</button>
        <button id="play" aria-pressed="false">▶ &nbsp; Show breathing</button>
      </div>
      <div class="list"><div class="heading"><h3>Structures</h3><button id="all">Show all</button></div>
      <div id="parts"></div></div>
      <footer><a id="source" target="_blank" rel="noopener noreferrer"></a>
      <details><summary>Model credits and scope</summary>
      <p>Selected structures for classroom study. Surface detail is simplified. Color, emphasis and breathing motion are illustrative. This is not a clinical simulator.</p>
      <p>BodyParts3D, © The Database Center for Life Science licensed under <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" target="_blank" rel="noopener">CC Attribution-Share Alike 2.1 Japan</a>. Mesh adaptations are shared under the same license. <a href="/anatomy/credits.txt" target="_blank" rel="noopener">Sources and changes ↗</a></p>
      </details></footer>
    </aside>
  </main>
</dialog>`;

export function launch(initial='breathing',part=''){
  const host=document.createElement('div');
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=markup;
  const $=q=>root.querySelector(q);
  const dialog=$('dialog'),canvas=$('canvas'),stage=$('.stage'),status=$('.status');
  const scene=renderer(canvas);
  let system,parts=[],colors={},solo=false,playing=false,panning=false,version=0,frame,timer;
  const view={selected:'',breath:0};
  const pointers=new Map();
  let start,dragged,baseTime,prevTime=0;
  const visible=()=>solo?parts.filter(p=>p.id===view.selected):parts;
  function draw(fast=false){
    if(!dialog.open||!parts.length)return;
    scene.draw(visible(),colors,view,fast);
    $('#percent').textContent=Math.round(view.zoom*100)+'%';
    const a=(Math.round(view.yaw*180/Math.PI)%360+360)%360;
    $('#angle').textContent=(a===0?'Front':a===180?'Back':a===90||a===270?'Side':'Oblique')+' · '+a+'°';
  }
  function redraw(){
    if(playing)return;
    cancelAnimationFrame(frame);clearTimeout(timer);
    frame=requestAnimationFrame(()=>draw(true));
    timer=setTimeout(()=>draw(),130);
  }
  function fit(group=visible(),reset=true){
    if(!group.length)return;
    const {center,size}=bounds(group);
    const [x,y,z]=size;
    Object.assign(view,{center,span:[Math.max(x,z),Math.max(y,x*.45,z*.52)],zoom:1,cx:0,cy:0});
    if(reset){view.yaw=0;view.pitch=system==='breathing'?-.15:0}
    draw();
  }
  function stop(){
    playing=false;cancelAnimationFrame(frame);clearTimeout(timer);view.breath=0;
    $('#play').textContent='▶  Show breathing';$('#play').setAttribute('aria-pressed','false');
  }
  function update(){
    const id=view.selected,s=systems[system],g=guide[id];
    $('#category').textContent=g?s[1]:'Human anatomy';
    $('h2').textContent=g?g[0]:s[1];
    $('#function').textContent=g?g[1]:s[2];
    $('#source').textContent=s[3]+' ↗';$('#source').href=s[4];
    $('#focus').disabled=!id||solo;$('#solo').disabled=!id;
    $('#solo').textContent=solo?'Restore system':'Isolate';
    $('#solo').setAttribute('aria-pressed',String(solo));
    $('#play').hidden=system!=='breathing'||solo;
    for(const b of root.querySelectorAll('#parts button'))b.setAttribute('aria-pressed',String(b.dataset.id===id));
    for(const b of root.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.id===system));
  }
  function select(id,fromCanvas=false){
    if(!parts.length)return;
    if(!fromCanvas&&id){dialog.scrollTop=0;$('aside').scrollTop=0}
    const old=solo;
    if(!id)solo=false;
    if(playing&&id!=='diaphragm')stop();
    view.selected=id;
    if(!fromCanvas&&['bronchi','leftatrium','discs','sacrum','scapula'].includes(id))solo=true;
    else if(!fromCanvas)solo=false;
    if(old||solo||!fromCanvas)fit();
    update();draw();
    if(fromCanvas)$('aside').scrollTop=0;
  }
  async function change(name,id=''){
    const token=++version;stop();pointers.clear();system=name;parts=[];solo=false;view.selected='';
    canvas.width=1;status.textContent='Loading model…';$('#parts').replaceChildren();
    dialog.scrollTop=0;$('aside').scrollTop=0;update();$('#play').disabled=true;
    try{
      const result=await model(name);
      if(!dialog.open||token!==version)return;
      parts=result;
      colors={};
      for(const {id:key} of parts){
        const [label,,color='#f5e2c4']=guide[key];
        colors[key]=color.slice(1).match(/../g).map(h=>parseInt(h,16));
        const b=document.createElement('button');b.dataset.id=key;b.textContent=label;
        b.style.setProperty('--dot',color);b.onclick=()=>select(key);
        $('#parts').append(b);
      }
      status.textContent='';$('#play').disabled=false;
      select(parts.some(p=>p.id===id)?id:'');
    }catch(e){
      if(token!==version)return;
      status.textContent='Unable to load this model. ';
      const retry=document.createElement('button');retry.textContent='Try again';retry.onclick=()=>change(name,id);status.append(retry);
    }
  }
  for(const [id,[label]] of Object.entries(systems)){
    const b=document.createElement('button');b.textContent=label;b.dataset.id=id;
    b.onclick=()=>change(id,id==='breathing'?'diaphragm':'');$('nav').append(b);
  }
  $('#all').onclick=()=>{dialog.scrollTop=0;$('aside').scrollTop=0;stop();solo=false;view.selected='';update();fit()};
  $('#solo').onclick=()=>{stop();solo=!solo;fit();update()};
  $('#focus').onclick=()=>{
    fit(parts.filter(p=>p.id===view.selected));
    // Keep the entire system as the reference size for subsequent zooming.
    const selectedSpan=view.span,center=view.center;
    fit();view.center=center;
    const ratio=span=>Math.min(canvas.clientWidth/span[0],canvas.clientHeight/span[1]);
    view.zoom=Math.min(20,ratio(selectedSpan)/ratio(view.span)*.91);draw();
  };
  $('#play').onclick=()=>{
    if(playing){stop();draw();return}
    select('diaphragm');fit();playing=true;
    $('#play').setAttribute('aria-pressed','true');baseTime=performance.now();
    function breathe(now){
      if(!playing||!dialog.open)return;
      if(now-prevTime>=40){
        const phase=(now-baseTime)/5200*2*Math.PI;
        view.breath=(1-Math.cos(phase))*.5;
        $('#play').textContent='■  Stop  ·  '+(Math.sin(phase)>=0?'Breathing in':'Breathing out');
        draw(true);prevTime=now;
      }
      frame=requestAnimationFrame(breathe);
    }
    frame=requestAnimationFrame(breathe);
  };
  function panMode(on){
    panning=on;$('#pan').setAttribute('aria-pressed',String(on));canvas.style.cursor=on?'move':'grab';
  }
  function zoom(k,x=.5,y=.5){
    const factor=Math.min(20,Math.max(.45,view.zoom*k))/view.zoom;
    view.cx=(view.cx+.5-x)*factor+x-.5;view.cy=(view.cy+.5-y)*factor+y-.5;
    view.zoom*=factor;redraw();
  }
  $('#plus').onclick=()=>zoom(1.3);$('#minus').onclick=()=>zoom(1/1.3);
  $('#turn').onclick=()=>{view.yaw+=Math.PI/2;draw()};
  $('#reset').onclick=()=>{panMode(false);fit()};
  $('#pan').onclick=()=>panMode(!panning);
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-Math.sign(e.deltaY)*.13),e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight)};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='0')fit();
    else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.8:1.25);
    else{
      view.yaw+=(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*Math.PI/12;
      view.pitch+=(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*Math.PI/12;redraw();
    }
  };
  const distance=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  canvas.onpointerdown=e=>{
    if(!parts.length||pointers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
    start=e;dragged=pointers.size>1;
  };
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const before=[...pointers.values()],last=pointers.get(e.pointerId);
    pointers.set(e.pointerId,e);
    if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>4)dragged=true;
    if(!dragged)return;
    const dx=e.clientX-last.clientX,dy=e.clientY-last.clientY;
    if(pointers.size===2){
      const after=[...pointers.values()],box=canvas.getBoundingClientRect();
      zoom(distance(after)/Math.max(1,distance(before)),((before[0].clientX+before[1].clientX)/2-box.x)/box.width,((before[0].clientY+before[1].clientY)/2-box.y)/box.height);
      view.cx+=dx/(2*box.width);view.cy+=dy/(2*box.height);
    }else if(panning||e.shiftKey){view.cx+=dx/canvas.clientWidth;view.cy+=dy/canvas.clientHeight}
    else {view.yaw+=dx*.011;view.pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,view.pitch+dy*.011))}
    redraw();
  };
  canvas.onpointerup=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(!dragged){const id=scene.pick(e.offsetX,e.offsetY);if(id)select(id,true)}
    if(!pointers.size)draw();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);dragged=true};
  $('#close').onclick=()=>dialog.close();
  const observer=new ResizeObserver(()=>{if(parts.length)redraw()});
  return new Promise(resolve=>{
    dialog.onclose=()=>{version++;stop();observer.disconnect();host.remove();resolve()};
    document.body.append(host);dialog.showModal();observer.observe(stage);
    change(initial,part);
  });
}
