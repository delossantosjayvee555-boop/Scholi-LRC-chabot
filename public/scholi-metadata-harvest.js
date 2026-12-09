/* Explicit public-collection batches only. Checkpoints contain preset IDs, never user queries. */
(function(root){
 'use strict';
 const KEY='scholi.metadata.harvest.v1', MAX_PAGE=10, COOLDOWN=5000;
 const topics=['literacy','education','biodiversity','agriculture','history','climate'];
 function createHarvester({storage,library,fetchFn,clock=Date.now}){
  let busy=false,last=0,attempted=false;
  const read=()=>{try{return JSON.parse(storage.getItem(KEY)||'{}')||{};}catch{return {};}};
  function progress(topic,scope){const p=read()[scope+':'+topic];return Number.isInteger(p?.page)&&p.page>=1&&p.page<=MAX_PAGE?{page:p.page,done:p.done===true}:{page:1,done:false};}
  async function next(topic,scope){
   if(!topics.includes(topic)||!['ph','global'].includes(scope))throw Error('Invalid collection.');
   if(busy||attempted&&clock()-last<COOLDOWN)throw Error('Please wait five seconds between batches.');
   const p=progress(topic,scope);if(p.done)return {...p,count:library.read().length};
   busy=true;last=clock();attempted=true;
   try{
    const params=new URLSearchParams({harvest:'1',topic,scope,page:String(p.page)});
    const response=await fetchFn('/api/research/filipiniana?'+params,{signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Source unavailable; retry the same batch later.');
    const j=await response.json();
    if(j.ok!==true||j.topic!==topic||j.scope!==scope||j.page!==p.page||!Array.isArray(j.records)||j.records.length>15||typeof j.done!=='boolean')throw Error('Invalid batch; no progress saved.');
    const count=library.save(j.records);
    const state={page:Math.min(MAX_PAGE,p.page+1),done:j.done||p.page===MAX_PAGE};
    storage.setItem(KEY,JSON.stringify({...read(),[scope+':'+topic]:state}));
    return {...state,count,received:j.records.length};
   }finally{busy=false;}
  }
  return {next,progress,reset(){if(busy)throw Error('Wait for the current batch.');storage.removeItem(KEY);}};
 }
 root.ScholiMetadataHarvest={createHarvester};
 if(typeof document==='undefined')return;
 document.addEventListener('DOMContentLoaded',()=>{
  const panel=document.getElementById('metadata-harvest');if(!panel)return;
  const topic=panel.querySelector('[data-topic]'),scope=panel.querySelector('[data-scope]'),status=panel.querySelector('[data-harvest-status]'),button=panel.querySelector('[data-next]'),reset=panel.querySelector('[data-reset]');
  let h;try{h=createHarvester({storage:root.localStorage,library:root.ScholiMetadataLibrary.createStore(root.localStorage),fetchFn:root.fetch.bind(root)});}catch{status.textContent='Local storage unavailable.';button.disabled=true;return;}
  const clear=document.querySelector('#metadata-library [data-clear]');
  let running=false;
  function paint(){const p=h.progress(topic.value,scope.value);status.textContent=p.done?'Collection batch limit reached. Reset progress to refresh.':'Next batch: '+p.page+' of '+MAX_PAGE;button.disabled=running||p.done;}
  topic.onchange=scope.onchange=paint;
  button.onclick=async()=>{if(!root.confirm('Retrieve one public scholarly metadata batch and save it on this browser? No AI is used. Avoid persistent saving on shared computers.'))return;
   running=true;if(clear)clear.disabled=true;button.disabled=reset.disabled=topic.disabled=scope.disabled=true;status.textContent='Retrieving metadata…';
   try{const r=await h.next(topic.value,scope.value);root.dispatchEvent(new Event('scholi-metadata-change'));status.textContent=r.received+' eligible records retrieved; '+r.count+' total saved. '+(r.done?'Collection batch limit reached.':'Next batch: '+r.page+'.');}
   catch(e){status.textContent=e.message;}
   finally{running=false;if(clear)clear.disabled=false;reset.disabled=topic.disabled=scope.disabled=false;setTimeout(()=>{button.disabled=h.progress(topic.value,scope.value).done;},5000);}
  };
  reset.onclick=()=>{if(root.confirm('Reset all harvest checkpoints? Saved metadata remains until separately cleared.')){h.reset();paint();}};
  root.addEventListener('scholi-metadata-cleared',()=>{try{h.reset();paint();}catch{}});
  paint();
 });
})(typeof window==='undefined'?globalThis:window);
