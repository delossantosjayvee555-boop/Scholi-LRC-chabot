import {manualMarkup,bindManual} from './manual.mjs';
import {cycle,periods} from './motion.mjs';
import {chapters,lesson} from './lesson.mjs';
import {speaker} from './speech.mjs';
import {systems,guide} from './guide.mjs';
import {model,renderer,bounds} from './render.mjs';

const markup=`
<link rel="stylesheet" href="/anatomy/lab.css">
<dialog aria-labelledby="title">
  <header><div class="brand"><img src="/favicon.svg" width="36" height="36" alt=""><div><small>SCHOLI NEXUS</small><strong id="title">3D Anatomy Lab</strong></div></div>
    <nav aria-label="Body systems"></nav><button id="manualButton" aria-haspopup="dialog">Guide &amp; quiz</button><button id="close" aria-label="Close anatomy lab" title="Back to chat">×</button>
  </header>
  <main>
    <section class="stage holographic">
      <div class="hud"><span id="angle"></span><strong id="tag"></strong><span id="percent"></span>
        <button id="hologram" aria-pressed="true" title="Switch between holographic and original tissue colors">Hologram</button></div>
      <canvas tabindex="0" aria-label="3D model. Drag or use arrow keys to rotate. Pinch or use plus and minus to zoom. Shift with arrows or drag to pan. Press 0 to reset. Choose parts from the list."></canvas>
      <div class="status" role="status"></div>
      <div class="toolbar">
        <button id="minus" aria-label="Zoom out" title="Zoom out">−</button>
        <button id="plus" aria-label="Zoom in" title="Zoom in">+</button>
        <i></i>
        <button id="pan" aria-pressed="false" title="Move the model">Pan</button>
        <button id="orbit" aria-pressed="false" title="Rotate the model one full turn">360°</button>
        <button id="turn" title="Rotate by 90 degrees">Turn 90°</button>
        <button id="reset" title="Reset orientation and zoom">Reset</button>
      </div>
      <div class="transport">
        <button id="play" aria-pressed="false">▶ Animate</button>
        <div class="timeline"><label for="time" id="phase">Cycle</label>
        <input type="range" id="time" min="0" max="1000" value="0" aria-label="Scrub through the demonstration"></div>
        <button id="routes" aria-pressed="true">Paths</button>
      </div>
      <div id="hint"></div>
    </section>
    <aside>
      <div class="steps">
        <button id="prev" aria-label="Previous structure">‹</button>
        <span id="step"></span>
        <button id="next" aria-label="Next structure">›</button>
        <button id="tour" aria-pressed="false">▶ Present</button>
      </div>
      <div class="voicebar">
        <button id="listen" aria-pressed="false">Voice off</button>
        <select id="voice" aria-label="English narrator"><option>Automatic · English</option></select>
        <select id="rate" aria-label="Narration speed"><option value=".8">0.8×</option><option value="1" selected>1×</option><option value="1.2">1.2×</option></select>
      </div>
      <div id="notice" role="status"></div>
      <div id="info" aria-live="polite">
        <small id="category"></small>
        <h2></h2><p id="meaning"></p>
        <div id="action"><small>How it works</small><p id="function"></p></div>
        <div id="link"><small>Why it matters</small><p id="connection"></p></div>
      </div>
      <div class="actions">
        <button id="focus">Zoom to part</button><button id="solo" aria-pressed="false">Isolate</button>
        <button id="replay">Replay voice</button>
      </div>
      <div class="list"><div class="heading"><h3>Structures</h3><button id="all">Show all</button></div>
      <div id="parts"></div></div>
      <footer><a id="source" target="_blank" rel="noopener noreferrer"></a>
      <details><summary>Model credits and scope</summary>
      <p>Selected structures for classroom study. Surface detail is simplified. Highlighted structures can appear through overlying tissue. Colored paths, joint movements, organ deformation and timing are simplified illustrations. Drag to rotate, scroll or pinch to zoom. Narration uses the English voices available on this device. Some voices need an internet connection. This is not a clinical simulator.</p>
      <p>BodyParts3D, © The Database Center for Life Science licensed under <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" target="_blank" rel="noopener">CC Attribution-Share Alike 2.1 Japan</a>. Mesh adaptations are shared under the same license. <a href="/anatomy/credits.txt" target="_blank" rel="noopener">Sources and changes ↗</a></p>
      </details></footer>
    </aside>
  </main>
  ${manualMarkup}
</dialog>`;

export function launch(initial='breathing',part=''){
  const host=document.createElement('div');
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=markup;
  const $=q=>root.querySelector(q);
  const dialog=$('dialog'),canvas=$('canvas'),stage=$('.stage'),status=$('.status');
  const scene=renderer(canvas);
  let system,parts=[],colors={},solo=false,playing=false,panning=false,version=0,frame,timer;
  const view={hologram:true,detail:'auto',selected:'',breath:0,phase:0};
  const narration=speaker($);
  let reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let segment=0,tween,voice=true,touring=false,paused=false,reading=false,showPaths=true;
  const order=()=>chapters[system];
  const index=()=>order().indexOf(view.selected);
  const sync=(id,on)=>$('#'+id).setAttribute('aria-pressed',String(on));
  const labels={
    breathing:'Mint · Air through the windpipe and bronchi',
    circulation:'Blue · Oxygen-poor   /   Red · Oxygen-rich',
    digestion:'Gold · Food and residue   /   Mint · Bile',
    urinary:'Gold · Urine from kidneys to bladder',
    skeleton:'Drag to rotate · Pinch or scroll to zoom'
  };
  const pointers=new Map();
  let start,dragged,baseTime,prevTime=0;
  const visible=()=>solo?parts.filter(p=>p.id===view.selected):parts;
  function draw(fast=false){
    if(!dialog.open||!parts.length)return;
    view.routes=showPaths&&!solo&&system!=='skeleton'&&(playing||view.phase>0);
    view.cutaway=!!view.selected&&!solo;
    if(canvas.dataset && canvas.dataset.detail!==view.detail)canvas.dataset.detail=view.detail||'auto';
    scene.draw(visible(),colors,view,fast);
    $('#percent').textContent=Math.round(view.zoom*100)+'%';
    const a=(Math.round(view.yaw*180/Math.PI)%360+360)%360;
    $('#angle').textContent=(a===0?'Front':a===180?'Back':a===90||a===270?'Side':'Oblique')+' · '+a+'°';
  }
  // Camera transitions and demonstrations share one interruptible animation loop.
  function redraw(){
    clearTimeout(timer);
    if(!frame)frame=requestAnimationFrame(tick);
  }
  let orbit;
  function stopOrbit(){
    orbit=null;sync('orbit',false);
    $('#orbit').textContent=reduced?'45°':'360°';
    $('#orbit').title=reduced?'Turn by 45 degrees':'Rotate the model one full turn';
  }
  function freeze(){
    stopOrbit();
    playing=false;tween=null;cancelAnimationFrame(frame);frame=0;clearTimeout(timer);
    sync('play',false);$('#play').textContent='▶ Animate';
  }
  function phase(value){
    view.phase=value;
    view.motion=cycle(system,view.selected,value);
    view.breath=view.motion.breath||0;
    const slider=$('#time');
    slider.value=Math.round(value*1000);
    if($('#phase').textContent!==view.motion.label)$('#phase').textContent=view.motion.label;
    $('#time').setAttribute('aria-valuetext',view.motion.label+' · '+Math.round(value*100)+'%');
  }
  function tick(now){
    frame=0;
    if(!dialog.open||!parts.length)return;
    if(orbit){
      const progress=Math.min(1,Math.max(0,(now-orbit.time)/11000));
      view.yaw=orbit.start+progress*Math.PI*2;
      if(progress===1)stopOrbit();
    }
    if(tween){
      const {from,to,time}=tween;
      const t=Math.min(1,Math.max(0,(now-time)/720)),k=t*t*(3-2*t);
      for(const key of ['yaw','pitch','cx','cy','zoom'])view[key]=from[key]+(to[key]-from[key])*k;
      for(const key of ['center','span'])view[key]=from[key].map((v,i)=>v+(to[key][i]-v)*k);
      if(t>=1)tween=null;
    }
    if(playing){
      const dt=Math.max(0,Math.min(100,now-baseTime));baseTime=now;
      phase((view.phase+dt/(periods[system]*1000))%1);
    }
    if(!playing||tween||now-prevTime>=30){draw(true);prevTime=now}
    if(tween||playing||orbit)redraw();else timer=setTimeout(()=>draw(),120);
  }
  function target(id,detail=false){
    const region={
      hand:['hand','radius','ulna'],radius:['radius','ulna','hand'],ulna:['radius','ulna','hand'],
      humerus:['humerus','radius','ulna'],foot:['foot','tibia','fibula'],patella:['patella'],
      hyoid:['hyoid','jaw'],jaw:['jaw','skull'],scapula:['scapula','clavicle'],
      ventricles:['ventricles','leftatrium','rightatrium'],rightatrium:['rightatrium','ventricles'],
      leftatrium:['leftatrium','ventricles'],bladder:['bladder'],diaphragm:['diaphragm','rightlung','leftlung']
    };
    const wide=!detail&&!solo;
    const keys=(wide&&region[id])||[id];
    const group=id?parts.filter(p=>keys.includes(p.id)):parts;
    const {center,size:[x,y,z]}=bounds(group);
    let yaw=0,pitch=system==='breathing'?-.15:0;
    if(['leftatrium','scapula','sacrum'].includes(id))yaw=Math.PI;
    else if(['jaw','hyoid','skull','tibia','fibula','femur','patella','ulna','radius','humerus','hand','foot'].includes(id))yaw=-.62;
    else if(id==='diaphragm')pitch=-.29;
    else if(id==='aorta'||id==='ventricles')yaw=.33;
    const span=[Math.max(x,z),Math.max(y,x*.45,z*.52)];
    let zoom=!id||solo?1:detail?.92:system==='skeleton'?.69:.72;
    if(!solo&&id==='bladder'){center[1]+=12;zoom=detail?.82:.58}
    if(!solo&&['hand','ulna','radius'].includes(id)){center[2]+=118;center[1]+=42;zoom=detail?.8:.68}
    if(!solo&&['foot','fibula','tibia'].includes(id)){center[2]-=96;center[1]+=18}
    if(wide&&id==='diaphragm')zoom=.93;
    if(wide&&id==='patella')zoom=.57;
    if(wide&&id==='jaw')zoom=.88;
    if(!solo&&id==='jaw'&&detail)center[1]-=9;
    return {yaw,pitch,center,span,zoom,cx:0,cy:0};
  }
  function move(to,instant=false){
    if(!parts.length)return;
    if(reduced||instant||!view.center){
      tween=null;
      for(const key of ['center','span','yaw','pitch','cx','cy','zoom'])view[key]=to[key];
      draw();return;
    }
    const from={...view},delta=to.yaw-view.yaw;
    to.yaw=from.yaw+Math.atan2(Math.sin(delta),Math.cos(delta));
    tween={from,to,time:performance.now()};redraw();
  }
  function animate(){
    if(!parts.length||solo)return;
    playing=true;sync('play',true);$('#play').textContent='Ⅱ Pause';
    baseTime=performance.now();redraw();
  }
  const lines=['#meaning','#action','#link'];
  function highlight(n){
    lines.forEach((q,i)=>$(q).classList.toggle('speaking',n===i));
  }
  function endTour(){
    narration.stop();reading=touring=paused=false;highlight(-1);
    $('#notice').textContent='';sync('tour',false);$('#tour').textContent='▶ Present';
  }
  function pause(){
    narration.stop();reading=false;paused=true;freeze();
    $('#tour').textContent='▶ Resume';sync('tour',false);draw();
  }
  function narrate(startAt=0){
    reading=true;paused=false;
    if(touring){sync('tour',true);$('#tour').textContent='Ⅱ Pause'}
    const script=lesson(system,view.selected);
    narration.read(script.slice(startAt),voice,n=>{
      segment=n+startAt;
      highlight(view.selected?segment:segment===0?-1:0);
    },()=>{
      reading=false;highlight(-1);
      if(!touring)return;
      if(index()+1<order().length)select(order()[index()+1],false,true);
      else {endTour();freeze();draw();$('#notice').textContent='Presentation complete.'}
    });
  }
  function update(){
    const id=view.selected,s=systems[system],g=guide[id],script=lesson(system,id);
    $('#category').textContent=g?s[1]+(solo?' · Isolated':' · Cutaway'):'Human anatomy';
    $('h2').textContent=g?g[0]:s[1];
    $('#meaning').textContent=id?script[0].slice(g[0].length+2):s[2];
    $('#function').textContent=script[1];$('#connection').textContent=script[2]||'';
    $('#link').hidden=$('#action').hidden=!id;
    $('#source').textContent=s[3]+' ↗';$('#source').href=s[4];
    $('#focus').disabled=!id||solo;$('#solo').disabled=!id;
    $('#solo').textContent=solo?'Restore system':'Isolate';
    sync('solo',solo);sync('listen',voice);
    $('#listen').textContent=voice?'Voice on':'Voice off';
    $('#listen').title='Read selected structures aloud. Click to switch voice '+(voice?'off':'on');
    $('#step').textContent=id?(index()+1)+' / '+order().length:'Overview';
    $('#tag').textContent=g?g[0]:s[0];
    $('#angle').title=id&&!solo?'Cutaway · Highlight can appear through other structures':'';
    $('#hint').textContent=solo?'Isolated view · Restore the system for motion':showPaths&&system!=='skeleton'&&(playing||view.phase)?labels[system]:'Drag to rotate · Pinch or scroll to zoom';
    $('#routes').hidden=system==='skeleton';sync('routes',showPaths);
    for(const key of ['play','time','routes'])$('#'+key).disabled=!parts.length||solo;
    for(const key of ['orbit','tour','next','prev','all','replay','listen'])$('#'+key).disabled=!parts.length;
    for(const b of root.querySelectorAll('#parts button'))b.setAttribute('aria-pressed',String(b.dataset.id===id));
    for(const b of root.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.id===system));
  }
  function select(id,initial=false,continuing=false){
    if(!parts.length)return;
    if(!continuing)endTour();
    freeze();solo=false;dialog.scrollTop=0;$('aside').scrollTop=0;
    view.selected=id;phase(0);
    if(initial){
      const home=target('');
      if((!id||id==='diaphragm')&&view.hologram&&!reduced&&view.detail!=='low'){
        move({...home,yaw:home.yaw-.5},true);
        move(home);
      }else move(home,true);
    }
    if(!initial||(id&&id!=='diaphragm'))move(target(id));
    if(!initial&&!reduced)$('#info').animate?.([{opacity:.4,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:310,easing:'ease-out'});
    if(!initial&&id&&!reduced){
      // Start the digestive demonstration where the selected organ contributes.
      if(system==='digestion')phase(({stomach:.18,liver:.255,small:.34,colon:.68})[id]||0);
      animate();
    }
    update();
    if(!initial&&id&&(voice||touring))narrate();
    if(initial&&!reduced)canvas.animate?.([{opacity:.1},{opacity:1}],{duration:350,easing:'ease-out'});
  }
  async function change(name,id=''){
    const token=++version;
    endTour();freeze();panMode(false);pointers.clear();
    system=name;parts=[];solo=false;
    Object.assign(view,{system,phase:0,motion:null,breath:0,selected:''});
    canvas.width=1;status.textContent='Loading model…';$('#parts').replaceChildren();
    dialog.scrollTop=0;$('aside').scrollTop=0;update();$('#play').disabled=true;$('#phase').textContent='Loading…';
    try{
      const result=await model(name);
      if(!dialog.open||token!==version)return;
      parts=result;
      colors={};
      for(const key of order()){
        const [label,,color='#f5e2c4']=guide[key];
        colors[key]=color.slice(1).match(/../g).map(h=>parseInt(h,16));
        const b=document.createElement('button');b.dataset.id=key;b.textContent=label;
        b.style.setProperty('--dot',color);b.onclick=()=>select(key);
        $('#parts').append(b);
      }
      status.textContent='';$('#play').disabled=false;
      select(parts.some(p=>p.id===id)?id:'',true);
    }catch(e){
      if(token!==version)return;
      $('#phase').textContent='Unavailable';status.textContent='Unable to load this model. ';
      const retry=document.createElement('button');retry.textContent='Try again';retry.onclick=()=>change(name,id);status.append(retry);
    }
  }
  for(const [id,[label]] of Object.entries(systems)){
    const b=document.createElement('button');b.textContent=label;b.dataset.id=id;
    b.onclick=()=>change(id,id==='breathing'?'diaphragm':'');$('nav').append(b);
  }
  $('#all').onclick=()=>select('');
  $('#solo').onclick=()=>{
    endTour();freeze();solo=!solo;phase(0);update();
    move(target(solo?view.selected:''));draw();
  };
  $('#focus').onclick=()=>move(target(view.selected,true));
  $('#play').onclick=()=>{
    if(playing){
      if(touring)pause();else {freeze();draw()}
    }else if(paused&&touring){
      animate();narrate(segment);
    }else animate();
    update();
  };
  $('#time').oninput=()=>{
    if(touring&&!paused)pause();else freeze();
    phase(Number($('#time').value)/1000);update();redraw();
  };
  $('#routes').onclick=()=>{showPaths=!showPaths;update();draw()};
  function step(offset){
    const list=order();
    const i=index()===-1?(offset>0?0:list.length-1):(index()+offset+list.length)%list.length;
    select(list[i],false,touring&&!paused);
  }
  $('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
  $('#tour').onclick=()=>{
    if(paused){
      paused=false;
      if(!reduced)animate();
      narrate(segment);update();return;
    }
    if(touring){pause();return}
    endTour();touring=true;
    select(order()[0],false,true);
  };
  $('#listen').onclick=()=>{
    voice=!voice;update();
    if(paused)return;
    if(voice||touring)narrate(reading?segment:0);
    else endTour();
  };
  $('#replay').onclick=()=>{
    voice=true;
    if(paused&&!reduced)animate();
    update();narrate();
  };
  $('#voice').onchange=$('#rate').onchange=()=>{
    if(!parts.length)return;
    voice=true;update();if(!paused)narrate(reading?segment:0);
  };
  function panMode(on){
    panning=on;$('#pan').setAttribute('aria-pressed',String(on));canvas.style.cursor=on?'move':'grab';
  }
  function zoom(k,x=.5,y=.5){
    if(!parts.length)return;
    tween=null;const factor=Math.min(20,Math.max(.45,view.zoom*k))/view.zoom;
    view.cx=(view.cx+.5-x)*factor+x-.5;view.cy=(view.cy+.5-y)*factor+y-.5;
    view.zoom*=factor;redraw();
  }
  $('#plus').onclick=()=>zoom(1.3);$('#minus').onclick=()=>zoom(1/1.3);
  $('#hologram').onclick=()=>{
    view.hologram=!view.hologram;
    sync('hologram',view.hologram);
    stage.classList.toggle('holographic',view.hologram);
    draw();
  };
  stage.classList.toggle('still',!!reduced);
  $('#still').checked=!!reduced;
  stopOrbit();
  $('#orbit').onclick=()=>{
    if(!parts.length)return;
    if(orbit){stopOrbit();draw();return}
    if(reduced){move({...view,yaw:view.yaw+Math.PI/4},true);return}
    tween=null;
    orbit={start:view.yaw,time:performance.now()};
    sync('orbit',true);$('#orbit').textContent='Stop';redraw();
  };
  for(const event of ['pointerdown','keydown','wheel'])canvas.addEventListener(event,stopOrbit);
  for(const id of ['turn','reset','focus','minus','plus'])$('#'+id).addEventListener('click',stopOrbit);
  bindManual({$,system:()=>system,open:change,view,narration,
    pause:()=>{endTour();freeze();draw()},
    redraw:()=>draw(),
    motion:value=>{reduced=value;stage.classList.toggle('still',value);stopOrbit()}
  });
  $('#turn').onclick=()=>{if(parts.length)move({...view,yaw:view.yaw+Math.PI/2})};
  $('#reset').onclick=()=>{panMode(false);if(parts.length)move(target(solo?view.selected:''))};
  $('#pan').onclick=()=>panMode(!panning);
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-Math.sign(e.deltaY)*.13),e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight)};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(e.key))return;
    if(!parts.length||e.metaKey||e.ctrlKey||e.altKey)return;
    e.preventDefault();
    tween=null;if(e.key==='0')$('#reset').onclick();
    else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.8:1.25);
    else{
      const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
      const y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
      if(e.shiftKey||panning){view.cx+=x*.05;view.cy+=y*.05}
      else{
        view.yaw+=x*Math.PI/12;
        view.pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,view.pitch+y*Math.PI/12));
      }
      redraw();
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
    tween=null;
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
    if(!dragged){const id=scene.pick(e.offsetX,e.offsetY);if(id)select(id)}
    if(!pointers.size)draw();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);dragged=true};
  $('#close').onclick=()=>dialog.close();
  const observer=new ResizeObserver(()=>{if(parts.length)redraw()});
  return new Promise(resolve=>{
    const suspend=()=>{if(document.hidden){if(touring||reading)pause();else freeze()}};
    document.addEventListener('visibilitychange',suspend);
    dialog.onclose=()=>{version++;endTour();freeze();narration.dispose();observer.disconnect();document.removeEventListener('visibilitychange',suspend);host.remove();resolve()};
    document.body.append(host);dialog.showModal();observer.observe(stage);
    change(initial,part);
  });
}
