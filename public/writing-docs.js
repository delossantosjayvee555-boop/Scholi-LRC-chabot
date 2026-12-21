'use strict';
/* Page shell for study-brain.js on the Writing & Academic Integrity side. */
const $=s=>document.querySelector(s),el=(t,x,c)=>{const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n};
const STOP=new Set('the and for that with this from are was were has have had not but they their its can will also which these those into than then such been being more most may about between our your other some each used using study ang mga ito para nang kung'.split(' '));
let docs=[],notes=[],sessionGeneration=0;
const say=t=>$('#status').textContent=t,mode=()=>'private',external=()=>{};
function card(title){const c=el('article',null,'card');c.append(el('h3',title));$('#chat .empty')?.remove();$('#chat').append(c);c.scrollIntoView({block:'nearest'});return c}
const button=(box,t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;box.append(b);return b};
$('#ask').onsubmit=e=>e.preventDefault();
async function readPDF(file){
 const root='/vendor/pdfjs/',pdfjs=await import(root+'pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs';
 const task=pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,cMapUrl:root+'cmaps/',cMapPacked:true,standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/'});
 try{
  const pdf=await task.promise,limit=Math.min(200,pdf.numPages),parts=[];
  for(let n=1;n<=limit;n+=6){
   say('Reading page '+n+' of '+limit+'…');
   parts.push(...await Promise.all(Array.from({length:Math.min(6,limit-n+1)},async(_,i)=>{const page=await pdf.getPage(n+i),c=await page.getTextContent();page.cleanup();return {at:'p. '+(n+i),text:c.items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join('').trim()}})));
  }
  return parts.filter(p=>p.text);
 }finally{await task.destroy()}
}
$('#file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 if(f.size>15e6){say('The file is larger than 15 MB.');return}
 const generation=++sessionGeneration;say('Reading '+f.name+'…');
 try{
  const parts=/\.pdf$/i.test(f.name)?await readPDF(f):(await f.text()).split(/\n+/).filter(t=>t.trim()).map((text,i)=>({at:'¶ '+(i+1),text}));
  if(generation!==sessionGeneration)return;
  if(!parts.length){say('No selectable text found. Scan it in Study Studio instead.');return}
  docs=[{name:f.name,parts}];$('#chat').textContent='';say(f.name+' is ready.');
 }catch{say('Could not open this file. Unlock it or try another copy.')}
};
$('#toDraft').onclick=()=>{
 if(!docs.length){say('Add a document first.');return}
 const text=docs[0].parts.map(p=>p.text).join('\n\n');
 if(text.length>60000&&!confirm('Only the first 60,000 characters fit in the writing tools. Continue?'))return;
 try{sessionStorage.setItem('scholi-draft',text.slice(0,60000));location.href='/writing.html'}catch{say('This browser blocked the transfer. Copy the text manually.')}
};
$('#wipe').onclick=()=>{sessionGeneration++;docs=[];notes=[];$('#chat').textContent='';$('#q').value='';say('Session deleted from this tab.')};
