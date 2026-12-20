'use strict';
const $=s=>document.querySelector(s),el=(t,x,c)=>{const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n};
let docs=[],notes=[],sessionGeneration=0;document.addEventListener('visibilitychange',()=>document.body.classList.toggle('paused',document.hidden));
const say=t=>$('#status').textContent=t, mode=()=>$('input[name=mode]:checked').value;
const STOP=new Set('the and for that with this from are was were has have had not but they their its can will also which these those into than then such been being more most may about between our your other some each used using study ang mga ito para nang kung who whom whose what when where why how one two did does would could should there here them her his she him you very just only over like many much while during after before because however'.split(' '));
const words=t=>(t.toLowerCase().match(/[a-zñ]{3,}/g)||[]).filter(w=>!STOP.has(w));
const sentences=()=>docs.flatMap(d=>d.parts.flatMap(p=>(p.text.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[]).map(s=>({s:s.trim(),d,at:p.at})).filter(x=>x.s.length>30&&x.s.length<400)));
const freq=list=>{const f={};list.forEach(x=>words(x.s).forEach(w=>f[w]=(f[w]||0)+1));return f};
const terms=(n,list=sentences())=>Object.entries(freq(list)).sort((a,b)=>b[1]-a[1]).slice(0,n).map(e=>e[0]);
const best=(n,list=sentences())=>{const f=freq(list);return list.map((x,i)=>({...x,i,v:words(x.s).reduce((a,w)=>a+f[w],0)/Math.sqrt(words(x.s).length||1)})).sort((a,b)=>b.v-a.v).slice(0,n).sort((a,b)=>a.i-b.i)};

/* ---------- reading files, all in this tab ---------- */
const lib=src=>new Promise((ok,no)=>{if(document.querySelector('script[src="'+src+'"]'))return ok();const s=el('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no()};document.head.append(s)});
const CDN='https://cdnjs.cloudflare.com/ajax/libs/';
let ocrWorker=null, pdfTask=null, reading=false;
async function scanPage(page,generation){
 const path='/vendor/tesseract';
 if(!ocrWorker){
  await lib(path+'/tesseract.min.js');
  if(generation!==sessionGeneration)return '';
  const worker=await Tesseract.createWorker('eng',1,{
   workerPath:path+'/worker.min.js',corePath:path,langPath:path,
   workerBlobURL:false,gzip:true,cacheMethod:'none'
  });
  if(generation!==sessionGeneration){worker.terminate();return ''}
  ocrWorker=worker;
 }
 const size=page.getViewport({scale:1});
 const scale=Math.min(3,2500/Math.max(size.width,size.height),Math.sqrt(4e6/(size.width*size.height)));
 const viewport=page.getViewport({scale}),cv=el('canvas');
 cv.width=Math.ceil(viewport.width);cv.height=Math.ceil(viewport.height);
 try{
  await page.render({canvasContext:cv.getContext('2d'),viewport}).promise;
  return (await ocrWorker.recognize(cv)).data.text.trim();
 }finally{cv.width=cv.height=0}
}
async function readPDF(file,generation,report){
 const root='/vendor/pdfjs/';
 const pdfjs=await import('/vendor/pdfjs/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs';
 const data=await file.arrayBuffer();
 if(generation!==sessionGeneration)return [];
 const task=pdfTask=pdfjs.getDocument({data,isEvalSupported:false,cMapUrl:root+'cmaps/',cMapPacked:true,
  standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/'});
 const useOCR=$('#ocr').checked,parts=[],missed=[],failed=[];
 try{
  const pdf=await task.promise,limit=Math.min(200,pdf.numPages);
  for(let n=1;n<=limit && generation===sessionGeneration;n++){
   const progress='page '+n+' of '+limit;
   say('Reading '+progress+'…');
   let page,text='',method='';
   try{
    page=await pdf.getPage(n);
    const content=await page.getTextContent().catch(()=>({items:[]}));
    text=content.items.map(i=>(i.str||'')+(i.hasEOL?'\n':' ')).join('').trim();
    if(useOCR && text.length<30 && generation===sessionGeneration){
     say('Scanning '+progress+' for English text…');
     const scan=await scanPage(page,generation);
     if(scan.length>text.length){text=scan;method=' (OCR)'}
    }
   }catch{failed.push(n)}
   finally{page?.cleanup()}
   if(text)parts.push({at:'p. '+n+method,text});
   else missed.push(n);
  }
  const scans=parts.filter(p=>p.at.includes('OCR')).length;
  report.summary=parts.length+' of '+pdf.numPages+' pages read · '+scans+' scanned';
  if(limit<pdf.numPages)report.summary+=' · First 200 pages only';
  if(missed.length)report.summary+=' · No text on pages '+missed.join(', ');
  if(failed.length)report.summary+=' · Reader error on pages '+failed.join(', ')+'. Retry with a clearer PDF.';
  if(!useOCR&&missed.length)report.summary+=' · Enable scanning and add the file again.';
 }finally{
  if(pdfTask===task){pdfTask=null;await task.destroy()}
 }
 return parts;
}
const paras=t=>t.split(/\n+/).filter(s=>s.trim()).map((text,i)=>({at:'¶ '+(i+1),text}));
async function read(f,generation,report){
 const ext=f.name.split('.').pop().toLowerCase();
 if(ext==='txt'||ext==='md')return paras(await f.text());
 if(ext==='pdf')return readPDF(f,generation,report);
 if(ext==='docx'||ext==='pptx'){await lib(CDN+'jszip/3.10.1/jszip.min.js');const zip=await JSZip.loadAsync(await f.arrayBuffer());
  const xml=async n=>new DOMParser().parseFromString(await zip.file(n).async('string'),'application/xml');
  const lines=(x,p,t)=>[...x.getElementsByTagName(p)].map(n=>[...n.getElementsByTagName(t)].map(m=>m.textContent).join('')).filter(Boolean);
  if(ext==='docx')return paras(lines(await xml('word/document.xml'),'w:p','w:t').join('\n'));
  const slides=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>a.match(/\d+/)[0]-b.match(/\d+/)[0]),out=[];
  for(let i=0;i<slides.length;i++)out.push({at:'slide '+(i+1),text:lines(await xml(slides[i]),'a:p','a:t').join('. ')});return out}
 throw new Error('type');
}
async function addFiles(files){
 if(reading){say('Please wait for the current file to finish.');return}
 const generation=sessionGeneration,results=[];
 reading=true;
 try{
  for(const f of [...files]){
   if(generation!==sessionGeneration)return;
   if(docs.length>=8||f.size>15e6){results.push(f.name+' exceeds the limit of 8 files or 15 MB each.');continue}
   const report={};
   say('Reading '+f.name+'…');
   try{
    const parts=await read(f,generation,report);
    if(generation!==sessionGeneration)return;
    if(!parts.some(p=>p.text.trim())){
     results.push(f.name+' — '+(report.summary||'No readable text.')+' Try a clearer copy.');continue
    }
    docs.push({name:f.name,parts,...report});
    results.push(f.name+' added.');list();
   }catch(err){
    results.push(f.name+' — '+(err?.name==='PasswordException'?'Unlock this PDF before adding it.':'Could not open this file. Check the format and try a fresh copy.'));
   }
  }
  if(generation===sessionGeneration)say(results.join(' '));
 }finally{
  if(generation===sessionGeneration){reading=false;ocrWorker?.terminate();ocrWorker=null}
 }
}
function list(){
 idx=null;deck=[];$('#sources').replaceChildren();
 docs.forEach((d,i)=>{
  const li=el('li'),row=el('div',null,'source-row'),b=el('button','×');
  b.setAttribute('aria-label','Remove '+d.name);
  b.onclick=()=>{docs.splice(i,1);list()};
  row.append(el('b',d.name),b);li.append(row);
  if(d.summary)li.append(el('small',d.summary));
  const preview=el('details'),page=el('select'),text=el('p',null,'extracted');
  page.setAttribute('aria-label','Preview section of '+d.name);
  preview.append(el('summary','Check extracted text'),page,text);
  preview.ontoggle=()=>{
   if(!preview.open||page.options.length)return;
   d.parts.forEach((part,k)=>page.add(new Option(part.at,k)));
   page.onchange=()=>text.textContent=d.parts[page.value]?.text||'';
   page.onchange();
  };
  li.append(preview);$('#sources').append(li);
 });
}
$('#drop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#file').click()}};
$('#file').onchange=e=>{addFiles(e.target.files);e.target.value=''};
$('#drop').ondragover=e=>e.preventDefault();$('#drop').ondrop=e=>{e.preventDefault();addFiles(e.dataTransfer.files)};

/* ---------- cards ---------- */
function card(title,ext){const c=el('article',null,'card'+(ext?' ext':''));c.append(el('h3',title));$('#chat .empty')?.remove();$('#chat').append(c);c.scrollIntoView({block:'nearest'});return c}
const button=(box,t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;box.append(b);return b};
function passage(c,x,base){const p=el('p');p.append(base?mark(x.s,base):x.s,' ');p.append(el('span',x.d.name+' · '+x.at+(/OCR/.test(x.at)?' · machine-read, check':''),'cite'));c.append(p);
 button(c,'Save note',()=>{notes.push(x.s+' ('+x.d.name+', '+x.at+')');say('Saved to notes.')});
 button(c,'Explain with AI',()=>consent(x.s))}
function consent(text){const ask=('Explain for a '+$('#level').value+' learner in '+$('#lang').value+': '+text).slice(0,500);
 const c=card('Send this text to the AI?',true);c.append(el('p',ask),el('p','This leaves your device, goes to the school’s AI provider and may be saved without your name.','note'));
 button(c,'Send',async e=>{e.target.disabled=true;try{const r=await fetch('/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:ask}],audience:'learner'})}),j=await r.json();c.append(el('p',j.reply||j.error||'No answer.'),el('span','AI explanation · check it against your source','cite'))}catch{c.append(el('p','The AI did not respond.'))}});
 button(c,'Cancel',()=>c.remove())}

/* ---------- retrieval: BM25 over passages, answers are the stored text itself ---------- */
const stem=w=>w.replace(/(ing|ed|es|s)$/,'');let idx=null,refs=[],stats={n:0,ok:0,miss:{}},deck=[];
const chunks=()=>docs.flatMap(d=>d.parts.flatMap(p=>{const out=[];let t=p.text.trim();while(t.length>700){let i=t.lastIndexOf('. ',700);if(i<200)i=700;out.push(t.slice(0,i+1));t=t.slice(i+1).trim()}if(t)out.push(t);return out.map(s=>({s,d,at:p.at}))}));
/* v6 retrieval: BM25 with stems, synonym expansion (English/Filipino), phrase bonus and question-type cues */
const SYN=[['teacher','educator','guro'],['student','learner','pupil','estudyante'],['school','paaralan'],['result','finding','outcome','resulta'],['method','methodology','design','procedure'],['problem','issue','challenge'],['improve','enhance','increase','boost'],['reduce','decrease','lower','decline'],['effect','impact','influence'],['important','significant','essential','key'],['reading','literacy','pagbasa'],['math','mathematics','numeracy'],['learning','achievement','performance'],['conclusion','recommendation','implication']];
const synOf=w=>{const k=stem(w);for(const g of SYN)if(g.some(x=>stem(x)===k))return g.map(stem).filter(x=>x!==k);return[]};
const QTYPE=q=>/^(what is|what are|define|ano ang)/i.test(q)?'define':/^(why|bakit)\b/i.test(q)?'why':/^(how|paano)\b/i.test(q)?'how':/^(when|kailan)\b/i.test(q)?'when':/^(who|sino)\b/i.test(q)?'who':/\b(compare|difference|versus|vs\.?)\b/i.test(q)?'compare':/\b(main|key|findings?|results?|conclusions?|summary)\b/i.test(q)?'findings':'general';
const CUE={define:/\b(is|are|refers? to|means?|defined as|ay)\b/i,why:/\b(because|due to|since|therefore|as a result|dahil)\b/i,how:/\b(by|through|using|steps?|process|method|procedure|paraan)\b/i,when:/\b(1[5-9]\d\d|20\d\d)\b/,who:/\b[A-Z][a-z]+ (?:[A-Z][a-z]+|et al\.)/,compare:/\b(whereas|while|compared|than|unlike|both|however)\b/i,findings:/\b(found|findings?|results?|revealed|showed|concluded|significant)\b/i,general:/./};
let lastQ='';
function bm25(q){
 const raw=words(q),base=[...new Set(raw.map(stem))].filter(Boolean),type=QTYPE(q);
 if(!base.length)return{hits:[],weak:true,conf:'none',type,base};
 if(!idx){const df=new Map(),cs=chunks().map(c=>{const t=words(c.s).map(stem),tf=new Map();t.forEach(w=>tf.set(w,(tf.get(w)||0)+1));return{...c,tf,len:t.length,low:c.s.toLowerCase()}});cs.forEach(c=>c.tf.forEach((_,w)=>df.set(w,(df.get(w)||0)+1)));idx={cs,df,avg:cs.reduce((a,c)=>a+c.len,0)/(cs.length||1)}}
 const N=idx.cs.length,groups=base.map(w=>({w,syn:synOf(w)})),idf=w=>Math.log(1+(N-(idx.df.get(w)||0)+.5)/((idx.df.get(w)||0)+.5)),ql=q.toLowerCase().replace(/[?.!\s]+$/,'');
 const scored=idx.cs.map(c=>{let v=0,seen=0;const norm=1.2*(.25+.75*c.len/(idx.avg||1));
  for(const g of groups){const tf=c.tf.get(g.w)||0;if(tf){seen+=1;v+=idf(g.w)*tf*2.2/(tf+norm)}else for(const k of g.syn){const t2=c.tf.get(k)||0;if(t2){seen+=.6;v+=.5*idf(k)*t2*2.2/(t2+norm);break}}}
  for(let i=0;i<raw.length-1;i++)if(c.low.includes(raw[i]+' '+raw[i+1]))v+=1.2;
  if(v&&CUE[type].test(c.s))v*=1.15;if(v&&c.low.includes(ql))v*=1.5;
  return{...c,v,cover:seen/groups.length}}).filter(c=>c.v>0).sort((a,b)=>b.v-a.v).slice(0,5);
 const top=scored[0],conf=!top?'none':top.cover>=.8&&top.v>=3?'strong':top.cover>=.5?'moderate':'weak';
 return{hits:scored,weak:conf==='weak'||conf==='none',conf,type,base}}
const sentsOf=t=>(t.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)||[]).map(x=>x.trim()).filter(x=>x.length>25&&x.length<420);
function mark(text,base){const out=el('span'),list=(base||[]).map(w=>w.replace(/[^a-zñ]/g,'')).filter(Boolean);if(!list.length){out.append(text);return out}
 const re=new RegExp('\\b('+list.join('|')+')\\w*','gi');let last=0,m;while((m=re.exec(text))){if(m.index>last)out.append(text.slice(last,m.index));out.append(el('mark',m[0]));last=re.lastIndex}out.append(text.slice(last));return out}
function compose(hits,base,type){const pool=[];
 hits.slice(0,3).forEach((h,hi)=>sentsOf(h.s).forEach(x=>{const st=new Set(words(x).map(stem));let m=0;base.forEach(w=>st.has(w)&&m++);if(m)pool.push({s:x,h,v:m/base.length*3+(CUE[type].test(x)?1:0)+(3-hi)*.4})}));
 pool.sort((a,b)=>b.v-a.v);const seen=new Set(),pick=[];for(const x of pool){const k=x.s.slice(0,40);if(seen.has(k))continue;seen.add(k);pick.push(x);if(pick.length===3)break}
 return pick}
const heading=(c,t)=>c.append(el('h4',t,'sec'));
function answer(q0){
 let q=q0;if(words(q).length<2&&lastQ&&docs.length)q=q0+' '+lastQ;
 const c=card('From your documents: '+q0);
 if(!docs.length){c.append(el('p','Add a source first. Use the box on the left, then ask again.'));return}
 const {hits,conf,type,base}=bm25(q);lastQ=q;
 if(!hits.length){c.append(el('p','No passage in your documents uses these words. Try a different keyword, or switch to External research.'));return}
 const copy=[q0],pick=compose(hits,base,type);
 heading(c,'Short answer');const box=el('p');
 pick.forEach(x=>{box.append(mark(x.s,base),' ',el('span',x.h.d.name+' · '+x.h.at,'cite'),' ');copy.push(x.s+' ('+x.h.d.name+', '+x.h.at+')')});
 c.append(box,el('p','Put together from sentences in your files. Nothing here is generated, so check the wording against the page.','note'));
 heading(c,'Evidence in your sources');hits.slice(0,4).forEach(x=>passage(c,x,base));
 heading(c,'How sure is this?');
 const nDocs=new Set(hits.map(h=>h.d.name)).size,why={strong:'Most of your question words appear together in these passages.',moderate:'Some of your question words appear, but not all. Read the evidence before relying on the short answer.',weak:'Only a few words overlap. The passages may not answer your question, so use the short answer as a lead and check the document.'}[conf];
 const p=el('p');p.append(el('span',{strong:'Strong match',moderate:'Partial match',weak:'Weak match'}[conf],'conf '+conf),' '+why+' Found in '+nDocs+' of '+docs.length+' file'+(docs.length>1?'s':'')+'.');c.append(p);
 heading(c,'Go further');
 const more=terms(6,hits.flatMap(h=>sentsOf(h.s).map(x=>({s:x,d:h.d,at:h.at})))).filter(t=>!base.includes(stem(t))).slice(0,3);
 more.forEach(t=>button(c,'What is '+t+'?',()=>{$('#q').value='What is '+t+'?';$('#ask').dispatchEvent(new Event('submit',{cancelable:true}))}));
 button(c,'Quiz me',()=>TOOLS.Quiz[1](card('Quiz')));
 button(c,'Copy answer',()=>navigator.clipboard.writeText(copy.join('\n\n')).then(()=>say('Answer copied.'),()=>say('Could not copy on this device.')))}
const clean=t=>t.replace(/\S+@\S+|\d{6,}/g,' ');
const initials=g=>(g||'').split(/[\s-]+/).filter(Boolean).map(x=>x[0].toUpperCase()+'.').join(' ');
const authorsOf=s=>s.split(/;|,\s(?=[A-Z][^,]*\s[A-Z]{1,3}(?:,|$))/).map(a=>{a=a.trim();const m=/^(.+)\s([A-Z]{1,3})$/.exec(a);return m?m[1]+', '+m[2].split('').map(c=>c+'.').join(' '):a}).filter(Boolean);
function apa(r){const A=r.authors||[],au=A.length>20?A.slice(0,19).join(', ')+', . . . '+A.at(-1):A.length<3?A.join(', & '):A.slice(0,-1).join(', ')+', & '+A.at(-1),y='('+(r.year||'n.d.')+'). ',link=r.doi?'https://doi.org/'+r.doi.replace(/^https?:\/\/doi\.org\//,''):r.url||'';
 const seg=[];if(au)seg.push([au+' '+y,0],[r.title+'. ',0]);else seg.push([r.title+'. ',0],[y,0]);
 if(r.journal){seg.push([r.journal,1]);if(r.vol)seg.push([', ',0],[r.vol,1]);if(r.issue)seg.push(['('+r.issue+')',0]);if(r.pages)seg.push([', '+r.pages,0]);seg.push(['. ',0])}
 if(link)seg.push([link,0]);return seg}
const plain=r=>apa(r).map(x=>x[0]).join('');
const bib=r=>{const f=(k,v)=>v?'  '+k+' = {'+v+'},\n':'';return '@article{'+((r.authors?.[0]||'ref').split(',')[0].toLowerCase().replace(/\W/g,'')+(r.year||'nd'))+',\n'+f('author',(r.authors||[]).join(' and '))+f('title',r.title)+f('journal',r.journal)+f('year',r.year)+f('volume',r.vol)+f('number',r.issue)+f('pages',r.pages)+f('doi',r.doi)+'}'};
const ris=r=>['TY  - JOUR',...(r.authors||[]).map(a=>'AU  - '+a),'TI  - '+r.title,r.journal&&'JO  - '+r.journal,r.year&&'PY  - '+r.year,r.vol&&'VL  - '+r.vol,r.issue&&'IS  - '+r.issue,r.pages&&'SP  - '+r.pages,r.doi&&'DO  - '+r.doi,r.url&&'UR  - '+r.url,'ER  - '].filter(Boolean).join('\n');
const normTitle=t=>(t||'').toLowerCase().replace(/<[^>]+>/g,'').replace(/[^a-z0-9ñ ]+/g,' ').replace(/\s+/g,' ').trim();
function rank(list,term){const q=new Set(words(term).map(stem)),yr=new Date().getFullYear(),ph=$('#ph').checked;
 return list.map(r=>{const t=new Set(words(r.title||'').map(stem));let m=0;q.forEach(w=>t.has(w)&&m++);const y=+r.year||0;
  return{...r,v:(q.size?m/q.size*5:0)+(r.doi?1:0)+(r.authors?.length?.5:0)+(y?Math.max(0,1-(yr-y)/15):0)+(ph&&/Philippin|Manila|Filipin/i.test((r.title||'')+(r.journal||''))?1.5:0)}}).sort((x,y)=>y.v-x.v)}
async function external(q){const kw=words(clean(q)).slice(0,6).join(' ');if(!kw)return;const c=card('External scholarly records',true);
 if(!$('#allowExt').checked){c.append(el('p','External search is off. Tick “Allow keyword search” to send only: '+kw));return}
 const term=kw+($('#ph').checked?' Philippines':'');c.append(el('p','Sent to open indexes: “'+term+'”. Nothing from your files.','note'));const e=encodeURIComponent(term);
 const get=(u,h)=>fetch(u,{signal:AbortSignal.timeout(9000),referrerPolicy:'no-referrer',headers:h}).then(r=>r.ok?r.json():Promise.reject()),nm=n=>{const p=n.trim().split(/\s+/);return p.length>1?p.at(-1)+', '+p.slice(0,-1).map(x=>x[0].toUpperCase()+'.').join(' '):n};
 const jobs=[
  get('https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&pageSize=4&resultType=lite&query='+e).then(j=>j.resultList.result.map(r=>({title:r.title?.replace(/<[^>]+>/g,''),url:'https://europepmc.org/article/'+r.source+'/'+r.id,doi:r.doi,year:r.pubYear,journal:r.journalTitle,authors:r.authorString?authorsOf(r.authorString.replace(/\.$/,'')):[],src:'Europe PMC'}))),
  get('https://api.crossref.org/works?rows=4&select=title,URL,DOI,author,issued,container-title,volume,issue,page&query='+e).then(j=>j.message.items.map(r=>({title:r.title?.[0],url:r.URL,doi:r.DOI,year:r.issued?.['date-parts']?.[0]?.[0],journal:r['container-title']?.[0],vol:r.volume,issue:r.issue,pages:r.page,authors:(r.author||[]).filter(a=>a.family).map(a=>a.family+', '+initials(a.given)),src:'Crossref'}))),
  get('https://api.ies.ed.gov/eric/?format=json&rows=3&search='+e).then(j=>(j.response?.docs||[]).map(r=>({title:r.title,url:r.url||'https://eric.ed.gov/?id='+r.id,year:r.publicationdateyear,journal:r.source,authors:(r.author||[]).map(a=>a.replace(/\s+(\w)\w*$/,(_,i)=>' '+i+'.')),src:'ERIC'}))),
  get('https://zenodo.org/api/records?size=3&q='+e).then(j=>(j.hits?.hits||[]).map(r=>({title:r.metadata.title,url:r.links.self_html,doi:r.metadata.doi,year:(r.metadata.publication_date||'').slice(0,4),authors:(r.metadata.creators||[]).map(a=>a.name),src:'Zenodo'}))),
  get('https://api.datacite.org/dois?page[size]=3&query='+e).then(j=>(j.data||[]).map(r=>({title:r.attributes.titles?.[0]?.title,url:r.attributes.url,doi:r.attributes.doi,year:r.attributes.publicationYear,journal:r.attributes.publisher,authors:(r.attributes.creators||[]).filter(a=>a.familyName).map(a=>a.familyName+', '+initials(a.givenName)),src:'DataCite'}))),
  get('https://doaj.org/api/search/articles/'+e+'?pageSize=4').then(j=>j.results.map(r=>({title:r.bibjson.title,url:'https://doaj.org/article/'+r.id,doi:r.bibjson.identifier?.find(i=>i.type==='doi')?.id,year:r.bibjson.year,journal:r.bibjson.journal?.title,authors:(r.bibjson.author||[]).map(a=>a.name),src:'DOAJ'}))),
  get('https://api.semanticscholar.org/graph/v1/paper/search?limit=3&fields=title,year,venue,authors,externalIds,url&query='+e).then(j=>(j.data||[]).map(r=>({title:r.title,url:r.url,doi:r.externalIds?.DOI,year:r.year,journal:r.venue,authors:(r.authors||[]).map(a=>nm(a.name)),src:'Semantic Scholar'}))),
  get('https://archive.org/advancedsearch.php?output=json&rows=3&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&q='+e).then(j=>(j.response?.docs||[]).map(r=>({title:r.title,url:'https://archive.org/details/'+r.identifier,year:r.year,authors:[].concat(r.creator||[]),src:'Internet Archive'})))];
 if($('#kOA').value.trim())jobs.push(get('https://api.openalex.org/works?per-page=3&search='+e+'&api_key='+encodeURIComponent($('#kOA').value.trim())).then(j=>j.results.map(r=>({title:r.title,url:r.doi||r.id,doi:r.doi?.replace('https://doi.org/',''),year:r.publication_year,journal:r.primary_location?.source?.display_name,authors:(r.authorships||[]).map(a=>nm(a.author.display_name)),src:'OpenAlex'}))));
 if($('#kCORE').value.trim())jobs.push(get('https://api.core.ac.uk/v3/search/works?limit=3&q='+e,{Authorization:'Bearer '+$('#kCORE').value.trim()}).then(j=>j.results.map(r=>({title:r.title,url:'https://core.ac.uk/works/'+r.id,doi:r.doi,year:r.yearPublished,authors:(r.authors||[]).map(a=>nm(a.name)),src:'CORE'}))));
 const res=await Promise.allSettled(jobs);if(!c.isConnected)return;
 if(res.some(r=>r.status==='rejected'))c.append(el('p','Some indexes did not respond. Showing the rest.','note'));
 const seen=new Set();let n=0;c.append(el('p','Best matches first. Duplicates are merged by DOI or title.','note'));rank(res.flatMap(r=>r.value||[]),term).forEach(r=>{const k1=(r.doi||'').toLowerCase(),k2=normTitle(r.title);if(!r.title||!/^https:/.test(r.url)||n>=12||(k1&&seen.has(k1))||seen.has(k2))return;if(k1)seen.add(k1);seen.add(k2);n++;
  const p=el('p'),a=el('a',r.title);a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';p.append(a,' ',el('span',(/Philippin/i.test(r.title+r.journal)?'Philippine-related · ':'International · ')+'metadata only · '+r.src+(r.doi?' · DOI listed':' · no DOI, verify'),'cite'));c.append(p);
  button(c,'Cite',()=>{refs.push(r);say('Added to References.')})});if(!n)c.append(el('p','No results.'));
 const ph=el('p','Philippine databases with their own search (open them directly): ','note');[['HERDIN','https://herdin.ph'],['Philippine E-Journals','https://ejournals.ph'],['PhilJOL','https://philjol.info']].forEach(([t,u])=>{const a=el('a',t);a.href=u;a.target='_blank';a.rel='noopener noreferrer';ph.append(a,' ')});c.append(ph)}
$('#ask').onsubmit=e=>{e.preventDefault();const q=$('#q').value.trim();if(!q)return;const m=mode();
 if(m!=='external')answer(q);
 if(m!=='private')external(q);$('#q').value=''};

function work(task,list,c){return new Promise(ok=>{const w=new Worker('/study-worker.js'),st=el('p','Working in the background…','note'),b=button(c,'Cancel',()=>{w.terminate();st.textContent='Cancelled.';b.remove()});c.append(st);
 w.onmessage=e=>{w.terminate();b.remove();st.remove();ok(e.data)};w.onerror=()=>{w.terminate();b.remove();st.textContent='This could not run in the background on this device.'};w.postMessage({task,list})})}
/* ---------- studio tools, built on this device ---------- */
const shuffle=a=>a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]);
const blanks=n=>{const k=terms(30);return shuffle(best(30)).map(x=>{const w=k.find(t=>new RegExp('\\b'+t+'\\b','i').test(x.s));return w&&{...x,w,q:x.s.replace(new RegExp('\\b'+w+'\\b','ig'),'_____')}}).filter(Boolean).slice(0,n)};
const find=(d,re)=>sentences().filter(x=>x.d===d&&re.test(x.s)).slice(0,2).map(x=>x.s+' ('+x.at+')').join(' ')||'Not found';
function table(c,rows){const t=el('table');rows.forEach((r,i)=>{const tr=el('tr');r.forEach(v=>{const d=el(i?'td':'th',v);if(i)d.contentEditable='true';tr.append(d)});t.append(tr)});c.append(t)}
const TOOLS={
 'Summary':['🧾',c=>best(6).forEach(x=>passage(c,x))],
 'Key terms':['🔑',c=>terms(10).forEach(t=>{const all=sentences(),x=all.find(y=>new RegExp('\\b'+t+'\\b[^.]{0,30}\\b(is|are|refers to|means|ay)\\b','i').test(y.s))||all.find(y=>y.s.toLowerCase().includes(t));if(x){c.append(el('b',t));passage(c,x)}})],
 'Mind map':['🧠',c=>{const T=terms(8),W=640,H=420,NS='http://www.w3.org/2000/svg',mk=(t,at)=>{const n=document.createElementNS(NS,t);Object.entries(at).forEach(([k,v])=>n.setAttribute(k,v));return n},
  nodes=[{t:docs.map(d=>d.name).join(' + ').slice(0,28),x:W/2,y:H/2,root:1},...T.map((t,i)=>({t,x:W/2+230*Math.cos(i*6.283/T.length),y:H/2+160*Math.sin(i*6.283/T.length)}))],edges=[];
  const S=sentences();nodes.forEach((a,i)=>{if(!i)return;edges.push({a:0,b:i,k:'structure'});nodes.forEach((b2,j)=>{if(j>i&&S.filter(x=>x.s.toLowerCase().includes(a.t)&&x.s.toLowerCase().includes(b2.t)).length>=1)edges.push({a:i,b:j,k:'text'})})});
  const svg=mk('svg',{viewBox:'0 0 '+W+' '+H,width:'100%'});svg.style.cssText='touch-action:none;background:#f8faff;border-radius:12px';c.append(svg);const info=el('div');
  let drag=null,moved=0;const pt=svg.createSVGPoint();svg.onpointermove=m=>{if(!drag)return;pt.x=m.clientX;pt.y=m.clientY;const q=pt.matrixTransform(svg.getScreenCTM().inverse());if(Math.abs(q.x-drag.x)+Math.abs(q.y-drag.y)>3)moved=1;drag.x=q.x;drag.y=q.y;draw()};
  svg.onpointerup=()=>{const n=drag;drag=null;if(n&&!moved&&!n.root){info.textContent='';const x=S.find(y=>y.s.toLowerCase().includes(n.t.toLowerCase()));if(x){info.append(el('b',n.t));passage(info,x)}}};
  const draw=()=>{svg.textContent='';edges.forEach((e,i)=>{const l=mk('line',{x1:nodes[e.a].x,y1:nodes[e.a].y,x2:nodes[e.b].x,y2:nodes[e.b].y,stroke:e.k==='user'?'#6d4ae8':'#0f9d8c','stroke-width':e.k==='structure'?1:2,'stroke-dasharray':e.k==='user'?'6 4':e.k==='structure'?'2 4':''});if(e.k==='user')l.onclick=()=>{edges.splice(i,1);draw()};svg.append(l)});
   nodes.forEach((n,i)=>{const g=mk('g',{style:'cursor:grab'}),w=Math.max(70,n.t.length*7+16);g.append(mk('rect',{x:n.x-w/2,y:n.y-16,width:w,height:32,rx:16,fill:n.root?'#0b1530':'#fff',stroke:'#0f9d8c','stroke-width':2}));const t=mk('text',{x:n.x,y:n.y+4,'text-anchor':'middle','font-size':12,fill:n.root?'#fff':'#10182f'});t.textContent=n.t;g.append(t);
    g.onpointerdown=ev=>{drag=n;moved=0;svg.setPointerCapture(ev.pointerId)};g.ondblclick=()=>{const v=prompt('Rename this node',n.t);if(v){n.t=v.slice(0,30);draw()}};svg.append(g)})};draw();
  const sa=el('select'),sb=el('select');sa.setAttribute('aria-label','From');sb.setAttribute('aria-label','To');nodes.forEach((n,i)=>{sa.add(new Option(n.t,i));sb.add(new Option(n.t,i))});
  button(c,'Add proposed link',()=>{if(sa.value!==sb.value){edges.push({a:+sa.value,b:+sb.value,k:'user'});draw()}});c.append(sa,sb);
  button(c,'Download SVG',()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));a.download='concept-map.svg';a.click()});
  button(c,'Download PNG',()=>{const im=new Image();im.onload=()=>{const cv=el('canvas');cv.width=W*2;cv.height=H*2;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(im,0,0,cv.width,cv.height);cv.toBlob(b=>{const a=el('a');a.href=URL.createObjectURL(b);a.download='concept-map.png';a.click()})};im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))});
  c.append(info,el('p','Drag nodes, double-click to rename, click one to see its source. Teal lines: terms that share a sentence. Dotted: layout only. Purple dashed: your proposed links (click one to remove).','note'))}],
 'Flashcards':['🃏',c=>blanks(8).forEach(x=>{const d=el('details');d.append(el('summary',x.q),el('b',x.w),el('span',' '+x.at,'cite'));c.append(d)})],
 'Quiz':['✅',c=>{const k=terms(30);blanks(5).forEach((x,i)=>{c.append(el('p',(i+1)+'. '+x.q));const out=el('span');shuffle([x.w,...shuffle(k.filter(t=>t!==x.w)).slice(0,3)]).forEach(o=>button(c,o,()=>{stats.n++;if(o===x.w)stats.ok++;else stats.miss[x.w]=(stats.miss[x.w]||0)+1;out.textContent=o===x.w?' ✓ Correct ('+x.at+')':' ✗ Try again'}));c.append(out)})}],
 'RRL matrix':['📊',c=>{table(c,[['Source','Method','Findings','Gaps and limits'],...docs.map(d=>[d.name,find(d,/\b(method|design|respondents|participants|survey|interview|sample)/i),find(d,/\b(found|findings|results?|revealed|showed|concluded)/i),find(d,/\b(limitation|gap|future (research|stud)|recommend)/i)])]);c.append(el('p','Picked by keywords. Cells are editable; verify each one.','note'))}],
 'Compare':['⚖️',c=>{if(docs.length<2){c.append(el('p','Add at least two sources.'));return}const sets=docs.map(d=>terms(25,sentences().filter(x=>x.d===d)));table(c,[['Source','Shared themes','Only here'],...docs.map((d,i)=>{const other=new Set(sets.filter((_,j)=>j!==i).flat());return[d.name,sets[i].filter(t=>other.has(t)).slice(0,8).join(', '),sets[i].filter(t=>!other.has(t)).slice(0,8).join(', ')]})])}],
 'Audio review':['🎧',c=>{const text=best(8).map(x=>x.s).join(' ');c.append(el('p','Reads key passages with your device voice. Choose a natural, neutral or child-like voice.'));if(window.ScholiVoice){c.append(ScholiVoice.control({getText:()=>text,className:'ss-voice'}));return}button(c,'▶ Play',()=>{speechSynthesis.cancel();const v=speechSynthesis.getVoices().find(v=>v.localService&&/^(en|fil)/i.test(v.lang));if(!v){say('No on-device voice available.');return}text.match(/[^.!?]+[.!?]*/g).forEach(s=>{const u=new SpeechSynthesisUtterance(s);u.voice=v;speechSynthesis.speak(u)})});button(c,'■ Stop',()=>speechSynthesis.cancel())}],
 'Review':['🔁',c=>{if(!deck.length)deck=blanks(12).map(x=>({...x,ef:2.5,n:0,iv:0,due:0}));const due=deck.filter(k=>k.due<=0).sort(()=>Math.random()-.5);
  if(!deck.length){c.append(el('p','Not enough text to make cards.'));return}
  if(!due.length){c.append(el('p','Nothing due. '+deck.length+' cards scheduled in this session.'));return}const k=due[0],d=el('details');d.append(el('summary',k.q),el('b',k.w),el('span',' '+k.d.name+' · '+k.at,'cite'));c.append(d);
  [['Again',0],['Hard',3],['Good',4],['Easy',5]].forEach(([t,q])=>button(c,t,()=>{if(q<3){k.n=0;k.iv=1;stats.miss[k.w]=(stats.miss[k.w]||0)+1}else{k.iv=k.n===0?1:k.n===1?6:Math.round(k.iv*k.ef);k.n++}k.ef=Math.max(1.3,k.ef+.1-(5-q)*(.08+(5-q)*.02));k.due=q<3?0:k.iv;stats.n++;if(q>=3)stats.ok++;c.append(el('p','Next review in '+(q<3?'this session':k.iv+' day(s)')+'. Intervals use SM-2; this session is not saved.','note'))}))}],
 'Mastery':['📈',c=>{const miss=Object.entries(stats.miss).sort((a,b)=>b[1]-a[1]).slice(0,5);c.append(el('p',stats.n?stats.ok+' of '+stats.n+' answers correct ('+Math.round(100*stats.ok/stats.n)+'%).':'No answers yet. Try Quiz or Review.'));if(miss.length){c.append(el('p','Review these terms: '+miss.map(m=>m[0]+' (missed '+m[1]+')').join(', ')))}c.append(el('p','Counts come only from your answers in this session.','note'))}],
 'References':['📚',c=>{const f=[['authors','Authors: Last, F. M.; Last, F.'],['year','Year'],['title','Title'],['journal','Journal'],['vol','Volume'],['issue','Issue'],['pages','Pages'],['doi','DOI']].map(([k,p])=>{const i=el('input');i.placeholder=p;i.setAttribute('aria-label',p);i.dataset.k=k;c.append(i);return i});
  button(c,'Add reference',()=>{const r={};f.forEach(i=>{if(i.value.trim())r[i.dataset.k]=i.value.trim()});if(!r.title){say('A title is required.');return}if(r.authors)r.authors=r.authors.split(';').map(a=>a.trim()).filter(Boolean);refs.push(r);say('Added. Open References again to see it.')});
  const sorted=[...refs].sort((a,b)=>plain(a).localeCompare(plain(b)));sorted.forEach(r=>{const p=el('p');apa(r).forEach(([t,i])=>p.append(i?el('i',t):document.createTextNode(t)));c.append(p)});
  if(sorted.length){const out=(n,fn,t)=>button(c,n,()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([sorted.map(fn).join('\n\n')],{type:t}));a.download=n.toLowerCase().replace(/\W/g,'')+'.txt';a.click()});out('APA list',plain,'text/plain');out('BibTeX',bib,'text/plain');out('RIS',ris,'text/plain');button(c,'Copy APA',()=>navigator.clipboard.writeText(sorted.map(plain).join('\n\n')))}
  c.append(el('p','Built only from the fields above. Missing years show as n.d. Check against the source.','note'))}],
 'Outline':['🗂️',c=>docs.forEach(d=>{c.append(el('b',d.name));const h=d.parts.flatMap(p=>p.text.split(/\s{2,}|\n|\. (?=[A-Z])/).filter(t=>t.length>3&&t.length<80&&!/[.,;]$/.test(t)&&(/^(\d+(\.\d+)*|chapter|section|[IVX]+\.)\s/i.test(t)||t===t.toUpperCase()||/^([A-Z][a-z]+\s?){1,6}$/.test(t))).map(t=>[t,p.at]));
   if(!h.length)c.append(el('p','No headings detected.','note'));h.slice(0,40).forEach(([t,at])=>{const p=el('p',t+' ');p.append(el('span',at,'cite'));c.append(p)})})],
 'Study plan':['📅',c=>{const d=el('input');d.type='date';d.setAttribute('aria-label','Exam date');const m=el('input');m.type='number';m.value=45;m.setAttribute('aria-label','Minutes per day');c.append(el('p','Exam date and minutes per day:'),d,m);
  button(c,'Make plan',()=>{const days=Math.min(60,Math.ceil((new Date(d.value)-Date.now())/864e5));if(!(days>0)){say('Choose a future exam date.');return}const T=terms(8),box=el('div');
   for(let i=0;i<days;i++){const day=new Date(Date.now()+i*864e5).toDateString(),task=i>=days-2?'Review everything and take the Quiz':i%4===3?'Spaced review of earlier terms':'Study “'+T[i%T.length]+'” and make 3 notes',l=el('label',null,'chk'),k=el('input');k.type='checkbox';l.append(k,day+' · '+m.value+' min · '+task);box.append(l)}c.append(box,el('p','A simple schedule from your key terms. Adjust it with your teacher.','note'))})}],
 'Similarity':['🔍',c=>{if(docs.length<2){c.append(el('p','Add two sources to compare.'));return}const list=docs.flatMap((d,di)=>sentences().filter(x=>x.d===d).slice(0,400).map(x=>({...x,di})));
  work('sim',list,c).then(out=>{if(!out.length)c.append(el('p','No overlapping sentences found (3-word Jaccard 0.5 or higher).'));out.sort((p,q)=>q[2]-p[2]).slice(0,8).forEach(([i,j,v])=>{const x=list[i],y=list[j],p=el('p','“'+x.s+'” ');p.append(el('span',x.d.name+' · '+x.at,'cite'),el('br'),'“'+y.s+'” ',el('span',y.d.name+' · '+y.at+' · overlap '+Math.round(v*100)+'%','cite'));c.append(p)});
   c.append(el('p','Shows textual overlap only. It cannot show copying, and it cannot tell quotation from plagiarism.','note'))})}],
 'Contradictions':['⚡',c=>{const list=sentences().slice(0,300);work('con',list,c).then(out=>{if(!out.length)c.append(el('p','No candidate conflicts found.'));out.slice(0,6).forEach(([i,j,why])=>{const a=list[i],b=list[j],p=el('p','“'+a.s+'” ');p.append(el('span',a.d.name+' · '+a.at,'cite'),el('br'),'“'+b.s+'” ',el('span',b.d.name+' · '+b.at+' · '+why,'cite'));c.append(p)});
   c.append(el('p','Potential contradictions only. A person must check context, dates and definitions.','note'))})}],
 'Theories':['🏛️',c=>{const seen=new Map();sentences().forEach(x=>(x.s.match(/[A-Z][\w'’.-]*(?:\s(?:of|and|the)?\s?[A-Z][\w'’.-]*){0,3}\s(?:Theory|Model|Framework)\b/g)||[]).forEach(t=>seen.has(t)||seen.set(t,x)));
  if(!seen.size)c.append(el('p','No named theory, model or framework found in the text.'));[...seen].slice(0,10).forEach(([t,x])=>{c.append(el('b',t));passage(c,x)});c.append(el('p','Only names that appear in your sources. Check the original authors.','note'))}],
 'Quality check':['🩺',c=>{const rows=[['Source','Abstract','Intro','Methods','Results','Discussion','Conclusion','References','Objectives','Limitations','In-text citations']],T=[/abstract/i,/introduction/i,/method/i,/results|findings/i,/discussion/i,/conclusion/i,/references|bibliography/i,/objectives?|purpose of the study|aims?\b/i,/limitations?/i];
  docs.forEach(d=>{const t=d.parts.map(p=>p.text).join(' ');rows.push([d.name,...T.map(r=>r.test(t)?'✓':'✗'),String((t.match(/\([A-Z][^()]{1,40},? \d{4}[a-z]?\)/g)||[]).length)])});table(c,rows);c.append(el('p','A checklist of expected parts found by keyword. It does not judge validity, originality or quality.','note'))}],
 'Framework':['🧩',c=>{const F=[['iv','Independent variables'],['med','Mediators'],['mod','Moderators'],['dv','Dependent variables'],['ctl','Controls']].map(([k,p])=>{const i=el('input');i.placeholder=p+' (comma separated)';i.setAttribute('aria-label',p);i.dataset.k=k;c.append(i);return i});
  button(c,'Draw',()=>{c.querySelector('svg')?.remove();const v={};F.forEach(i=>v[i.dataset.k]=i.value.split(',').map(x=>x.trim()).filter(Boolean));if(!v.iv.length||!v.dv.length){say('Add at least one independent and one dependent variable.');return}
   const N='http://www.w3.org/2000/svg',svg=document.createElementNS(N,'svg'),mk=(t,a)=>{const n=document.createElementNS(N,t);Object.entries(a).forEach(([k,x])=>n.setAttribute(k,x));return n},col=(items,x,y0,fill)=>items.map((t,i)=>{const y=y0+i*60;svg.append(mk('rect',{x,y,width:150,height:44,rx:10,fill,stroke:'#0b1530'}));const tx=mk('text',{x:x+75,y:y+27,'text-anchor':'middle','font-size':12,fill:'#0b1530'});tx.textContent=t.slice(0,22);svg.append(tx);return[x,y+22]});
   const H=Math.max(v.iv.length,v.dv.length,v.med.length)*60+170;svg.setAttribute('viewBox','0 0 640 '+H);svg.setAttribute('width','100%');
   const defs=mk('defs',{});defs.innerHTML='<marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="#0b1530"/></marker>';svg.append(defs);
   const I=col(v.iv,10,60,'#dcf5f1'),M=col(v.med,245,60,'#fff3c4'),D=col(v.dv,480,60,'#e3ebff');col(v.mod,245,0,'#ece7fd');col(v.ctl,245,H-60,'#eee');
   const arrow=(a,b)=>svg.insertBefore(mk('line',{x1:a[0]+150,y1:a[1],x2:b[0]-2,y2:b[1],stroke:'#0b1530','stroke-width':1.5,'marker-end':'url(#ar)','stroke-dasharray':'5 4'}),defs.nextSibling);
   I.forEach(a=>(M.length?M:D).forEach(b=>arrow(a,b)));M.forEach(a=>D.forEach(b=>arrow(a,b)));c.append(svg);
   button(c,'Download SVG',()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));a.download='framework.svg';a.click()});c.append(el('p','Dashed arrows are proposed relationships (hypotheses), not established findings.','note'))})}],
 'Oral exam':['🎤',c=>{const x=best(12)[Math.floor(Math.random()*Math.min(12,sentences().length))]||sentences()[0],key=[...new Set(words(x.s))].slice(0,8);c.append(el('p','In your own words, explain the idea in this passage from '+x.d.name+' ('+x.at+'). Time: 60 seconds.'));
  const t=el('textarea');t.rows=4;t.style.width='100%';t.setAttribute('aria-label','Your answer');c.append(t);const clock=el('p','60 s');c.append(clock);let n=60;const iv=setInterval(()=>{clock.textContent=--n+' s';if(n<=0){clearInterval(iv);go.click()}},1000);
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(R)button(c,'🎙 Speak',()=>{if(!confirm('Your browser may send your voice to its maker to turn it into text. Continue?'))return;const r=new R();r.lang='en-US';r.onresult=e=>t.value+=' '+e.results[0][0].transcript;r.start()});
  const go=button(c,'Check my answer',()=>{clearInterval(iv);const have=key.filter(k=>stem(k)&&t.value.toLowerCase().includes(stem(k)));c.append(el('p','You used '+have.length+' of '+key.length+' key words. Missing: '+(key.filter(k=>!have.includes(k)).join(', ')||'none')+'.'));passage(c,x);
   ['Accurate','Complete','Clear'].forEach(r=>{const l=el('label',null,'chk'),k=el('input');k.type='checkbox';l.append(k,'Self-check: '+r);c.append(l)});button(c,'Record result',()=>{stats.n++;if(c.querySelectorAll('input:checked').length>=2)stats.ok++;else stats.miss[key[0]]=(stats.miss[key[0]]||0)+1;say('Recorded in Mastery.')})});
  c.append(el('p','Keyword comparison only. It cannot judge whether your explanation is right.','note'))}],
 'Notes':['📝',c=>{if(!notes.length)c.append(el('p','Use “Save note” on any passage.'));notes.forEach(n=>c.append(el('p',n)))}],
 'Export':['⬇️',c=>{const save=(name,text,type)=>{const a=el('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type}));a.download=name;a.click()},body=()=>{const b=$('#chat').cloneNode(true);b.querySelectorAll('button').forEach(x=>x.remove());return b},ref=refs.map(plain);
  button(c,'Word (.doc)',()=>save('study-studio.doc','<html><meta charset="utf-8"><body style="font-family:Times New Roman;font-size:12pt"><h1>Study Studio</h1><h2>Notes</h2>'+notes.map(n=>el('p',n).outerHTML).join('')+body().innerHTML+'<h2>References</h2>'+ref.map(r=>el('p',r).outerHTML).join('')+'</body></html>','application/msword'));
  button(c,'Markdown',()=>save('study-studio.md','# Notes\n\n'+notes.map(n=>'- '+n).join('\n')+'\n\n# References\n\n'+ref.join('\n\n'),'text/markdown'));
  button(c,'Text',()=>save('study-studio.txt',notes.join('\n\n')+'\n\n'+body().innerText,'text/plain'));
  button(c,'JSON',()=>save('study-studio.json',JSON.stringify({notes,references:refs,mastery:stats},null,1),'application/json'));
  c.append(el('p','Made on this device. Delete the downloads too on a shared computer.','note'))}]};

/* ---------- v6 tools: study guide, question bank, readability, timeline, citation check, better quiz ---------- */
const syl=w=>{w=w.toLowerCase().replace(/[^a-z]/g,'');if(w.length<=3)return 1;w=w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,'').replace(/^y/,'');return(w.match(/[aeiouy]{1,2}/g)||[]).length||1};
const own=d=>sentences().filter(x=>x.d===d);
Object.assign(TOOLS,{
 'Study guide':['📘',c=>{const out=[],add=(h,rows)=>{if(!rows.length)return;heading(c,h);rows.forEach(x=>{passage(c,x);out.push(x.s+' ('+x.d.name+', '+x.at+')')})};
  docs.forEach(d=>{const mine=own(d);if(mine.length<3)return;c.append(el('h4',d.name,'sec doc'));out.push(d.name);
   const key=terms(5,mine),defs=key.map(t=>mine.find(y=>new RegExp('\\b'+t+'\\b[^.]{0,30}\\b(is|are|refers to|means|ay)\\b','i').test(y.s))).filter(Boolean);
   add('Overview',best(2,mine));add('Key ideas',[...new Set(defs)].slice(0,4));
   add('Methods used',mine.filter(x=>/\b(method|design|respondents|participants|survey|interview|sample|experiment)/i.test(x.s)).slice(0,2));
   add('Findings',mine.filter(x=>/\b(found|findings?|results?|revealed|showed|concluded)\b/i.test(x.s)).slice(0,3));
   add('Limits and next steps',mine.filter(x=>/\b(limitation|gap|future (research|stud)|recommend)/i.test(x.s)).slice(0,2));
   heading(c,'Check yourself');key.slice(0,3).forEach(t=>{const q='What does '+d.name+' say about '+t+'?';c.append(el('p','• '+q));out.push(q)})});
  if(!c.querySelector('.sec')){c.append(el('p','This needs longer sentences. Check the extracted text or add a longer source.'));return}
  button(c,'Copy guide',()=>navigator.clipboard.writeText(out.join('\n\n')).then(()=>say('Guide copied.'),()=>say('Could not copy on this device.')));
  c.append(el('p','Each part is picked by keywords from your own text. Read the passages before you rely on them.','note'))}],
 'Question bank':['❓',c=>{const T=terms(9),S=sentences(),all=[];if(T.length<3){c.append(el('p','Add a longer source to make questions.'));return}
  const L=[['Remember',t=>'What is '+t+', according to your source?'],['Understand',t=>'Explain '+t+' in your own words.'],['Apply',t=>'Give an example of '+t+' from your school, home or community.'],['Analyze',t=>'What evidence in your source supports what it says about '+t+'?'],['Evaluate',t=>'How strong is the evidence about '+t+'? What is missing?'],['Create',t=>'Design a short activity or experiment that tests an idea about '+t+'.']];
  L.forEach(([lv,fn],i)=>{heading(c,lv);T.slice(i,i+3).forEach(t=>{const q=fn(t);all.push(lv+': '+q);if(i===0){const x=S.find(y=>y.s.toLowerCase().includes(t)),d=el('details');d.append(el('summary',q));if(x)passage(d,x);c.append(d)}else c.append(el('p','• '+q))})});
  button(c,'Copy questions',()=>navigator.clipboard.writeText(all.join('\n')).then(()=>say('Questions copied.'),()=>say('Could not copy on this device.')));
  c.append(el('p','Built from your key terms and arranged from remembering to creating. Edit them so they fit your lesson.','note'))}],
 'Readability':['📏',c=>{docs.forEach(d=>{const txt=d.parts.map(p=>p.text).join(' '),S=(txt.match(/[^.!?]+[.!?]+/g)||[]).filter(x=>x.trim().split(/\s+/).length>2),W=txt.match(/[A-Za-z']+/g)||[];c.append(el('b',d.name));
   if(S.length<3||W.length<50){c.append(el('p','Too little running text to measure.','note'));return}
   const sy=W.reduce((a,w)=>a+syl(w),0),asl=W.length/S.length,asw=sy/W.length,fre=206.835-1.015*asl-84.6*asw,fk=.39*asl+11.8*asw-15.59,long=W.filter(w=>syl(w)>=3).length/W.length,
    band=fre>=80?'easy, around Grades 5 to 6':fre>=60?'plain English, around Grades 8 to 9':fre>=50?'fairly difficult, around Grades 10 to 12':fre>=30?'difficult, at college level':'very difficult, at graduate level';
   c.append(el('p','Reading ease is '+Math.round(fre)+' out of 100 and the grade estimate is '+Math.max(0,fk).toFixed(1)+'. This text reads as '+band+'.'),el('p','Sentences average '+asl.toFixed(1)+' words, and '+Math.round(long*100)+'% of words have three or more syllables.'))});
  c.append(el('p','An estimate for English text from the Flesch formulas. Filipino text, tables and formulas distort it. Use it to choose a suitable level, not to judge quality.','note'))}],
 'Timeline':['🕰️',c=>{const rows=[];sentences().forEach(x=>{const y=x.s.match(/\b(1[5-9]\d\d|20[0-3]\d)\b/);if(y)rows.push({y:+y[1],x})});rows.sort((a,b)=>a.y-b.y);
  if(!rows.length){c.append(el('p','No years between 1500 and 2039 appear in the sentences.'));return}
  let last=0;rows.slice(0,30).forEach(({y,x})=>{if(y!==last){heading(c,String(y));last=y}passage(c,x)});c.append(el('p','Years are read from the text, so a year may belong to a citation instead of an event. Check each passage.','note'))}],
 'Citation check':['🔗',c=>{docs.forEach(d=>{const t=d.parts.map(p=>p.text).join('\n'),i=Math.max(t.lastIndexOf('References'),t.lastIndexOf('REFERENCES'),t.lastIndexOf('Bibliography'));c.append(el('b',d.name));
   if(i<t.length*.4){c.append(el('p','No “References” list found near the end, so citations cannot be matched.','note'));return}
   const body=t.slice(0,i),list=t.slice(i),found=new Map();for(const m of body.matchAll(/\b([A-Z][A-Za-zñ'’-]+)(?: et al\.| (?:&|and) [A-Z][A-Za-zñ'’-]+)?,? \(?(\d{4})[a-z]?\)/g))found.set(m[1]+' '+m[2],m[0]);
   const miss=[...found].filter(([k])=>{const[a,y]=k.split(' ');return!(list.includes(a)&&list.includes(y))});
   c.append(el('p',found.size+' in-text citations found. '+(found.size-miss.length)+' have a matching surname and year in the reference list.'));
   if(miss.length){c.append(el('p','Check these, which were not found in the reference list:'));miss.slice(0,20).forEach(([,v])=>c.append(el('p','• '+v)))}else if(found.size)c.append(el('p','Every citation found has a matching entry.'))});
  c.append(el('p','A keyword match on surname and year. It cannot judge format or whether a source is real, and it may flag phrases such as “Grade (2021)”.','note'))}],
 Quiz:['✅',c=>{const k=terms(30),qs=blanks(5);if(!qs.length){c.append(el('p','This needs longer sentences. Check the extracted text or add a longer source.'));return}
  let done=0,right=0;const total=qs.length,score=el('p',null,'qscore');
  qs.forEach((x,i)=>{const box=el('div',null,'qz'),out=el('p'),opts=[];let tried=false,locked=false;box.append(el('p',(i+1)+'. '+x.q));
   const near=k.filter(t=>t!==x.w&&Math.abs(t.length-x.w.length)<=4),pool=near.length>=3?near:k.filter(t=>t!==x.w);
   shuffle([x.w,...shuffle(pool).slice(0,3)]).forEach(o=>{const b=button(box,o,()=>{if(locked)return;
     if(o===x.w){locked=true;if(!tried){right++;stats.n++;stats.ok++}done++;opts.forEach(z=>z.disabled=true);b.classList.add('right');out.textContent='✓ Correct. ';out.append(el('span',x.d.name+' · '+x.at,'cite'));box.append(el('p',x.s,'note'));
      if(done===total)score.textContent='Score: '+right+' of '+total+' on the first try ('+Math.round(100*right/total)+'%). '+(right<total?'Open Mastery to see the terms you missed.':'Well done.')}
     else{if(!tried){tried=true;stats.n++;stats.miss[x.w]=(stats.miss[x.w]||0)+1}b.disabled=true;b.classList.add('wrong');out.textContent='✗ Not quite. Try another answer.'}});opts.push(b)});
   box.append(out);c.append(box)});
  c.append(score);button(c,'New quiz',()=>TOOLS.Quiz[1](card('Quiz')))}]
});
addEventListener('keydown',e=>{if(e.key==='/'&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)&&!document.activeElement.isContentEditable){e.preventDefault();$('#q').focus()}});
const groups=[
 ['Read & understand',{
  'Study guide':'Overview, key ideas, findings and self-check questions','Summary':'See six key passages','Outline':'Find document headings','Readability':'Estimate the reading level of each file','Timeline':'Order the years mentioned in your sources','Key terms':'Find important words and definitions','Mind map':'Connect ideas in a diagram','Audio review':'Listen to key passages'}],
 ['Practice & plan',{
  'Question bank':'Questions from remembering to creating','Flashcards':'Reveal missing words','Quiz':'Choose answers and get feedback','Review':'Practice cards due today','Oral exam':'Rehearse a spoken or typed answer','Study plan':'Plan tasks up to your exam','Mastery':'Check progress and missed terms'}],
 ['Research & compare',{
  'RRL matrix':'Compare methods, findings and gaps','Compare':'Compare terms across two files','Similarity':'Find wording shared by two files','Contradictions':'Inspect possible conflicting claims','Theories':'Locate named models and theories','Framework':'Draw relationships between variables','Quality check':'Check for research paper sections','Citation check':'Match in-text citations to the reference list'}],
 ['Organize & share',{
  'Notes':'Read saved passages','References':'Build a bibliography','Export':'Download your study work'}]
];
for(const [title,items] of groups){
 const section=el('section');
 section.append(el('h3',title));
 for(const [name,description] of Object.entries(items)){
  const [icon,fn]=TOOLS[name];
  const b=button(section,name,()=>{
   if(!docs.length&&!['Notes','Export','References','Mastery','Framework'].includes(name)){
    say('Add a source before using '+name+'.');$('#drop').focus();return
   }
   const result=card(name);
   if(['Oral exam','Audio review'].includes(name)&&!sentences().length){
    result.append(el('p','Add a passage with complete sentences to practice this activity.'));
    return;
   }
   fn(result);
   if(result.children.length===1 && ['Summary','Key terms','Flashcards','Quiz'].includes(name))
    result.append(el('p','This needs longer sentences. Check the extracted text or add a longer source.'));
   result.scrollIntoView({block:'nearest'});
  });
  const symbol=el('span',icon);symbol.setAttribute('aria-hidden','true');
  b.prepend(symbol);b.append(el('small',description));
 }
 $('#tools').append(section);
}
function filterTools(){
 const query=$('#toolSearch').value.trim().toLowerCase();
 for(const section of $('#tools').children){
  for(const b of section.querySelectorAll('button'))b.hidden=!b.textContent.toLowerCase().includes(query);
  section.hidden=!section.querySelector('button:not([hidden])');
 }
 $('#noTools').hidden=!!$('#tools button:not([hidden])');
};
$('#toolSearch').oninput=filterTools;

/* ---------- optional personal workspace: encrypted with your passphrase, stored on this device ---------- */
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('sn_studio',1);r.onupgradeneeded=()=>r.result.createObjectStore('ws');r.onsuccess=()=>ok(r.result);r.onerror=no});
const tx=async(m,fn)=>{const d=await idb();return new Promise((ok,no)=>{const t=d.transaction('ws',m),r=fn(t.objectStore('ws'));t.oncomplete=()=>ok(r.result);t.onerror=no})};
const key=async(pw,salt)=>crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const ws=()=>$('#ws');
async function saveWs(){const pw=$('#pw').value;if(pw.length<8){say('Use a passphrase of at least 8 characters. It cannot be recovered.');return}
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),data={notes,refs,stats,deck:deck.map(k=>({...k,d:{name:k.d.name}})),docs:$('#keepdocs').checked?docs:[]};
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(pw,salt),new TextEncoder().encode(JSON.stringify(data)));await tx('readwrite',s=>s.put({salt,iv,ct},'main'));say('Saved, encrypted, on this device.')}
async function loadWs(){if(!$('#pw').value){say('Enter your passphrase to open the saved workspace.');return}const generation=sessionGeneration;try{const r=await tx('readonly',s=>s.get('main'));if(!r){say('Nothing saved.');return}const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},await key($('#pw').value,r.salt),r.ct),d=JSON.parse(new TextDecoder().decode(p));
 if(generation!==sessionGeneration)return;
 notes=d.notes;refs=d.refs;stats=d.stats;deck=d.deck;docs=d.docs||[];list();deck=d.deck||[];say('Workspace loaded.')}catch{say('Wrong passphrase, or the data is damaged.')}}
if(!window.crypto?.subtle||!window.indexedDB)document.querySelectorAll('#personal button,#personal input').forEach(i=>i.disabled=true);
$('#psave').onclick=saveWs;$('#pload').onclick=loadWs;$('#perase').onclick=async()=>{await tx('readwrite',s=>s.delete('main'));say('Saved workspace erased.')};
/* ---------- timer and privacy ---------- */
let left=1500,tick;$('#timer').onclick=()=>{if(tick){clearInterval(tick);tick=0}else tick=setInterval(()=>{if(--left<=0){clearInterval(tick);tick=0;left=1500;say('Focus session done. Take a 5 minute break.')}show()},1000);show()};
const show=()=>$('#timer').textContent=(tick?'❚❚ ':'▶ ')+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
function wipe(msg){sessionGeneration++;reading=false;$('#toolSearch').value='';filterTools();pdfTask?.destroy();pdfTask=null;for(const id of ['pw','kOA','kCORE','file'])$('#'+id).value='';ocrWorker?.terminate();ocrWorker=null;docs=[];notes=[];refs=[];deck=[];stats={n:0,ok:0,miss:{}};idx=null;lastQ='';list();$('#chat').textContent='';$('#q').value='';window.speechSynthesis?.cancel();say(msg)}
$('#wipe').onclick=()=>wipe('Session deleted from this tab.');
let idle;const rest=()=>{clearTimeout(idle);idle=setTimeout(()=>wipe('Session cleared after 20 idle minutes.'),12e5)};['pointerdown','keydown'].forEach(e=>addEventListener(e,rest));rest();
addEventListener('pagehide',()=>wipe(''));
