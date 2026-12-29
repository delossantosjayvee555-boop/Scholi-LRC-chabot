(()=>{
 const id=x=>document.getElementById(x);
 if(!id('log')||id('readingRail'))return;
 const rail=document.createElement('aside');
 rail.id='readingRail';
 rail.setAttribute('aria-label','Reading controls');
 rail.innerHTML='<button aria-label="Scroll up" title="Scroll up">↑</button><button aria-label="Move controls up or down" title="Drag vertically or use arrow keys">⠿</button><button aria-label="Scroll down" title="Scroll down">↓</button><button aria-label="More tools" aria-expanded="false" aria-controls="readingTools" title="More tools">•••</button>';
 const [up,grip,down,more]=rail.children;
 const tools=document.createElement('section');
 tools.id='readingTools';tools.hidden=true;
 tools.setAttribute('aria-label','More tools');
 tools.innerHTML='<strong>Learning tools</strong><a href="/offline.html">Offline library</a><button id="foldQuick">Show quick replies</button>';
 document.body.append(rail,tools);
 for(const key of ["patronLive","staffDesk"]){const original=id(key);if(!original)continue;const proxy=document.createElement("button");proxy.className="readingDesk";proxy.textContent=key==="staffDesk"?"Librarian dashboard":"Contact the librarian";proxy.onclick=()=>original.click();tools.append(proxy)}
 const fold=id('foldQuick');
 function quick(){
  fold.textContent=document.body.classList.contains('quickOpen')?'Hide quick replies':'Show quick replies';
 }
 fold.onclick=()=>{document.body.classList.toggle('quickOpen');quick();toggle(false)};
 function collect(){
  for(const n of document.querySelectorAll('body > .nx-dock,body > .sv-open,body > #scholi-read-launch'))tools.append(n);
 }
 collect();
 new MutationObserver(collect).observe(document.body,{childList:true});
 document.body.classList.add('readingReady');
 function toggle(open){
  tools.hidden=!open;more.setAttribute('aria-expanded',String(open));
  if(open){collect();tools.querySelector('a').focus()}
 }
 more.onclick=()=>toggle(tools.hidden);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!tools.hidden){toggle(false);more.focus()}});
 document.addEventListener('click',e=>{
  if(e.target!==more&&(!tools.contains(e.target)||e.target.closest('button,a')))toggle(false);
 });
 function scroll(direction){
  const log=id('log');
  const inner=document.body.classList.contains('chatting')&&log.scrollHeight>log.clientHeight+2;
  const target=inner?log:document.scrollingElement;
  target.scrollBy({top:direction*target.clientHeight*.78,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 up.onclick=()=>scroll(-1);down.onclick=()=>scroll(1);
 let offset=null;
 function move(y){
  const top=Math.max(6,Math.min(y,innerHeight-rail.offsetHeight-8));
  rail.style.top=top+'px';
 }
 grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);offset=e.clientY-rail.getBoundingClientRect().top};
 grip.onpointermove=e=>{if(offset!==null)move(e.clientY-offset)};
 grip.onlostpointercapture=()=>{offset=null};
 grip.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();move(rail.getBoundingClientRect().top+(e.key==='ArrowUp'?-32:32));
 };
 addEventListener('resize',()=>move(rail.getBoundingClientRect().top));
 const offline=document.createElement('a');offline.href='/offline.html';offline.textContent='Open offline library';
 id('offline-status')?.after(offline);
 const gate=id('chatLogin');
 if(gate){const link=offline.cloneNode(true);link.className='pill-btn';gate.append(link)}
})();
