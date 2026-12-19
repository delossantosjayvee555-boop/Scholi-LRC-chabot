'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const modes={
  chat:['What would you like to learn?','Ask a question, work through an idea or practice a new skill.',['Explain photosynthesis','Help me plan a study schedule','Quiz me on fractions']],
  research:['Explore scholarly work','Search Crossref by topic. Review the linked publications before citing them.',['Reading literacy in the Philippines','AI in higher education']],
  teacher:['Teacher toolkit','Include grade, learning objective, time and learner needs. Check alignment against your official curriculum.',['Grade 5 • Water cycle • 40 minutes','Grade 8 • Evaluating online sources'],{lesson:'Lesson plan',worksheet:'Worksheet',activity:'Activity sheet',assessment:'Assessment & key',rubric:'Rubric',management:'Classroom strategies',differentiate:'Differentiate',slides:'Slide outline',map:'Curriculum map'}],
  librarian:['Librarian toolkit','Look up a public ISBN or work from bibliographic information you supply. Review drafts before import.',[],{book:'ISBN lookup & MARC 21',cataloging:'Original cataloging',ddc:'DDC guidance',abstract:'Abstract',index:'Indexing',collection:'Collection analysis'}],
  lens:['Scholi Lens','Use a clear photo. Scanning a barcode stays on your device. Other images go to the vision provider.',[],{explain:'Explain a visual',read:'Read text',book:'Identify a book',scan:'Scan ISBN barcode'}]
 };
 let mode='',history=[],image='',busy=false;
 function node(tag,value){const n=document.createElement(tag);n.textContent=value;return n}
 function button(text,click){const n=node('button',text);n.type='button';n.onclick=click;return n}
 function clearPhoto(){image='';$('photo').value='';$('preview').removeAttribute('src');$('preview').hidden=$('remove').hidden=true}
 function reset(){history=[];$('log').replaceChildren();$('intro').hidden=false;$('question').value='';$('state').textContent='';clearPhoto()}
 function settings(){
  const book=mode==='librarian'&&$('tool').value==='book';
  $('upload').hidden=mode!=='lens'&&!book;
  $('question').placeholder=book?'Enter an ISBN or photograph its barcode…':mode==='lens'?'Optional question about your photo…':mode==='research'?'Enter a research topic…':'Message SCHOLI…';
  $('send').textContent=book?'Look up →':mode==='research'?'Search →':'Send ↑';
  $('state').textContent='';clearPhoto();
 }
 function change(next){
  if(busy)return;
  mode=next;reset();
  const [title,subtitle,examples,tools]=modes[next];
  $('title').textContent=title;$('subtitle').textContent=subtitle;
  $('examples').replaceChildren(...examples.map(t=>button(t,()=>{$('question').value=t;$('question').focus()})));
  $('tool').hidden=!tools;$('tool').replaceChildren(...Object.entries(tools||{}).map(([value,label])=>new Option(label,value)));
  document.querySelectorAll('[data-mode]').forEach(n=>n.setAttribute('aria-pressed',n.dataset.mode===next));
  settings();
 }
 document.querySelectorAll('[data-mode]').forEach(n=>n.onclick=()=>change(n.dataset.mode));
 $('fresh').onclick=()=>change('chat');$('remove').onclick=clearPhoto;
 $('tool').onchange=()=>{reset();settings()};
 $('photo').onchange=async()=>{
  const file=$('photo').files[0];if(!file)return;
  const target=mode,tool=$('tool').value;
  clearPhoto();
  try{
   if(file.size>15000000)throw Error('Choose a photo under 15 MB.');
   const bitmap=await createImageBitmap(file);
   if(mode!==target||tool!==$('tool').value){bitmap.close();return}
   const c=document.createElement('canvas'),scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
   c.width=bitmap.width*scale;c.height=bitmap.height*scale;
   const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
   if(target==='librarian'||tool==='scan'){
    const isbn=decodeBook(ctx.getImageData(0,0,c.width,c.height));
    if(!isbn)throw Error('Barcode unclear. Center it in a well-lit photo or type the ISBN.');
    change('librarian');$('question').value=isbn;$('state').textContent='ISBN detected. Check it before lookup.';return;
   }
   image=c.toDataURL('image/jpeg',.8);
   $('preview').src=image;$('remove').hidden=$('preview').hidden=false;$('state').textContent='Photo ready';
  }catch(e){$('state').textContent=e.message}
 };
 function save(name,data){const a=node('a','');a.href=URL.createObjectURL(new Blob([data]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
 function render(q,data){
  $('intro').hidden=true;
  const user=node('article',q),answer=document.createElement('article');user.className='user';
  const r=data.record;
  const text=r?[r.title,r.author,r.metadata.publisher,r.metadata.date,'ISBN '+r.isbn,r.subject,'Open Library metadata · Review this draft before importing.'].filter(Boolean).join('\n'):data.reply;
  answer.append(node('strong','SCHOLI Nexus'),document.createTextNode(text||'No response.'));
  for(const [i,ref] of (data.sources||[]).entries()){
   const a=node('a','['+(i+1)+'] '+ref.title+' · '+[ref.author,ref.year].filter(Boolean).join(', '));a.href=ref.url;a.target='_blank';a.rel='noopener noreferrer';answer.append(a);
  }
  if(r){const a=node('a','View Open Library record ↗');a.href=r.metadata.url;a.target='_blank';a.rel='noopener noreferrer';answer.append(a,button('MARC 21 · UTF-8',()=>save(r.isbn+'.mrc',Uint8Array.from(atob(data.marc),ch=>ch.charCodeAt(0)))))}
  if(data.notice)answer.append(node('p',data.notice));
  if(data.book?.isbn)answer.append(button('Use ISBN',()=>{change('librarian');$('question').value=data.book.isbn}));
  answer.append(document.createElement('br'),button('Copy',async e=>{try{await navigator.clipboard.writeText(text);e.target.textContent='Copied'}catch{$('state').textContent='Select the text to copy.'}}),button('Save text',()=>save('scholi.txt',text+'\n'+(data.sources||[]).map(x=>x.title+' '+x.url).join('\n'))),button('Print',()=>window.print()));
  $('log').append(user,answer);history.push({role:'user',text:q},{role:'assistant',text});history=history.slice(-6);
  user.scrollIntoView({block:'start'});
 }
 $('question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('compose').requestSubmit()}};
 $('compose').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const tool=$('tool').value,q=$('question').value.trim();
  if(mode==='lens'&&!image){$('state').textContent='Add a photo first.';return}
  if(!q&&mode!=='lens'){$('question').focus();return}
  const route=mode==='lens'?'vision':mode==='research'?'deep-research':tool==='book'?'book':'ask';
  const data=mode==='lens'?{image,mode:tool,question:q}:{history,question:q,tool};
  busy=true;$('state').textContent='Working…';
  for(const n of $('compose').elements)n.disabled=true;
  try{
   const r=await fetch('/api/'+route,{method:'POST',headers:{'content-type':'application/json',...(window.scholiOwnerView?{'x-scholi-view':'owner'}:{})},body:JSON.stringify(data),signal:AbortSignal.timeout(58000)});
   const j=await r.json();
   if(r.status===401||j.signin){location.reload();return}
   if(!r.ok)throw Error(j.message||j.error||'Please retry.');
   render(q||$('tool').selectedOptions[0].text,j);clearPhoto();$('question').value='';$('state').textContent='';
  }catch(err){$('state').textContent=err.message}
  finally{busy=false;for(const n of $('compose').elements)n.disabled=false;window.dispatchEvent(new Event('chat-request'))}
 };
 change('chat');
})();
