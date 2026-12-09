import {MAX_PDF_BYTES,MAX_PAGES,MAX_CHARS,safeHttps,permittedPdf,findEvidence,quoteCitation,evidenceReport} from './scholi-rrl-core.mjs';
const $=id=>document.getElementById(id), el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
let sources=[],selected=[],seq=0,epoch=0,nextEvidence=0,active=0,draftText='',revision=0;
const status=t=>$('status').textContent=t;
function link(url,label){const a=el('a',label);a.href=safeHttps(url)||'#';a.target='_blank';a.rel='noopener noreferrer';return a;}
function button(label,fn){const b=el('button',label);b.type='button';b.onclick=fn;return b;}
async function api(body){const res=await fetch('/api/research/rrl-evidence',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});const j=await res.json();if(!res.ok||!j.ok)throw new Error(j.error||'Request failed');return j;}
async function download(url){
  const res=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
  if(!res.ok||!res.body)throw Error('PDF unavailable');
  if(Number(res.headers.get('content-length'))>MAX_PDF_BYTES)throw Error('PDF exceeds 5 MB');
  const reader=res.body.getReader(),chunks=[];let bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>MAX_PDF_BYTES)throw Error('PDF exceeds 5 MB');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function readPDF(data){
  if(data.length>MAX_PDF_BYTES||new TextDecoder().decode(data.slice(0,5))!=='%PDF-')throw Error('Choose a readable PDF no larger than 5 MB.');
  const pdfjs=await import('/vendor/pdfjs/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.mjs';
  const task=pdfjs.getDocument({data,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,enableXfa:false,cMapUrl:'/vendor/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/vendor/pdfjs/standard_fonts/',wasmUrl:'/vendor/pdfjs/wasm/'});
  try{
    const doc=await task.promise,labels=await doc.getPageLabels().catch(()=>null),pages=[];let total=0;
    for(let i=1;i<=Math.min(doc.numPages,MAX_PAGES)&&total<MAX_CHARS;i++){
      const page=await doc.getPage(i),content=await page.getTextContent();
      const text=content.items.map(x=>typeof x.str==='string'?x.str+(x.hasEOL?'\n':' '):'').join('').slice(0,MAX_CHARS-total);
      total+=text.length;pages.push({page:i,label:labels?.[i-1]||null,text});page.cleanup();
    }
    return {pages,truncated:doc.numPages>pages.length||total>=MAX_CHARS};
  }finally{await task.destroy().catch(()=>{});}
}
function invalidate(){revision++;draftText='';$('draft-out').replaceChildren();$('copy').disabled=true;$('draft-status').textContent='';}
function updateButtons(){ $('export').disabled=!selected.length;$('draft').disabled=!selected.length||!$('consent').checked||selected.some(x=>!x.note.trim()||!x.confirmedPage.trim()||!x.identityConfirmed); }
function drawSelected(){
  const box=$('evidence');box.replaceChildren();
  if(!selected.length)box.append(el('p','No selected evidence.'));
  for(const e of selected){
    const card=el('article');card.className='rrl-card';card.append(el('h3',e.id+' · '+e.source.title),el('blockquote',e.quote),el('p','Physical PDF page '+e.pdfPage+(e.pageLabel?' · document label '+e.pageLabel:'')+' · verify against original'));
    const cite=el('p',quoteCitation(e.source,e));card.append(cite);
    const verified=el('input');verified.type='checkbox';verified.checked=e.identityConfirmed;const v=el('label',' I checked the PDF matches the citation and quotation.');v.prepend(verified);verified.onchange=()=>{e.identityConfirmed=verified.checked;invalidate();updateButtons();};card.append(v);
    const page=el('input');page.value=e.confirmedPage;page.maxLength=20;page.placeholder='Printed page (as shown in paper)';const pl=el('label','Confirmed printed page');pl.append(page);page.oninput=()=>{e.confirmedPage=page.value;cite.textContent=quoteCitation(e.source,e);invalidate();updateButtons();};card.append(pl);
    const note=el('textarea');note.rows=3;note.maxLength=800;note.placeholder='How does this evidence support or challenge your topic?';note.value=e.note;note.oninput=()=>{e.note=note.value;invalidate();updateButtons();};const nl=el('label','Your interpretation');nl.append(note);card.append(nl);
    if(safeHttps(e.source.url))card.append(link(e.source.url,'Original publication'));if(permittedPdf(e.source)){const u=new URL(permittedPdf(e.source));u.hash='page='+e.pdfPage;card.append(el('span',' · '),link(u.href,'Open PDF page '+e.pdfPage));}
    card.append(el('p',e.source.apa7||'Reference incomplete — verify metadata before use.'),button('Remove',()=>{selected=selected.filter(x=>x!==e);invalidate();drawSelected();}));box.append(card);
  }
  updateButtons();
}
async function extract(source,dataPromise,out,btn,token){
  if(active>=2){out.textContent='Wait for the current PDF scans to finish.';return;}
  active++;btn.disabled=true;out.textContent='Extracting text locally…';
  try{
    const result=await readPDF(await dataPromise());if(token!==epoch)return;
    const evidence=findEvidence(result.pages,$('topic').value,1);out.replaceChildren();
    out.append(el('p',result.truncated?'Scan is partial (page or character limit reached).':'Scanned '+result.pages.length+' PDF pages.'));
    if(!evidence.length)out.append(el('p','No matching text found. Try more specific keywords or a text-based PDF. Scanned image PDFs require OCR elsewhere.'));
    for(const e of evidence){const item=el('div');item.append(el('blockquote',e.quote),el('p','PDF page '+e.pdfPage+(e.pageLabel?' · label '+e.pageLabel:'')+' · '+e.matched.join(', ')+(e.excerpt?' · sentence excerpt':'')));
      item.append(button('Select this passage',()=>{if(token!==epoch)return;if(selected.length>=8&&!selected.some(x=>x.source.id===source.id)){status('Up to eight sources per draft.');return;}selected=selected.filter(x=>x.source.id!==source.id);selected.push({...e,id:'E'+(++nextEvidence),source,note:'',confirmedPage:'',identityConfirmed:false});invalidate();drawSelected();}));out.append(item);}
  }catch{if(token===epoch)out.textContent='PDF could not be accessed or parsed. Open the source, download an authorized text-based PDF and select it locally (5 MB limit).';}
  finally{active--;btn.disabled=false;}
}
function drawSource(source,auto=false,token=epoch){
  const card=el('article');card.className='rrl-card';card.append(el('h3',source.title),el('p',source.apa7||'Reference metadata incomplete'),el('p',source.provider+' · '+(source.license||'reuse license unverified')));
  if(safeHttps(source.url))card.append(link(source.url,'Open original source'));
  if(safeHttps(source.oaUrl))card.append(el('span',' · '),link(source.oaUrl,'Open-access location'));
  const out=el('div');const file=el('input');file.type='file';file.accept='.pdf,application/pdf';const label=el('label','Load an authorized PDF for this source');label.append(file);card.append(label,out);
  file.onchange=()=>{const f=file.files[0];if(!f||!$('topic').value.trim()){out.textContent='Enter a research topic and choose a PDF.';return;}extract(source,async()=>{if(f.size>MAX_PDF_BYTES)throw Error('Too large');return new Uint8Array(await f.arrayBuffer());},out,file,token);};
  const url=permittedPdf(source);
  if(url){const b=button('Scan open PDF',()=>extract(source,()=>download(url),out,b,token));card.append(b);if(auto) b.click();}
  else out.textContent='No automatically retrievable, permissively licensed PDF identified. Use an authorized copy; page citations require full text.';
  $('sources').append(card);
}
$('rrl-search').onsubmit=async e=>{
  e.preventDefault();const topic=$('topic').value.trim();if(topic.length<3)return;
  if(selected.length){status('Export or clear existing evidence before starting a new search.');return;}
  const token=++epoch;$('search-btn').disabled=true;$('sources').replaceChildren();sources=[];invalidate();status('Searching scholarly indexes…');
  try{const j=await api({action:'search',topic});if(token!==epoch)return;sources=j.sources;status(sources.length+' metadata records found. Automatically scanning up to two eligible open PDFs. '+(j.failed.length?'Unavailable: '+j.failed.join(', '):''));let n=0;for(const s of sources){const auto=!!permittedPdf(s)&&n<2;if(auto)n++;drawSource(s,auto,token);}}catch(e){if(token===epoch)status(e.message);}finally{$('search-btn').disabled=false;}
};
$('manual').onsubmit=e=>{e.preventDefault();const doi=$('manual-doi').value.trim().replace(/^https?:\/\/doi\.org\//i,'');if(doi&&!/^10\.\d{4,9}\/\S+$/.test(doi)){status('Enter a valid DOI or leave it blank.');return;}const url=safeHttps($('manual-url').value);if($('manual-url').value&&!url){status('Use an HTTPS source URL.');return;}if(sources.length>=20){status('Source limit reached.');return;}const s={id:'M'+(++seq),title:$('manual-title').value.trim(),authors:[{family:$('manual-author').value.trim()}],year:$('manual-year').value||null,doi,url:doi?'https://doi.org/'+doi:url,apa7:$('manual-apa').value.trim(),provider:'User-supplied metadata (unverified)'};sources.push(s);drawSource(s);status('Source added. Confirm the metadata against the paper.');};
$('consent').onchange=()=>{invalidate();updateButtons();};
$('clear').onclick=()=>{epoch++;sources=[];selected=[];$('sources').replaceChildren();$('consent').checked=false;invalidate();drawSelected();status('Local evidence cleared.');};
$('export').onclick=()=>{const u=URL.createObjectURL(new Blob([evidenceReport($('topic').value,selected)],{type:'text/plain;charset=utf-8'}));const a=el('a');a.href=u;a.download='scholi-rrl-evidence.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
$('draft').onclick=async()=>{const snapshot=selected.map(e=>({...e})),token=epoch,rev=revision;updateButtons();$('draft').disabled=true;$('draft-status').textContent='Preparing a review draft…';
  try{const j=await api({action:'draft',topic:$('topic').value,consent:$('consent').checked,evidence:snapshot.map(({id,quote,note})=>({id,quote,note}))});if(token!==epoch||rev!==revision||JSON.stringify(snapshot)!==JSON.stringify(selected)||!$('consent').checked)return;
    $('draft-out').replaceChildren();draftText='AI-assisted working draft — verify every claim\n\n';
    for(const p of j.paragraphs){const cites=p.evidence.map(id=>snapshot.find(e=>e.id===id)).filter(Boolean);const text=p.text+' '+cites.map(e=>quoteCitation(e.source,e)).join(' ');$('draft-out').append(el('p',text),el('small','Evidence: '+p.evidence.join(', ')));draftText+=text+'\n\n';}
    const refs=[...new Set(snapshot.map(e=>e.source.apa7||e.source.title+' [reference incomplete]'))].sort();draftText+='References (verify before use)\n'+refs.join('\n');$('draft-out').append(el('h3','References'));for(const ref of refs)$('draft-out').append(el('p',ref));$('draft-out').append(el('p',j.notice));$('draft-status').textContent='Draft ready for your review.';$('copy').disabled=false;
  }catch(e){$('draft-status').textContent=e.message;}finally{updateButtons();}
};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(draftText);$('draft-status').textContent='Copied working draft.';}catch{$('draft-status').textContent='Clipboard unavailable. Select the draft text manually.';}};
$('topic').oninput=invalidate;drawSelected();
