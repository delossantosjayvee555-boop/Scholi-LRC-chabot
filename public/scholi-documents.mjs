import {createReader} from './study-reader.mjs';
import {MAX_BYTES,makeDocument,findPassages,overview,csvRows} from './scholi-document-core.mjs';
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
let reader,doc=null,notes=[],generation=0;
function status(t){$('doc-status').textContent=t;}
function setDoc(d,name,extra=''){
 doc={...d,name};notes=[];renderNotes();$('doc-result').replaceChildren();
 $('doc-search').disabled=$('doc-overview').disabled=!d.passages.length;
 status(d.passages.length?'Loaded '+name+' · '+d.passages.length+' text passages'+(d.truncated?' · limited to supported size':'')+'. '+extra:'No readable text was extracted. Try a text-based PDF or paste text instead.');
}
function clear(){reader?.close();generation++;doc=null;notes=[];$('doc-file').value='';$('doc-text').value='';$('doc-query').value='';$('doc-result').replaceChildren();$('doc-search').disabled=$('doc-overview').disabled=true;renderNotes();status('No document loaded.');}
$('clear-doc').onclick=clear;
$('load-text').onclick=()=>{const text=$('doc-text').value.trim();if(!text){status('Paste text first.');return;}reader?.close();generation++;$('doc-file').value='';setDoc(makeDocument([{text}]),'Pasted text');};
$('doc-file').onchange=async()=>{
 const file=$('doc-file').files[0];if(!file)return;
 clear();
 const token=generation;
 if(file.size>MAX_BYTES){status('The document exceeds 20 MB. Select a smaller file.');return;}
 const current=reader=createReader();
 status('Reading document locally…');
 try{
  const {parts,summary,truncated}=await current.read(file,$('doc-ocr').checked,t=>{if(token===generation)status(t)});
  if(token!==generation)return;
  const passages=parts.flatMap(p=>makeDocument([p]).passages.map(x=>({
   ...x,locator:(p.page?p.at.replace('p. ','Page '):p.at.replace('¶ ','Paragraph '))+
    (x.locator.includes(' · ')?' · '+x.locator.split(' · ')[1]:'')
  })));
  setDoc({passages,truncated},file.name,summary);
 }catch{if(token===generation)status('This file could not be read. Check the format, size and password protection.');}
 finally{current.close();if(reader===current)reader=null}
};
addEventListener('pagehide',clear);
let idle;
function restart(){clearTimeout(idle);idle=setTimeout(clear,1200000)}
for(const event of ['keydown','pointerdown'])addEventListener(event,restart);
restart();
function renderPassages(list,title){
 const box=$('doc-result');box.replaceChildren(el('h3',title));
 if(!list.length){box.append(el('p','No sufficiently matching passages. Try shorter or different keywords.'));return;}
 for(const p of list){const article=el('article','','book');article.append(el('h3',p.locator),el('blockquote',p.text));if(Number.isInteger(p.index)){
  const more=el('details');more.append(el('summary','Surrounding passages'));
  for(const i of [p.index-1,p.index+1]){
   const neighbor=doc.passages[i];
   if(neighbor)more.append(el('p',neighbor.locator+' · '+neighbor.text));
  }
  if(more.children.length>1)article.append(more);
 }
 const b=el('button','Save evidence note','go');b.type='button';b.onclick=()=>{if(notes.length>=40){status('Notes are limited to 40. Export or clear notes first.');return;}if(notes.some(n=>n.locator===p.locator&&n.text===p.text))return;notes.push({...p,note:''});renderNotes();b.disabled=true;b.textContent='Saved';};article.append(b);box.append(article);}
}
$('doc-form').onsubmit=e=>{e.preventDefault();if(doc)renderPassages(findPassages(doc,$('doc-query').value),'Matching excerpts');};
$('doc-overview').onclick=()=>{if(doc)renderPassages(overview(doc),'Opening excerpts (not a summary)');};
function renderNotes(){
 const box=$('doc-notes');box.replaceChildren();$('doc-export').disabled=!notes.length;
 if(!notes.length){box.append(el('p','No saved passages.'));return;}
 notes.forEach((n,i)=>{const a=el('article','','book');a.append(el('h3',n.locator),el('p',n.text));const label=el('label','Your analysis or question');const t=el('textarea');t.rows=2;t.maxLength=1500;t.value=n.note;t.setAttribute('aria-label','Note '+(i+1));t.oninput=()=>{n.note=t.value;};label.append(t);a.append(label);const b=el('button','Remove note','link');b.type='button';b.onclick=()=>{notes.splice(i,1);renderNotes();};a.append(b);box.append(a);});
}
$('doc-export').onclick=()=>{if(!doc||!notes.length)return;const text=csvRows([['Document','Location','Exact excerpt','Reader note'],...notes.map(n=>[doc.name,n.locator,n.text,n.note])]);const u=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=u;a.download='scholi-document-notes.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
