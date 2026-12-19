/* Reviewed lessons only; never caches conversations, institutional records or private documents. */
(function(){
  const norm=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[?!.,]+$/,'').replace(/\s+/g,' ').trim();
  let index;
  function answer(question,level){
    const raw=norm(question);
    const q=raw.replace(/^(?:what (?:is|are)|explain|describe|define|tell me about|ano ang|ano ang ibig sabihin ng)\s+/,'').replace(/^(?:the|a|an)\s+/,'').replace(/\s+(?:(?:and\s+)?(?:show me|give me|draw|make|include)|with)\s+(?:a\s+)?(?:labelled |labeled |summary )?(?:diagram|concept map|mind map|flowchart|table)(?:\s+and\s+(?:a\s+)?(?:summary )?(?:diagram|concept map|mind map|flowchart|table))*$/,'').replace(/\s+(?:in (?:simple|easy) (?:words|terms)|in detail|for grade [1-6])$/,'');
    const lessons=window.SCHOLI_OFFLINE_LESSONS||[];
    if(!index&&window.ScholiLocalKnowledge)index=window.ScholiLocalKnowledge.createIndex(lessons);
    const lesson=index?index.exact(q):lessons.find(l=>l.aliases.some(a=>norm(a)===q));
    if(!lesson)return {reply:'This question is not covered by the downloaded learning guide. Reconnect for live research, or use Study Studio with your own documents.',answerStatus:'Local learning guide · no matching reviewed lesson',local:true,references:[],chips:(index?.related(q)||[]).map(l=>({label:'Related lesson: '+l.title,q:l.title}))};
    const references=[lesson.source,lesson.secondary].filter(s=>s?.reference&&s.url).map(s=>({
      text:s.reference,url:s.url,kind:'educational',intext:s.author&&s.year?'('+s.author+', '+s.year+')':''
    }));
    const body=level==='primary'&&lesson.simple?lesson.simple:lesson.text;
    const marks=references.map(r=>r.intext).filter(Boolean).join(' ');
    return {lessonId:lesson.id,lessonTitle:lesson.title,reply:marks?body+' '+marks:body,answerStatus:'Local learning guide · reviewed teaching notes in English; sources not checked live',local:true,references};
  }
  window.ScholiOffline={answer};
  const button=document.getElementById('offline-download'),status=document.getElementById('offline-status');
  if(button&&status){
    if(!('serviceWorker' in navigator)){button.disabled=true;status.textContent='Offline downloads are not supported by this browser.';return;}
    button.addEventListener('click',async()=>{
      button.disabled=true;status.textContent='Preparing the local learning guide…';
      try{
        const reg=await navigator.serviceWorker.register('/scholi-offline-sw.js');
        const worker=reg.installing||reg.waiting||reg.active;
        if(worker?.state!=='activated')await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('timeout')),30000);worker.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(t);resolve()}else if(worker.state==='redundant'){clearTimeout(t);reject(Error('download'))}})});
        status.textContent='Offline homepage and indexed reviewed lessons are ready on this device.';
      }catch{status.textContent='Offline download could not finish. Try again while connected.'}
      finally{button.disabled=false;}
    });
  }
})();
