import {createReader} from './study-reader.mjs';
import {MAX_BYTES} from './scholi-document-core.mjs';
import {searchIndex} from './study-search.mjs';
import {noteGroups,relations,studyCards,explainCard} from './study-practice.mjs';
'use strict';
const $=s=>document.querySelector(s),el=(t,x,c)=>{const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n};
let docs=[],notes=[],sessionGeneration=0;document.addEventListener('visibilitychange',()=>document.body.classList.toggle('paused',document.hidden));
const say=t=>$('#status').textContent=t, mode=()=>$('input[name=mode]:checked').value;
const STOP=new Set('the and for that with this from are was were has have had not but they their its can will also which these those into than then such been being more most may about between our your other some each used using study ang mga ito para nang kung'.split(' '));
const words=t=>(t.toLowerCase().match(/[a-zñ]{3,}/g)||[]).filter(w=>!STOP.has(w));
const sentences=()=>docs.flatMap(d=>d.parts.flatMap(p=>(p.text.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[]).map(s=>({s:s.trim(),d,at:p.at})).filter(x=>x.s.length>18&&x.s.length<400)));
const freq=list=>{const f=Object.create(null);list.forEach(x=>words(x.s).forEach(w=>f[w]=(f[w]||0)+1));return f};
const terms=(n,list=sentences())=>Object.entries(freq(list)).sort((a,b)=>b[1]-a[1]).slice(0,n).map(e=>e[0]);
const best=(n,list=sentences())=>{const f=freq(list);return list.map((x,i)=>({...x,i,v:words(x.s).reduce((a,w)=>a+f[w],0)/Math.sqrt(words(x.s).length||1)})).sort((a,b)=>b.v-a.v).slice(0,n).sort((a,b)=>a.i-b.i)};

/* ---------- reading files, all in this tab ---------- */
let reader,reading=false;
const jobsInTab=new Set();
let network=new AbortController();
const urls=new Set();
function temporaryURL(blob){
 const url=URL.createObjectURL(blob);
 urls.add(url);
 setTimeout(()=>{urls.delete(url);URL.revokeObjectURL(url)},30000);
 return url;
}
function resetResults(){
 network.abort();network=new AbortController();
 for(const job of jobsInTab)job.terminate();
 jobsInTab.clear();
 for(const url of urls)URL.revokeObjectURL(url);urls.clear();
 window.speechSynthesis?.cancel();
 $('#chat').replaceChildren();$('#q').value='';
}
async function addFiles(files){
 if(mode()==='external')return;
 if(reading){say('Please wait for the current file to finish.');return}
 const generation=sessionGeneration,results=[];
 reading=true;
 try{
  for(const f of [...files]){
   if(generation!==sessionGeneration)return;
   if(docs.length>=8||f.size>MAX_BYTES){results.push(f.name+' exceeds the limit of 8 files or 20 MB each.');continue}
   const current=reader=createReader();
   say('Reading '+f.name+'…');
   try{
    const {parts,...report}=await current.read(f,$('#ocr').checked,message=>{
     if(sessionGeneration===generation)say(message);
    });
    if(generation!==sessionGeneration)return;
    if(!parts.some(p=>p.text.trim())){
     results.push(f.name+' — '+(report.summary||'No readable text.')+' Try a clearer copy.');continue
    }
    docs.push({name:f.name,parts,...report});
    results.push(f.name+' added.');list();
   }catch(err){
    results.push(f.name+' — '+(err?.name==='PasswordException'?'Unlock this PDF before adding it.':'Could not open this file. Check the format and try a fresh copy.'));
   }finally{current.close();if(reader===current)reader=null}
  }
  if(generation===sessionGeneration)say(results.join(' '));
 }finally{
  if(generation===sessionGeneration){reading=false}
 }
}
function list(){
 idx=null;deck=[];$('#sources').replaceChildren();
 docs.forEach((d,i)=>{
  const li=el('li'),row=el('div',null,'source-row'),b=el('button','×');
  b.setAttribute('aria-label','Remove '+d.name);
  b.onclick=()=>{docs.splice(i,1);resetResults();stats={n:0,ok:0,miss:{}};list();
   say('Source and practice results removed. Saved notes remain until deleted with the session.')};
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
function passage(c,x){const p=el('p',x.s+' ');p.append(el('span',x.d.name+' · '+x.at+(/OCR/.test(x.at)?' · machine-read, check':''),'cite'));c.append(p);
 if(x.context?.length){
  const detail=el('details');detail.append(el('summary','Surrounding passages'));
  for(const y of x.context)detail.append(el('p',y.at+' · '+y.s));
  c.append(detail);
 }
 button(c,'Save note',()=>{notes.push(x.s+' ('+x.d.name+', '+x.at+')');say('Saved to notes.')});
 if(mode()==='combined')button(c,'Explain with AI',()=>consent(x.s))}
function consent(text){const ask=((stats.n&&stats.ok/stats.n<.7?'Use short steps and a concrete example. ':'Connect the idea to a related concept. ')+'Explain for a '+$('#level').value+' learner in '+$('#lang').value+': '+text).slice(0,500);
 const c=card('Send this text to the AI?',true);c.append(el('p',ask),el('p','This leaves your device, goes to the school’s AI provider and may be saved without your name.','note'));
 button(c,'Send',async e=>{e.target.disabled=true;try{const r=await fetch('/api/ask',{signal:network.signal,method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:ask}],audience:'learner'})}),j=await r.json();c.append(el('p',j.reply||j.error||'No answer.'),el('span','AI explanation · check it against your source','cite'))}catch{c.append(el('p','The AI did not respond.'))}});
 button(c,'Cancel',()=>c.remove())}

/* ---------- retrieval: BM25 over passages, answers are the stored text itself ---------- */
const stem=w=>w.replace(/(ing|ed|es|s)$/,'');let idx=null,refs=[],stats={n:0,ok:0,miss:{}},deck=[];
const chunks=()=>docs.flatMap(d=>d.parts.flatMap(p=>{const out=[];let t=p.text.trim();while(t.length>700){let i=t.lastIndexOf('. ',700);if(i<200)i=700;out.push(t.slice(0,i+1));t=t.slice(i+1).trim()}if(t)out.push(t);return out.map(s=>({s,d,at:p.at}))}));
function bm25(q){
 if(!idx){
  const rows=chunks();
  idx=searchIndex(rows.map((x,i)=>({...x,text:x.s,context:[rows[i-1],rows[i+1]].filter(y=>y?.d===x.d)})));
 }
 const hits=idx(q,4);
 return {hits,weak:!hits.length||hits[0].cover<.5};
}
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
async function external(q){const kw=words(clean(q)).slice(0,6).join(' ');if(!kw)return;const c=card('External scholarly records',true);
 if(!$('#allowExt').checked){c.append(el('p','External search is off. Tick “Allow keyword search” to send only: '+kw));return}
 const term=kw+($('#ph').checked?' Philippines':'');c.append(el('p','Sent to open indexes: “'+term+'”. Nothing from your files.','note'));const e=encodeURIComponent(term);
 const get=(u,h)=>fetch(u,{signal:AbortSignal.any([network.signal,AbortSignal.timeout(9000)]),referrerPolicy:'no-referrer',headers:h}).then(r=>r.ok?r.json():Promise.reject()),nm=n=>{const p=n.trim().split(/\s+/);return p.length>1?p.at(-1)+', '+p.slice(0,-1).map(x=>x[0].toUpperCase()+'.').join(' '):n};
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
 const seen=new Set();let n=0;res.flatMap(r=>r.value||[]).forEach(r=>{const key=(r.doi||r.url||'').toLowerCase();if(!r.title||!/^https:/.test(r.url)||seen.has(key))return;seen.add(key);n++;
  const p=el('p'),a=el('a',r.title);a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';p.append(a,' ',el('span',(/Philippin/i.test(r.title+r.journal)?'Philippine-related · ':'International · ')+'metadata only · '+r.src,'cite'));c.append(p);
  button(c,'Cite',()=>{refs.push(r);say('Added to References.')})});if(!n)c.append(el('p','No results.'));
 const ph=el('p','Philippine databases with their own search (open them directly): ','note');[['HERDIN','https://herdin.ph'],['Philippine E-Journals','https://ejournals.ph'],['PhilJOL','https://philjol.info']].forEach(([t,u])=>{const a=el('a',t);a.href=u;a.target='_blank';a.rel='noopener noreferrer';ph.append(a,' ')});c.append(ph)}
$('#ask').onsubmit=e=>{e.preventDefault();const q=$('#q').value.trim();if(!q)return;const m=mode();
 if(m!=='external'){const {hits,weak}=bm25(q),c=card('From your documents: '+q);if(!docs.length)c.append(el('p','Add a source first.'));else{if(!hits.length)c.append(el('p','No passage in your documents matches these words.'));else if(weak)c.append(el('p','The evidence may be insufficient. These are the closest passages.','note'));hits.forEach(x=>passage(c,x))}}
 if(m!=='private')external(q);$('#q').value=''};

function work(task,list,c){return new Promise(ok=>{const w=new Worker('/study-worker.js');jobsInTab.add(w);const st=el('p','Working in the background…','note'),b=button(c,'Cancel',()=>{jobsInTab.delete(w);w.terminate();st.textContent='Cancelled.';b.remove()});c.append(st);
 w.onmessage=e=>{jobsInTab.delete(w);w.terminate();b.remove();st.remove();ok(e.data)};w.onerror=()=>{jobsInTab.delete(w);w.terminate();b.remove();st.textContent='This could not run in the background on this device.'};w.postMessage({task,list})})}
/* ---------- studio tools, built on this device ---------- */
const shuffle=a=>a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]);
function grouped(){
 const rows=new Map(docs.map(d=>[d,[]]));
 for(const x of sentences())rows.get(x.d).push(x);
 return rows;
}
const blanks=n=>studyCards([...grouped().values()].map(rows=>best(30,rows)),n,words);
function smartNotes(c){
 for(const [d,rows] of grouped()){
  c.append(el('h4',d.name));
  if(!rows.length)c.append(el('p','No complete passages found.'));
  for(const [heading,items] of noteGroups(rows)){
   c.append(el('strong',heading));items.forEach(x=>passage(c,x));
  }
 }
}
function tutor(c){
 const cards=blanks(8);
 if(!cards.length){c.append(el('p','Add longer passages to begin.'));return}
 const practice=el('div');c.append(practice);
 let i=0;
 function next(){
  const x=cards[i++];
  const guided=stats.n?stats.ok/stats.n<.7:$('#level').value==='Grade school';
  practice.replaceChildren(el('b',guided?'Guided practice':'Independent practice'),el('p',x.q));
  const answer=el('input');answer.setAttribute('aria-label','Missing term');practice.append(answer);
  const hint=()=>practice.append(el('p','Starts with '+x.w[0]+' · '+x.w.length+' letters · '+x.d.name+' · '+x.at));
  if(guided)hint();else button(practice,'Hint',e=>{e.target.disabled=true;hint()});
  button(practice,'Check term',e=>{
   if(!answer.value.trim())return;
   answer.disabled=e.target.disabled=true;
   const correct=answer.value.trim().toLowerCase()===x.w;
   stats.n++;if(correct)stats.ok++;else stats.miss[x.w]=(stats.miss[x.w]||0)+1;
   practice.append(el('p',correct?'Correct. Explain how the term connects to the main idea.':'The missing term is “'+x.w+'”. Read the full sentence, then restate it in your own words.'));
   practice.append(el('p',explainCard(x,!correct||guided)));
   passage(practice,x);
   const context=sentences().find(y=>y.d===x.d&&y.s!==x.s&&words(y.s).includes(x.w));
   if(!correct&&context){practice.append(el('b','Another example from this source'));passage(practice,context)}
   if(i<cards.length)button(practice,'Next term',next);
  });
 }
 next();
}
function synthesis(c){
 const rows=grouped(),topics=new Map();
 for(const [d,items] of rows){
  for(const term of terms(25,items)){
   if(!topics.has(term))topics.set(term,[]);
   topics.get(term).push(items.find(x=>words(x.s).includes(term)));
  }
 }
 const themes=[...topics].filter(([,items])=>items.length>1).sort((a,b)=>b[1].length-a[1].length).slice(0,3);
 if(!themes.length)c.append(el('p','No shared main terms found.'));
 for(const [topic,items] of themes){
  c.append(el('h4',topic+' · '+items.length+' sources'),el('p','Compare how each source uses this term. Shared wording alone cannot establish agreement.'));
  const contexts=items.map(x=>new Set(words(x.s).filter(t=>t!==topic)));
  const shared=[...contexts[0]].filter(t=>contexts.every(set=>set.has(t)));
  if(shared.length)c.append(el('p','Each excerpt also mentions '+shared.slice(0,4).join(', ')+'.'));
  items.forEach((x,i)=>{
   const distinct=[...contexts[i]].filter(t=>contexts.every((set,j)=>i===j||!set.has(t)));
   if(distinct.length)c.append(el('strong',x.d.name+' adds '+distinct.slice(0,3).join(', ')));
   passage(c,x);
  });
 }
}
const find=(d,re)=>sentences().filter(x=>x.d===d&&re.test(x.s)).slice(0,2).map(x=>x.s+' ('+x.at+')').join(' ')||'Not found';
function table(c,rows){const t=el('table');rows.forEach((r,i)=>{const tr=el('tr');r.forEach(v=>{const d=el(i?'td':'th',v);if(i)d.contentEditable='true';tr.append(d)});t.append(tr)});c.append(t)}
const TOOLS={
 'Smart Study Notes':['📝',smartNotes],
 'Personal Tutor':['🎓',tutor],
 'Summary':['🧾',c=>best(6).forEach(x=>passage(c,x))],
 'Key terms':['🔑',c=>terms(10).forEach(t=>{const all=sentences(),x=all.find(y=>new RegExp('\\b'+t+'\\b[^.]{0,30}\\b(is|are|refers to|means|ay)\\b','i').test(y.s))||all.find(y=>y.s.toLowerCase().includes(t));if(x){c.append(el('b',t));passage(c,x)}})],
 'Mind map':['🧠',c=>{const T=terms(8),W=640,H=420,NS='http://www.w3.org/2000/svg',mk=(t,at)=>{const n=document.createElementNS(NS,t);Object.entries(at).forEach(([k,v])=>n.setAttribute(k,v));return n},
  nodes=[{t:docs.map(d=>d.name).join(' + ').slice(0,28),x:W/2,y:H/2,root:1},...T.map((t,i)=>({t,x:W/2+230*Math.cos(i*6.283/T.length),y:H/2+160*Math.sin(i*6.283/T.length)}))],edges=[];
  const S=sentences();const links=relations(S);
  if(links.length)c.append(el('h4','Relationships stated in the text'));
  for(const x of links)c.append(el('p',x.label+' · '+x.d.name+' · '+x.at));
  nodes.forEach((a,i)=>{if(!i)return;edges.push({a:0,b:i,k:'structure'});nodes.forEach((b2,j)=>{if(j>i&&S.filter(x=>x.s.toLowerCase().includes(a.t)&&x.s.toLowerCase().includes(b2.t)).length>=1)edges.push({a:i,b:j,k:'text'})})});
  const svg=mk('svg',{viewBox:'0 0 '+W+' '+H,width:'100%'});svg.style.cssText='touch-action:none;background:#f8faff;border-radius:12px';c.append(svg);const info=el('div');
  let drag=null,moved=0;const pt=svg.createSVGPoint();svg.onpointermove=m=>{if(!drag)return;pt.x=m.clientX;pt.y=m.clientY;const q=pt.matrixTransform(svg.getScreenCTM().inverse());if(Math.abs(q.x-drag.x)+Math.abs(q.y-drag.y)>3)moved=1;drag.x=q.x;drag.y=q.y;draw()};
  svg.onpointerup=()=>{const n=drag;drag=null;if(n&&!moved&&!n.root){info.textContent='';const x=S.find(y=>y.s.toLowerCase().includes(n.t.toLowerCase()));if(x){info.append(el('b',n.t));passage(info,x)}}};
  const draw=()=>{svg.textContent='';edges.forEach((e,i)=>{const l=mk('line',{x1:nodes[e.a].x,y1:nodes[e.a].y,x2:nodes[e.b].x,y2:nodes[e.b].y,stroke:e.k==='user'?'#6d4ae8':'#0f9d8c','stroke-width':e.k==='structure'?1:2,'stroke-dasharray':e.k==='user'?'6 4':e.k==='structure'?'2 4':''});if(e.k==='user')l.onclick=()=>{edges.splice(i,1);draw()};svg.append(l)});
   nodes.forEach((n,i)=>{const g=mk('g',{style:'cursor:grab'}),w=Math.max(70,n.t.length*7+16);g.append(mk('rect',{x:n.x-w/2,y:n.y-16,width:w,height:32,rx:16,fill:n.root?'#0b1530':'#fff',stroke:'#0f9d8c','stroke-width':2}));const t=mk('text',{x:n.x,y:n.y+4,'text-anchor':'middle','font-size':12,fill:n.root?'#fff':'#10182f'});t.textContent=n.t;g.append(t);
    g.onpointerdown=ev=>{drag=n;moved=0;svg.setPointerCapture(ev.pointerId)};g.ondblclick=()=>{const v=prompt('Rename this node',n.t);if(v){n.t=v.slice(0,30);draw()}};svg.append(g)})};draw();
  const sa=el('select'),sb=el('select');sa.setAttribute('aria-label','From');sb.setAttribute('aria-label','To');nodes.forEach((n,i)=>{sa.add(new Option(n.t,i));sb.add(new Option(n.t,i))});
  button(c,'Add proposed link',()=>{if(sa.value!==sb.value){edges.push({a:+sa.value,b:+sb.value,k:'user'});draw()}});c.append(sa,sb);
  button(c,'Download SVG',()=>{const a=el('a');a.href=temporaryURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));a.download='concept-map.svg';a.click()});
  button(c,'Download PNG',()=>{const im=new Image();im.onload=()=>{const cv=el('canvas');cv.width=W*2;cv.height=H*2;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(im,0,0,cv.width,cv.height);cv.toBlob(b=>{const a=el('a');a.href=temporaryURL(b);a.download='concept-map.png';a.click()})};im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))});
  c.append(info,el('p','Drag nodes, double-click to rename, click one to see its source. Teal lines: terms that share a sentence. Dotted: layout only. Purple dashed: your proposed links (click one to remove).','note'))}],
 'Flashcards':['🃏',c=>blanks(8).forEach(x=>{const d=el('details');d.append(el('summary',x.q),el('b',x.w),el('span',' '+x.d.name+' · '+x.at,'cite'),el('p',x.s));c.append(d)})],
 'Quiz':['✅',c=>{
  const k=terms(30),rows=sentences();
  blanks(5).forEach((x,i)=>{
   c.append(el('p',(i+1)+'. '+x.q));
   const choices=el('div'),out=el('p');out.setAttribute('role','status');
   const options=shuffle([x.w,...shuffle(k.filter(t=>t!==x.w)).slice(0,3)]);
   for(const o of options)button(choices,o,()=>{
    for(const b of choices.children)b.disabled=true;
    stats.n++;
    if(o===x.w)stats.ok++;else stats.miss[x.w]=(stats.miss[x.w]||0)+1;
    const context=rows.find(y=>y.d===x.d&&y.s!==x.s&&words(y.s).includes(x.w));
    out.textContent=(o===x.w?'Correct. ':'The missing term is “'+x.w+'”. ')+
     explainCard(x,o!==x.w)+' '+x.s+' ('+x.d.name+' · '+x.at+')';
    if(context)out.append(el('p','Related example · '+context.at+' · '+context.s));
   });
   c.append(choices,out);
  });
 }],
 'RRL matrix':['📊',c=>{table(c,[['Source','Method','Findings','Gaps and limits'],...docs.map(d=>[d.name,find(d,/\b(method|design|respondents|participants|survey|interview|sample)/i),find(d,/\b(found|findings|results?|revealed|showed|concluded)/i),find(d,/\b(limitation|gap|future (research|stud)|recommend)/i)])]);c.append(el('p','Picked by keywords. Cells are editable; verify each one.','note'))}],
 'Compare':['⚖️',c=>{if(docs.length<2){c.append(el('p','Add at least two sources.'));return}synthesis(c);const sets=[...grouped().values()].map(rows=>terms(25,rows));table(c,[['Source','Shared themes','Only here'],...docs.map((d,i)=>{const other=new Set(sets.filter((_,j)=>j!==i).flat());return[d.name,sets[i].filter(t=>other.has(t)).slice(0,8).join(', '),sets[i].filter(t=>!other.has(t)).slice(0,8).join(', ')]})])}],
 'Audio review':['🎧',c=>{const text=best(8).map(x=>x.s).join(' ');c.append(el('p','Reads key passages with your device voice. Choose a natural, neutral or child-like voice.'));if(mode()==='combined'&&window.ScholiVoice){c.append(ScholiVoice.control({getText:()=>text,className:'ss-voice'}));return}button(c,'▶ Play',()=>{speechSynthesis.cancel();const v=speechSynthesis.getVoices().find(v=>v.localService&&/^(en|fil)/i.test(v.lang));if(!v){say('No on-device voice available.');return}text.match(/[^.!?]+[.!?]*/g).forEach(s=>{const u=new SpeechSynthesisUtterance(s);u.voice=v;speechSynthesis.speak(u)})});button(c,'■ Stop',()=>speechSynthesis.cancel())}],
 'Review':['🔁',c=>{if(!deck.length)deck=blanks(12).map(x=>({...x,ef:2.5,n:0,iv:0,due:0}));const due=deck.filter(k=>k.due<=0).sort(()=>Math.random()-.5);
  if(!deck.length){c.append(el('p','Not enough text to make cards.'));return}
  if(!due.length){c.append(el('p','Nothing due. '+deck.length+' cards scheduled in this session.'));return}const k=due[0],d=el('details');d.append(el('summary',k.q),el('b',k.w),el('span',' '+k.d.name+' · '+k.at,'cite'));c.append(d);
  [['Again',0],['Hard',3],['Good',4],['Easy',5]].forEach(([t,q])=>button(c,t,()=>{if(q<3){k.n=0;k.iv=1;stats.miss[k.w]=(stats.miss[k.w]||0)+1}else{k.iv=k.n===0?1:k.n===1?6:Math.round(k.iv*k.ef);k.n++}k.ef=Math.max(1.3,k.ef+.1-(5-q)*(.08+(5-q)*.02));k.due=q<3?0:k.iv;stats.n++;if(q>=3)stats.ok++;c.append(el('p','Next review in '+(q<3?'this session':k.iv+' day(s)')+'. Intervals use SM-2; this session is not saved.','note'))}))}],
 'Mastery':['📈',c=>{const miss=Object.entries(stats.miss).sort((a,b)=>b[1]-a[1]).slice(0,5);c.append(el('p',stats.n?stats.ok+' of '+stats.n+' answers correct ('+Math.round(100*stats.ok/stats.n)+'%).':'No answers yet. Try Quiz or Review.'));if(miss.length){c.append(el('p','Review these terms: '+miss.map(m=>m[0]+' (missed '+m[1]+')').join(', ')))}c.append(el('p','Counts come only from your answers in this session.','note'))}],
 'References':['📚',c=>{const f=[['authors','Authors: Last, F. M.; Last, F.'],['year','Year'],['title','Title'],['journal','Journal'],['vol','Volume'],['issue','Issue'],['pages','Pages'],['doi','DOI']].map(([k,p])=>{const i=el('input');i.placeholder=p;i.setAttribute('aria-label',p);i.dataset.k=k;c.append(i);return i});
  button(c,'Add reference',()=>{const r={};f.forEach(i=>{if(i.value.trim())r[i.dataset.k]=i.value.trim()});if(!r.title){say('A title is required.');return}if(r.authors)r.authors=r.authors.split(';').map(a=>a.trim()).filter(Boolean);refs.push(r);say('Added. Open References again to see it.')});
  const sorted=[...refs].sort((a,b)=>plain(a).localeCompare(plain(b)));sorted.forEach(r=>{const p=el('p');apa(r).forEach(([t,i])=>p.append(i?el('i',t):document.createTextNode(t)));c.append(p)});
  if(sorted.length){const out=(n,fn,t)=>button(c,n,()=>{const a=el('a');a.href=temporaryURL(new Blob([sorted.map(fn).join('\n\n')],{type:t}));a.download=n.toLowerCase().replace(/\W/g,'')+'.txt';a.click()});out('APA list',plain,'text/plain');out('BibTeX',bib,'text/plain');out('RIS',ris,'text/plain');button(c,'Copy APA',()=>navigator.clipboard.writeText(sorted.map(plain).join('\n\n')))}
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
   button(c,'Download SVG',()=>{const a=el('a');a.href=temporaryURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));a.download='framework.svg';a.click()});c.append(el('p','Dashed arrows are proposed relationships (hypotheses), not established findings.','note'))})}],
 'Oral exam':['🎤',c=>{const x=best(12)[Math.floor(Math.random()*Math.min(12,sentences().length))]||sentences()[0],key=[...new Set(words(x.s))].slice(0,8);c.append(el('p','In your own words, explain the idea in this passage from '+x.d.name+' ('+x.at+'). Time: 60 seconds.'));
  const t=el('textarea');t.rows=4;t.style.width='100%';t.setAttribute('aria-label','Your answer');c.append(t);const clock=el('p','60 s');c.append(clock);let n=60;const iv=setInterval(()=>{clock.textContent=--n+' s';if(n<=0){clearInterval(iv);go.click()}},1000);
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(R&&mode()==='combined')button(c,'🎙 Speak',()=>{if(!confirm('Your browser may send your voice to its maker to turn it into text. Continue?'))return;const r=new R();r.lang='en-US';r.onresult=e=>t.value+=' '+e.results[0][0].transcript;r.start()});
  const go=button(c,'Check my answer',()=>{clearInterval(iv);const have=key.filter(k=>stem(k)&&t.value.toLowerCase().includes(stem(k)));c.append(el('p','You used '+have.length+' of '+key.length+' key words. Missing: '+(key.filter(k=>!have.includes(k)).join(', ')||'none')+'.'));passage(c,x);
   ['Accurate','Complete','Clear'].forEach(r=>{const l=el('label',null,'chk'),k=el('input');k.type='checkbox';l.append(k,'Self-check: '+r);c.append(l)});button(c,'Record result',()=>{stats.n++;if(c.querySelectorAll('input:checked').length>=2)stats.ok++;else stats.miss[key[0]]=(stats.miss[key[0]]||0)+1;say('Recorded in Mastery.')})});
  c.append(el('p','Keyword comparison only. It cannot judge whether your explanation is right.','note'))}],
 'Notes':['📝',c=>{if(!notes.length)c.append(el('p','Use “Save note” on any passage.'));notes.forEach(n=>c.append(el('p',n)))}],
 'Export':['⬇️',c=>{const save=(name,text,type)=>{const a=el('a');a.href=temporaryURL(new Blob(['\ufeff'+text],{type}));a.download=name;a.click()},body=()=>{const b=$('#chat').cloneNode(true);b.querySelectorAll('button').forEach(x=>x.remove());return b},ref=refs.map(plain);
  button(c,'Word (.doc)',()=>save('study-studio.doc','<html><meta charset="utf-8"><body style="font-family:Times New Roman;font-size:12pt"><h1>Study Studio</h1><h2>Notes</h2>'+notes.map(n=>el('p',n).outerHTML).join('')+body().innerHTML+'<h2>References</h2>'+ref.map(r=>el('p',r).outerHTML).join('')+'</body></html>','application/msword'));
  button(c,'Markdown',()=>save('study-studio.md','# Notes\n\n'+notes.map(n=>'- '+n).join('\n')+'\n\n# References\n\n'+ref.join('\n\n'),'text/markdown'));
  button(c,'Text',()=>save('study-studio.txt',notes.join('\n\n')+'\n\n'+body().innerText,'text/plain'));
  button(c,'JSON',()=>save('study-studio.json',JSON.stringify({notes,references:refs,mastery:stats},null,1),'application/json'));
  c.append(el('p','Made on this device. Delete the downloads too on a shared computer.','note'))}]};
const groups=[
 ['Read & understand',{
  'Smart Study Notes':'Group excerpts by concept, method, finding and caveat','Personal Tutor':'Practice with adaptive hints and source examples',
  'Summary':'See six key passages','Outline':'Find document headings','Key terms':'Find important words and definitions','Mind map':'Connect ideas in a diagram','Audio review':'Listen to key passages'}],
 ['Practice & plan',{
  'Flashcards':'Reveal missing words','Quiz':'Choose answers and get feedback','Review':'Practice cards due today','Oral exam':'Rehearse a spoken or typed answer','Study plan':'Plan tasks up to your exam','Mastery':'Check progress and missed terms'}],
 ['Research & compare',{
  'RRL matrix':'Compare methods, findings and gaps','Compare':'Compare terms across two files','Similarity':'Find wording shared by two files','Contradictions':'Inspect possible conflicting claims','Theories':'Locate named models and theories','Framework':'Draw relationships between variables','Quality check':'Check for research paper sections'}],
 ['Organize & share',{
  'Notes':'Read saved passages','References':'Build a bibliography','Export':'Download your study work'}]
];
for(const [title,items] of groups){
 const section=el('section');
 section.append(el('h3',title));
 for(const [name,description] of Object.entries(items)){
  const [icon,fn]=TOOLS[name];
  const b=button(section,name,()=>{
   if(mode()==='external'&&name!=='References'){say('Select Private document or Combined research to use local study tools.');return}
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
async function saveWs(){const generation=sessionGeneration;const pw=$('#pw').value;if(pw.length<8){say('Use a passphrase of at least 8 characters. It cannot be recovered.');return}
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),data={notes,refs,stats:$('#keepdocs').checked?stats:{n:stats.n,ok:stats.ok,miss:{}},deck:$('#keepdocs').checked?deck.map(k=>({...k,d:{name:k.d.name}})):[],docs:$('#keepdocs').checked?docs:[]};
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(pw,salt),new TextEncoder().encode(JSON.stringify(data)));if(generation!==sessionGeneration)return;await tx('readwrite',s=>s.put({salt,iv,ct},'main'));say('Saved, encrypted, on this device.')}
async function loadWs(){if(!$('#pw').value){say('Enter your passphrase to open the saved workspace.');return}const generation=sessionGeneration;try{const r=await tx('readonly',s=>s.get('main'));if(!r){say('Nothing saved.');return}const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},await key($('#pw').value,r.salt),r.ct),d=JSON.parse(new TextDecoder().decode(p));
 if(generation!==sessionGeneration)return;
 wipe('');notes=d.notes;refs=d.refs;stats=d.stats;deck=d.deck;docs=d.docs||[];list();deck=docs.length?d.deck||[]:[];say('Workspace loaded.')}catch{say('Wrong passphrase, or the data is damaged.')}}
if(!window.crypto?.subtle||!window.indexedDB)document.querySelectorAll('#personal button,#personal input').forEach(i=>i.disabled=true);
$('#psave').onclick=saveWs;$('#pload').onclick=loadWs;$('#perase').onclick=async()=>{await tx('readwrite',s=>s.delete('main'));say('Saved workspace erased.')};
/* ---------- timer and privacy ---------- */
let left=1500,tick;$('#timer').onclick=()=>{if(tick){clearInterval(tick);tick=0}else tick=setInterval(()=>{if(--left<=0){clearInterval(tick);tick=0;left=1500;say('Focus session done. Take a 5 minute break.')}show()},1000);show()};
const show=()=>$('#timer').textContent=(tick?'❚❚ ':'▶ ')+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
function wipe(msg){sessionGeneration++;clearInterval(tick);tick=0;left=1500;show();reading=false;$('#toolSearch').value='';filterTools();reader?.close();reader=null;resetResults();
 $('input[value=private]').checked=true;
 for(const id of ['allowExt','ph','keepdocs'])$('#'+id).checked=false;
 $('#sources').hidden=$('#drop').hidden=false;$('#q').placeholder='Ask about your sources…';
 for(const id of ['pw','kOA','kCORE','file'])$('#'+id).value='';docs=[];notes=[];refs=[];deck=[];stats={n:0,ok:0,miss:{}};idx=null;list();$('#chat').textContent='';$('#q').value='';window.speechSynthesis?.cancel();say(msg)}
$('#wipe').onclick=()=>wipe('Session deleted from this tab.');
let idle;const rest=()=>{clearTimeout(idle);idle=setTimeout(()=>wipe('Session cleared after 20 idle minutes.'),12e5)};['pointerdown','keydown'].forEach(e=>addEventListener(e,rest));rest();
addEventListener('pagehide',()=>wipe(''));

for(const radio of document.querySelectorAll('input[name=mode]'))radio.onchange=()=>{
 resetResults();
 const externalOnly=mode()==='external';
 if(mode()==='private')$('#allowExt').checked=false;
 if(externalOnly){sessionGeneration++;reader?.close();reader=null;reading=false}
 $('#sources').hidden=$('#drop').hidden=externalOnly;
 $('#q').placeholder=externalOnly?'Search public topics…':'Ask about your sources…';
 say(externalOnly?'Only your search keywords will be used.':'');
};
