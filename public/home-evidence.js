(()=>{
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(label,fn)=>{const b=el('button',label,'pill-btn');b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message)}finally{b.disabled=false}};return b};
 const can=feature=>window.scholiAccess?.can(feature)===true;
 const focus=document.getElementById('scholarFocus');
 function sync(){
  focus.disabled=!can('research_toolkit');
  if(focus.disabled)focus.checked=false;
  document.getElementById('scholarLabel').textContent=focus.disabled?'Scholarly sources only · Upgrade':'Scholarly sources only · Next question';
 }
 window.addEventListener('scholi-access',sync);sync();
 function attach(row,j,text){
  const box=row.querySelector('.bub');
  if(!box||j.book||j.books||j.guideId)return;
  if(j.passages?.length){
   const panel=el('details',null,'scholi-learning-card home-evidence');
   panel.open=!!j.scholar;
   panel.append(el('summary','Supporting excerpts · '+j.passages.length));
   for(const item of j.passages){
    const quote=el('blockquote',item.quote);
    let label=el('cite',item.label);
    try{
     const url=new URL(item.url);
     if(url.protocol==='https:'&&!url.username&&!url.password){
      label=el('a',item.label);label.href=url.href;label.target='_blank';label.rel='noopener noreferrer';
     }
    }catch{}
    quote.append(label);panel.append(quote);
   }
   box.append(panel);
  }
  if(j.scholar&&j.suggestions?.length){
   const list=el('div',null,'chips home-evidence');
   for(const q of j.suggestions)list.append(btn(q,()=>{
    if(!focus.disabled)focus.checked=true;
    const field=document.getElementById('q');field.value=q;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();
   }));
   box.append(list);
  }
  if(!can('visuals')||!j.reply||j.noanswer||j.scholar&&!j.passages?.length)return;
  const panel=el('details',null,'scholi-learning-card home-evidence');
  panel.append(el('summary','Create a visual · PNG, video or media project'));
  const title=el('input');title.value=text.slice(0,90);title.maxLength=100;title.setAttribute('aria-label','Visual title');
  const lines=el('textarea');lines.rows=5;lines.setAttribute('aria-label','Visual steps');
  const points=j.scholar?j.passages.map(p=>p.quote):j.reply.split(/\n+|(?<=[.!?])\s+/);
  if(j.scholar&&points.length===1)points.unshift(j.passages[0].label);
  lines.value=points.map(x=>x.trim()).filter(Boolean).slice(0,6).map(x=>x.slice(0,140)).join('\n');
  const output=el('div');
  panel.append(el('p','Review the title and 2–6 lines before export. Each line can contain up to 140 characters. Remove personal details.'),title,lines,btn('Prepare downloads',()=>{
   const steps=lines.value.split('\n').map(x=>x.trim()).filter(Boolean);
   if(!title.value.trim()||steps.length<2||steps.length>6||steps.some(x=>x.length>140))throw Error('Enter a title and 2–6 short lines.');
   output.replaceChildren();
   diagramDownloads(output,{title:title.value.trim(),steps,notice:'ScholiNexus · Study visual. Verify details against the original sources.'});
  }),output);
  panel.oninput=e=>{if(e.target===lines||e.target===title)output.replaceChildren()};
  box.append(panel);
 }
 // Enrich a completed answer without holding up the next turn or storing
 // search results in the model's conversation. Use the existing gated API.
 async function support(row,j,text){
  const box=row.querySelector('.bub');
  const privateText=/@|https?:|www\.|\d{5}|\b(?:i|my|our|your|you|we|student id|account|phone|address|password|email|borrower|private|login|personal|ako|aking|ko|namin)\b/i;
  if(!box||!can('citation_export')||privateText.test(text+' '+j.reply)||j.reply.length>5000)return;
  const statements=j.reply.replace(/^General knowledge:\s*/i,'').replace(/^#{1,4} .*$/gm,'')
   .split(/(?<=[.!?])\s+|\n+/).map(s=>s.replace(/[*_]/g,'').trim())
   .filter(s=>s.length>=32&&s.length<=380&&!s.endsWith('?')).slice(0,3);
  if(!statements.length)return;
  const panel=el('section',null,'scholi-learning-card home-evidence');
  panel.append(el('small','Checking for supporting literature…'));
  const anchor=box.querySelector('.scholi-response-actions,.scholi-next-questions');
  if(anchor)anchor.before(panel);else box.append(panel);
  const terms=s=>new Set(s.toLowerCase().match(/[\p{L}]{4,}/gu)?.filter(w=>!['that','this','these','which','were','with','from','have','some','also','about','their','they'].includes(w))||[]);
  try{
   const response=await fetch('/api/references',{method:'POST',headers:{'content-type':'application/json',...(window.scholiOwnerView?{'x-scholi-view':'owner'}:{})},
    body:JSON.stringify({question:text.slice(0,350),statements}),signal:AbortSignal.timeout(45000)});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(!panel.isConnected||!data.ok||!can('citation_export')){panel.remove();return;}
   const refs=new Map(),items=[];
   for(const [i,claim] of statements.entries()){
    for(const match of data.citations?.[i]||[]){
     const r=data.references?.find(x=>x.id===match.source);
     if(!r?.text||!match.quote||refs.has(r.url))continue;
     let url;try{url=new URL(r.url)}catch{continue}
     if(url.protocol!=='https:'||url.username||url.password)continue;
     const words=terms(claim),other=terms(match.quote);
     const neg=/\b(?:not|never|no|without|cannot|hindi|walang)\b/i;
     if(neg.test(claim)!==neg.test(match.quote)||[...words].filter(w=>other.has(w)).length<Math.max(2,words.size*.35))continue;
     const numbers=new Set(match.quote.match(/\d+(?:\.\d+)?/g)||[]);
     if((claim.match(/\d+(?:\.\d+)?/g)||[]).some(n=>!numbers.has(n)))continue;
     refs.set(r.url,r);
     const quote=el('blockquote','“'+match.quote+'”');
     quote.append(el('cite',r.intext||r.record?.title||'Source'));
     items.push(el('p',claim),quote);break;
    }
   }
   if(!refs.size){panel.replaceChildren(el('small','No matching supporting passage was verified.'));return;}
   panel.replaceChildren(el('h3',[...refs.values()].some(r=>r.kind==='scholarly')?'Supplementary literature':'Supporting sources'),...items,el('h3','References (APA 7)'));
   for(const r of refs.values()){
    const link=el('a','View source');link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';
    const p=el('p',r.text+' ');p.append(link);panel.append(p);
   }
  }catch{
   if(panel.isConnected)panel.replaceChildren(el('small','Source check unavailable. The answer above is unverified.'));
  }
 }
 window.ScholiHomeEvidence={attach,support};
function diagramDownloads(tile,diagram){
 const canvas=el('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return;
 canvas.width=1600;canvas.height=1200;
 function draw(active){
  ctx.fillStyle='#eef4fa';ctx.fillRect(0,0,1600,1200);
  ctx.fillStyle='#102b49';ctx.fillRect(0,0,1600,196);
  ctx.fillStyle='#7ee4d3';ctx.font='bold 26px sans-serif';ctx.fillText('SCHOLI   /   VISUAL LEARNING',76,64);
  ctx.fillStyle='white';ctx.font='bold 52px sans-serif';ctx.fillText(diagram.title,76,146,1440);
  const h=880/diagram.steps.length;
  diagram.steps.forEach((step,i)=>{
   const y=236+i*h;
   ctx.fillStyle=active===i?'#075e60':'white';ctx.fillRect(76,y,1448,h-14);
   ctx.fillStyle=active===i?'#a1f5dc':'#087570';ctx.font='bold 42px sans-serif';ctx.fillText(String(i+1).padStart(2,'0'),114,y+h/2+7);
   ctx.fillStyle=active===i?'white':'#102b49';ctx.font='34px sans-serif';
   const lines=[''];
   for(const word of step.split(/\s+/)){
    const line=(lines.at(-1)+' '+word).trim();
    if(ctx.measureText(line).width>1240&&lines.at(-1)&&lines.length<3)lines.push(word);
    else lines[lines.length-1]=line;
   }
   lines.forEach((line,j)=>ctx.fillText(line,218,y+h/2+4+(j-(lines.length-1)/2)*38,1240));
  });
  ctx.fillStyle='#425975';ctx.font='26px sans-serif';ctx.fillText(diagram.notice,76,1160,1440);
 }
 const save=(blob,ext)=>{
  if(!blob?.size)throw Error('Export unavailable. Try another browser.');
  const a=el('a');a.download='scholi-diagram.'+ext;a.href=URL.createObjectURL(blob);
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 const row=el('div',undefined,'actions');
 tile.append(row);
 const studio=el('details');
 studio.append(el('summary','OpenHiggsfield project export'),el('p','Review the prompt before sharing. This saves a local JSON file. Generating media separately requires a provider account and may cost credits.'));
 const prompt=el('textarea');
 prompt.setAttribute('aria-label','Classroom media prompt');
 prompt.rows=4;prompt.value='Educational visual of '+diagram.title+'. '+diagram.steps.join(' → ');
 const aspect=el('select');aspect.setAttribute('aria-label','Media aspect ratio');
 for(const value of ['16:9','1:1','9:16'])aspect.append(el('option',value));
 studio.append(prompt,aspect);
 for(const [label,model,path] of [['Image','soul-2','higgsfield-ai/soul/v2/standard'],['Video','wan-2.7','wan/v2.7/text-to-video']]){
  studio.append(btn('Export '+label+' JSON',()=>{
   const text=prompt.value.trim();
   if(!text||text.length>1800)throw Error('Use a prompt of 1 to 1800 characters.');
   const body={prompt:text,aspect_ratio:aspect.value,resolution:'720p',...(model==='soul-2'?{batch_size:1,enhance_prompt:false}:{duration:5})};
   save(new Blob([JSON.stringify({model,path,body},null,2)],{type:'application/json'}),model+'.json');
  },'ghost'));
 }
 tile.append(studio);
 const png=btn('Download PNG',async()=>{
  draw(-1);save(await new Promise(resolve=>canvas.toBlob(resolve)),'png');
 },'ghost');
 row.append(png);
 if(!canvas.captureStream||!window.MediaRecorder?.isTypeSupported?.('video/webm'))return;
 const video=btn('Download video (WebM)',async()=>{
  const stream=canvas.captureStream(10);
  png.disabled=true;
  try{
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[];
   recorder.ondataavailable=e=>chunks.push(e.data);
   await new Promise((resolve,reject)=>{
    let index=0,timer,pulse;
    recorder.onerror=()=>{clearInterval(pulse);clearTimeout(timer);reject(Error('Video export failed.'));};
    recorder.onstop=()=>{clearInterval(pulse);clearTimeout(timer);resolve();};
    function next(){
     if(!tile.isConnected||index===diagram.steps.length){recorder.stop();return;}
     video.textContent='Recording step '+(index+1)+' of '+diagram.steps.length;
     draw(index++);timer=setTimeout(next,3500);
    }
    recorder.start();next();
    let ticks=0;
    pulse=setInterval(()=>{
     ctx.fillStyle='#0e978c';
     ctx.fillRect(0,1190,1600*Math.min(1,++ticks/(14*diagram.steps.length)),10);
    },250);
   });
   if(tile.isConnected)save(new Blob(chunks,{type:'video/webm'}),'webm');
  }finally{
   stream.getTracks().forEach(track=>track.stop());png.disabled=false;video.textContent='Download video (WebM)';
  }
 },'ghost');
 row.append(video);
}
})();
