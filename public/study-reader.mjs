import {MAX_BYTES,MAX_PAGES,MAX_CHARS} from './scholi-document-core.mjs';

// Only inflate document XML. Never render Office HTML, links, media or macros.
async function office(file,slides){
 const {Unzip,UnzipInflate}=await import('./vendor/fflate/reader.mjs');
 const parts=[],bytes=new Uint8Array(await file.arrayBuffer());
 let expanded=0,entries=0;
 const zip=new Unzip(entry=>{
  if(++entries>10000)throw Error('Too many archive entries');
  const slide=entry.name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
  if(slides?!slide:entry.name!=='word/document.xml')return;
  if(slides&&Number(slide[1])>MAX_PAGES)return;
  const decoder=new TextDecoder();
  let xml='';
  entry.ondata=(error,chunk,final)=>{
   if(error)throw error;
   expanded+=chunk.length;
   if(expanded>24*1024*1024)throw Error('Office XML too large');
   xml+=decoder.decode(chunk,{stream:!final});
   if(!final)return;
   if(/<!DOCTYPE/i.test(xml))throw Error('Unsupported XML');
   const dom=new DOMParser().parseFromString(xml,'application/xml');
   if(dom.querySelector('parsererror'))throw Error('Invalid XML');
   const paragraphs=[...dom.getElementsByTagNameNS('*','p')].map(p=>
    [...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).filter(t=>t.trim());
   if(slides)parts.push({at:'slide '+slide[1],text:paragraphs.join('. ')});
   else paragraphs.forEach((text,i)=>parts.push({at:'¶ '+(i+1),text}));
  };
  entry.start();
 });
 zip.register(UnzipInflate);
 for(let i=0;i<bytes.length;i+=8192)zip.push(bytes.subarray(i,i+8192),i+8192>=bytes.length);
 return slides?parts.sort((a,b)=>a.at.localeCompare(b.at,'en',{numeric:true})):parts;
}

let loading;
function loadOCR(){
 return loading??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='/vendor/tesseract/tesseract.min.js';
  script.onload=resolve;
  script.onerror=()=>{loading=null;reject(Error('OCR unavailable'))};
  document.head.append(script);
 });
}

// A reader belongs to one file. Disposal invalidates pending page and OCR work.
export function createReader(){
 let task,worker,closed=false;
 function close(){
  closed=true;
  task?.destroy().catch(()=>{});
  worker?.terminate();
  task=worker=null;
 }
 async function scan(page){
  const path='/vendor/tesseract';
  if(!worker){
   await loadOCR();
   if(closed)return '';
   const created=await globalThis.Tesseract.createWorker('eng',1,{
    workerPath:path+'/worker.min.js',corePath:path,langPath:path,
    workerBlobURL:false,gzip:true,cacheMethod:'none'
   });
   if(closed){created.terminate();return ''}
   worker=created;
  }
  const {width,height}=page.getViewport({scale:1});
  const scale=Math.min(3,2500/Math.max(width,height),Math.sqrt(4e6/(width*height)));
  const viewport=page.getViewport({scale}),canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  try{
   await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
   return closed?'':(await worker.recognize(canvas)).data.text.trim();
  }finally{canvas.width=canvas.height=0}
 }
 async function read(file,ocr=false,progress=()=>{}){
  if(file.size>MAX_BYTES)throw Error('File exceeds 20 MB');
  const ext=file.name.split('.').pop().toLowerCase();
  const parts=[],missed=[],failed=[];
  let remaining=MAX_CHARS,truncated=false,summary='';
  function add(part){
   if(part.text.length>remaining)truncated=true;
   const text=part.text.slice(0,remaining);
   if(text.trim())parts.push({...part,text});
   remaining-=text.length;
  }
  if(ext==='pdf'){
   const pdfjs=await import('/vendor/pdfjs/pdf.min.mjs'),root='/vendor/pdfjs/';
   pdfjs.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs';
   const data=await file.arrayBuffer();
   if(closed)throw Error('Cancelled');
   task=pdfjs.getDocument({data,isEvalSupported:false,enableXfa:false,cMapUrl:root+'cmaps/',cMapPacked:true,
    standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/'});
   const pdf=await task.promise,limit=Math.min(MAX_PAGES,pdf.numPages);
   truncated=limit<pdf.numPages;
   for(let n=1;n<=limit&&!closed;n++){
    if(!remaining){truncated=true;break}
    let page,text='',method='';
    progress('Reading page '+n+' of '+limit+'…');
    try{
     page=await pdf.getPage(n);
     const content=await page.getTextContent().catch(()=>({items:[]}));
     text=content.items.map(i=>(i.str||'')+(i.hasEOL?'\n':' ')).join('').trim();
     if(ocr&&text.length<30&&!closed){
      progress('Scanning page '+n+' of '+limit+'…');
      const scanned=await scan(page);
      if(scanned.length>text.length){text=scanned;method=' (OCR)'}
     }
    }catch{failed.push(n)}
    finally{page?.cleanup()}
    if(text)add({page:n,at:'p. '+n+method,text});
    else missed.push(n);
   }
   summary=parts.length+' of '+pdf.numPages+' pages read · '+parts.filter(p=>p.at.includes('OCR')).length+' scanned';
   if(missed.length)summary+=' · No text on pages '+missed.join(', ')+(ocr?'':' · Enable scanning and retry.');
   if(failed.length)summary+=' · Reader error on pages '+failed.join(', ');
  }else if(ext==='docx'||ext==='pptx'){
   for(const part of await office(file,ext==='pptx')){add(part);if(!remaining){truncated=true;break}}
  }else if(ext==='txt'||ext==='md'){
   const raw=await file.text();
   truncated=raw.length>remaining;
   raw.slice(0,remaining).split(/\n+/).forEach((text,i)=>add({at:'¶ '+(i+1),text}));
  }else throw Error('Unsupported file');
  if(truncated)summary+=' · Partial document (300 pages or 1,000,000 characters).';
  return {parts,summary,truncated};
 }
 return {read,close};
}
