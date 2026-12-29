(()=>{
 const $=id=>document.getElementById(id);
 const lan=document.documentElement.hasAttribute('data-campus');
 const make=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 const lessons=window.SCHOLI_OFFLINE_LESSONS||[];
 function show(item){
  const out=$('lesson');
  out.replaceChildren(make('h3',item.title),make('p',item.text));
  const diagram=window.SCHOLI_OFFLINE_DIAGRAMS?.[item.id];
  if(diagram){
   const img=new Image();img.alt=diagram.alt;img.src='data:image/svg+xml;base64,'+diagram.image_data;out.append(img);
  }
  for(const ref of [item.source,item.secondary]){
   if(!ref?.reference||!ref.url?.startsWith('https://'))continue;
   const a=make('a',ref.reference);a.href=ref.url;a.rel='noopener noreferrer';a.target='_blank';out.append(a);
  }
 }
 function choices(items){
  $('choices').replaceChildren();
  for(const item of items){
   const b=make('button',item.title);b.onclick=()=>show(item);$('choices').append(b);
  }
 }
 choices(lessons);
 $('learn').onsubmit=e=>{
  e.preventDefault();const q=$('topic').value.trim().toLowerCase();
  const exact=window.ScholiOffline.answer(q).lessonId;
  const matches=lessons.filter(x=>x.id===exact||[x.title,...x.aliases].some(t=>t.toLowerCase().includes(q)));
  if(matches.length===1)show(matches[0]);
  else $('lesson').textContent=matches.length?'Choose a lesson above.':'No matching reviewed lesson. Browse all topics above.';
  choices(matches.length?matches:lessons);
 };
 $('topic').oninput=()=>{if(!$('topic').value)choices(lessons)};
 let books=[],version='';
 const fields=['title','author','subject','call_number','isbn'];
 function search(){
  const terms=$('terms').value.trim().toLowerCase().split(/\s+/);
  const out=$('results');out.replaceChildren();
  if(!terms[0])return;
  const hits=books.filter(b=>{const s=fields.map(k=>b[k]).join(' ').toLowerCase();return terms.every(t=>s.includes(t))});
  out.append(make('p',hits.length+' matches'+(hits.length>50?' · First 50 shown':'')));
  for(const b of hits.slice(0,50)){
   out.append(make('strong',b.title),make('p',fields.slice(1).map(k=>b[k]).filter(Boolean).join(' · ')));
  }
 }
 function clear(message){
  books=[];version='';$('results').replaceChildren();$('search').hidden=true;$('catalogStatus').textContent=message;
 }
 function open(data){
  if(data.format!=='scholi-public-v1'||!Array.isArray(data.books)||data.books.length>50000||
    !data.books.every(b=>b&&typeof b.title==='string'&&b.title&&fields.every(k=>typeof b[k]==='string'&&b[k].length<=500)))throw Error();
  books=data.books;
  $('catalogStatus').textContent=data.school+' · '+books.length+' titles · Snapshot '+data.date+'. Check availability with your librarian.';
  $('search').hidden=false;search();
 }
 $('search').onsubmit=e=>{e.preventDefault();search()};
 $('file').onchange=async()=>{
  clear('Reading snapshot…');
  try{const f=$('file').files[0];if(!f||f.size>16000000)throw Error();open(JSON.parse(await f.text()))}
  catch{clear('Choose a valid SCHOLI public catalog snapshot up to 16 MB.')}
 };
 if(lan){
  $('connection').textContent='SCHOOL NETWORK';
  $('return').hidden=$('offline-download').hidden=$('pick').hidden=true;
  $('policy').textContent='Updates from your school server while this page is open.';
  $('help').textContent='Questions go to the local school server. Leave out personal information and check answers against your lessons.';
  let busy=false;
  async function refresh(){
   if(busy||document.hidden)return;
   busy=true;
   try{
    const r=await fetch('/campus/catalog',{cache:'no-store',headers:version?{'If-None-Match':version}:{},signal:AbortSignal.timeout(12000)});
    if(r.status===304)return;
    if(!r.ok){clear('School catalog unavailable.');return}
    open(await r.json());version=r.headers.get('etag')||'';
   }catch{version='';$('catalogStatus').textContent=books.length?'Disconnected · Showing the last loaded catalog.':'Waiting for the school server.'}
   finally{busy=false}
  }
  refresh();addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);setInterval(refresh,60000);
 }else{
  addEventListener('online',()=>{$('connection').textContent='CONNECTION DETECTED · LOCAL MODE';navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{})});
 }
 $('ask').onsubmit=async e=>{
  e.preventDefault();const text=$('question').value.trim();if(!text)return;
  const out=$('answer'),button=$('ask').querySelector('button');button.disabled=true;
  out.textContent='Preparing a local answer…';let session;
  try{
   if(lan){
    const res=await fetch('/campus/tutor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),signal:AbortSignal.timeout(50000)});
    if(!res.ok)throw Error();out.textContent=(await res.json()).answer;
   }else{
    if(!window.LanguageModel||await LanguageModel.availability()!=='available')throw Error();
    session=await LanguageModel.create();
    out.textContent=await session.prompt('Answer as a school tutor in plain language. Say when uncertain. '+text,{signal:AbortSignal.timeout(45000)});
   }
  }catch{out.textContent=lan?'The school tutor is unavailable. Try a reviewed lesson.':'No ready on-device model. Use the guide or enable on-device AI in a compatible browser while online.'}
  finally{session?.destroy();button.disabled=false}
 };
})();
