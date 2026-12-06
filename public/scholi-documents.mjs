import {MAX_BYTES,MAX_CHARS,MAX_PAGES,makeDocument,findPassages,overview,csvRows} from './scholi-document-core.mjs';
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
let doc=null,notes=[],generation=0;
function status(t){$('doc-status').textContent=t;}
function setDoc(d,name,extra=''){
 doc={...d,name};notes=[];renderNotes();$('doc-result').replaceChildren();
 $('doc-search').disabled=$('doc-overview').disabled=!d.passages.length;
 status(d.passages.length?'Loaded '+name+' · '+d.passages.length+' text passages'+(d.truncated?' · limited to supported size':'')+'. '+extra:'No readable text was extracted. Try a text-based PDF or paste text instead.');
}
function clear(){generation++;doc=null;notes=[];$('doc-file').value='';$('doc-text').value='';$('doc-query').value='';$('doc-result').replaceChildren();$('doc-search').disabled=$('doc-overview').disabled=true;renderNotes();status('No document loaded.');}
$('clear-doc').onclick=clear;
$('load-text').onclick=()=>{const text=$('doc-text').value.trim();if(!text){status('Paste text first.');return;}generation++;$('doc-file').value='';setDoc(makeDocument([{text}]),'Pasted text');};
$('doc-file').onchange=async()=>{
 const file=$('doc-file').files[0];if(!file)return;
 const token=++generation;doc=null;notes=[];renderNotes();$('doc-result').replaceChildren();$('doc-search').disabled=$('doc-overview').disabled=true;$('doc-text').value='';
 if(file.size>MAX_BYTES){status('The document exceeds 5 MB. Select a smaller file.');return;}
 status('Reading document locally…');
 let task;
 try{
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='pdf'){
   const pdfjs=await import('/vendor/pdfjs/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.mjs';
   task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,enableXfa:false,cMapUrl:'/vendor/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/vendor/pdfjs/standard_fonts/',wasmUrl:'/vendor/pdfjs/wasm/'});
   const pdf=await task.promise,pages=[];let total=0;
   for(let i=1;i<=Math.min(pdf.numPages,MAX_PAGES)&&total<MAX_CHARS;i++){
    if(token!==generation)return;const page=await pdf.getPage(i),content=await page.getTextContent();
    const text=content.items.map(x=>x.str===undefined?'':x.str+(x.hasEOL?'\n':' ')).join('');
    pages.push({page:i,text});total+=text.length;page.cleanup();
   }
   if(token===generation){const d=makeDocument(pages);d.truncated||=pdf.numPages>pages.length;setDoc(d,file.name,'PDF text only; original layout and images are not interpreted.');}
  }else if(['txt','md'].includes(ext)){const text=await file.text();if(token===generation)setDoc(makeDocument([{text}]),file.name);}
  else if(token===generation)status('Use a PDF, TXT or Markdown file.');
 }catch{if(token===generation)status('This document could not be read. It may be encrypted, corrupted or unsupported. Try pasting accessible text.');}
 finally{if(task)try{await task.destroy();}catch{}}
};
function renderPassages(list,title){
 const box=$('doc-result');box.replaceChildren(el('h3',title));
 if(!list.length){box.append(el('p','No sufficiently matching passages. Try shorter or different keywords.'));return;}
 for(const p of list){const article=el('article','','book');article.append(el('h3',p.locator),el('blockquote',p.text));const b=el('button','Save evidence note','go');b.type='button';b.onclick=()=>{if(notes.length>=40){status('Notes are limited to 40. Export or clear notes first.');return;}if(notes.some(n=>n.locator===p.locator&&n.text===p.text))return;notes.push({...p,note:''});renderNotes();b.disabled=true;b.textContent='Saved';};article.append(b);box.append(article);}
}
$('doc-form').onsubmit=e=>{e.preventDefault();if(doc)renderPassages(findPassages(doc,$('doc-query').value),'Matching excerpts');};
$('doc-overview').onclick=()=>{if(doc)renderPassages(overview(doc),'Opening excerpts (not a summary)');};
function renderNotes(){
 const box=$('doc-notes');box.replaceChildren();$('doc-export').disabled=!notes.length;
 if(!notes.length){box.append(el('p','No saved passages.'));return;}
 notes.forEach((n,i)=>{const a=el('article','','book');a.append(el('h3',n.locator),el('p',n.text));const label=el('label','Your analysis or question');const t=el('textarea');t.rows=2;t.maxLength=1500;t.value=n.note;t.setAttribute('aria-label','Note '+(i+1));t.oninput=()=>{n.note=t.value;};label.append(t);a.append(label);const b=el('button','Remove note','link');b.type='button';b.onclick=()=>{notes.splice(i,1);renderNotes();};a.append(b);box.append(a);});
}
$('doc-export').onclick=()=>{if(!doc||!notes.length)return;const text=csvRows([['Document','Location','Exact excerpt','Reader note'],...notes.map(n=>[doc.name,n.locator,n.text,n.note])]);const u=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=u;a.download='scholi-document-notes.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
