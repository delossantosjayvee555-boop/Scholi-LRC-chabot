/* Opt-in, device-local public bibliographic metadata. Never stores queries, abstracts or private files. */
(function(root){
 'use strict';
 const KEY='scholi.metadata.library.v1', MAX=300;
 const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
 const safe=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
 const providerNames=new Map(['OpenAlex','Crossref','OpenAlex + Crossref','DOAJ','ERIC','Europe PMC','DataCite','Zenodo'].map(x=>[x.toLowerCase(),x]));
 function normalize(r,now=Date.now()){
  if(!r||r.retracted===true||r.is_retracted===true||r.retractionStatus==='retracted'||r.kind&&r.kind!=='paper')return null;
  const label=str(r.provider||r.source,80).toLowerCase().replace(/ metadata$| — open-access indexed record$/,'');
  const provider=providerNames.get(label);
  const title=str(r.title,400),url=safe(r.landing||r.url);
  if(!provider||!title||!url||/^(retraction|retracted|withdrawn)\s*[:—-]/i.test(title))return null;
  const doi=str(r.doi,200).replace(/^https:\/\/doi\.org\//i,'').toLowerCase();
  const validDoi=/^10\.\d{4,9}\/[^\s<>"']+$/.test(doi)?doi:'';
  const authors=(Array.isArray(r.authors)?r.authors:[]).slice(0,20).map(a=>str(typeof a==='string'?a:a?.name||[a?.family,a?.given].filter(Boolean).join(', '),180)).filter(Boolean);
  const year=Number(r.year);
  return {id:validDoi?'doi:'+validDoi:'url:'+url,title,url,doi:validDoi,authors,year:Number.isInteger(year)&&year>=1000&&year<=2100?year:null,venue:str(r.venue||r.journal,250),provider,license:str(r.license,100),apa7:str(r.apa7,3000),savedAt:now};
 }
 const words=v=>String(v||'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 function createIndex(){
  let docs=[];
  function update(records){const old=new Map(docs.map(d=>[d.r.id,d]));docs=records.slice(0,MAX).map(r=>{const fingerprint=JSON.stringify([r.title,r.venue,r.provider,r.year,r.doi,r.authors]);const prior=old.get(r.id);return prior?.fingerprint===fingerprint?{...prior,r}:{r,fingerprint,title:new Set(words(r.title)),other:new Set(words([r.venue,r.provider,r.year,r.doi,...r.authors].join(" ")))};});}
  function search(query){
  const terms=[...new Set(words(String(query||'').slice(0,300)))];
  if(!terms.length)return docs.map(d=>d.r).sort((a,b)=>b.savedAt-a.savedAt).slice(0,50);
  return docs.map(({r,title,other})=>{let score=0,matched=0;for(const t of terms){if(title.has(t)){score+=3;matched++;}else if(other.has(t)){score++;matched++;}}return {r,score,matched};}).filter(x=>x.matched===terms.length).sort((a,b)=>b.score-a.score||b.r.savedAt-a.r.savedAt).slice(0,50).map(x=>x.r);
 }
  return {update,search};
 }
 function search(records,query){const index=createIndex();index.update(records);return index.search(query);}
 function createStore(storage,clock=Date.now){
  const read=()=>{const raw=JSON.parse(storage.getItem(KEY)||'[]');return Array.isArray(raw)?raw.slice(0,MAX).map(r=>normalize(r,Number.isFinite(r?.savedAt)?r.savedAt:clock())).filter(Boolean):[];};
  return {read,save(items){const rows=new Map(read().map(r=>[r.id,r]));for(const item of items.slice(0,100)){const r=normalize(item,clock());if(r)rows.set(r.id,r);}const next=[...rows.values()].sort((a,b)=>b.savedAt-a.savedAt).slice(0,MAX);storage.setItem(KEY,JSON.stringify(next));return next.length;},clear(){storage.removeItem(KEY);},search(q){return search(read(),q);}};
 }
 function store(){return createStore(root.localStorage);}
 function saveButton(items){
  const b=document.createElement('button');b.type='button';b.textContent='Save metadata to this device';
  b.onclick=()=>{try{if(!root.confirm('Save public citation metadata on this browser? On shared computers, clear it before leaving. No search query or document is saved.'))return;const n=store().save(items);b.textContent=n+' records in local library';const a=document.createElement('a');a.href='/research-toolkit.html#repo';a.textContent=' Open local library';b.after(a);root.dispatchEvent(new Event('scholi-metadata-change'));}catch{b.textContent='Local storage unavailable';}};
  return b;
 }
 function mount(){
  const panel=document.getElementById('metadata-library');if(!panel)return;
  const q=panel.querySelector('input'),out=panel.querySelector('[data-results]'),status=panel.querySelector('[data-status]');
  let revision=0,timer;
  async function render(){const current=++revision;try{const s=store();const result=root.ScholiIndexClient?await root.ScholiIndexClient.search("exact",q.value):{count:s.read().length,records:s.search(q.value)};if(current!==revision)return;status.textContent=result.count+' saved records · metadata only; not checked live. Showing up to 50.';out.replaceChildren();for(const r of result.records){const p=document.createElement('p'),a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=r.title;p.append(a,document.createTextNode(' — '+[r.year,r.provider,r.venue].filter(Boolean).join(' · ')));if(r.apa7){const cite=document.createElement('small');cite.style.display='block';cite.textContent=r.apa7;p.append(cite);}out.append(p);}if(!out.childNodes.length)out.textContent='No matching saved records.';}catch{if(current===revision){status.textContent='Local storage unavailable or unreadable.';out.replaceChildren();}}}
  q.addEventListener('input',()=>{revision++;clearTimeout(timer);timer=setTimeout(render,120);});panel.querySelector('[data-clear]').onclick=()=>{if(root.confirm('Clear all saved scholarly metadata on this browser?'))try{store().clear();root.dispatchEvent(new Event('scholi-metadata-cleared'));render();}catch{status.textContent='Could not clear local storage.';}};
  root.addEventListener('scholi-metadata-change',render);root.addEventListener('storage',render);render();
 }
 root.ScholiMetadataLibrary={normalize,search,createIndex,createStore,saveButton};
 if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',mount);
})(typeof window==='undefined'?globalThis:window);
