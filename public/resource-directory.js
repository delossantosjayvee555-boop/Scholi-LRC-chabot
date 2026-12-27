(()=>{
 const form=document.getElementById('resource-directory');
 const status=document.getElementById('resource-status');
 const list=document.getElementById('resource-list');
 let rows;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  list.replaceChildren();
  status.textContent='Loading the directory…';
  try{
   // Search locally so no learner search terms enter URL logs.
   if(!rows){
    const response=await fetch('/api/library/discover',{signal:AbortSignal.timeout(10000)});
    if(!response.ok){status.textContent=[401,403].includes(response.status)?'Sign in to access this directory.':'Directory unavailable. Please try again.';return}
    rows=(await response.json()).items;
   }
   const fold=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
   const words=fold(form.elements.query.value.trim()).split(/\s+/);
   const type=form.elements.collection.value;
   for(const row of rows){
    if(type!=='all'&&row.type!==type)continue;
    if(!words.every(word=>fold(row.title+' '+row.detail).includes(word)))continue;
    const item=document.createElement('li'),link=document.createElement('a');
    link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=row.title;
    item.append(link,' — '+row.detail);list.append(item);
   }
   const count=list.childElementCount;
   status.textContent=count?count+' matching link'+(count===1?'':'s')+'. Access varies by source.':'No matches. Try fewer words or another collection.';
  }catch{status.textContent='Directory unavailable. Please try again.'}
  finally{button.disabled=false}
 });
})();
