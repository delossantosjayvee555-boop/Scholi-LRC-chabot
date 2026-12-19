/* Controlled vocabulary discovery over saved public metadata. No network, model or storage. */
(function(root){
 'use strict';
 const vocabulary=[
  ['reading-literacy','Reading literacy',['reading literacy','literacy in reading','literasiya sa pagbasa','kakayahan sa pagbasa']],
  ['reading-comprehension','Reading comprehension',['reading comprehension','pag unawa sa binasa','pag unawa sa pagbasa']],
  ['education','Education',['education','edukasyon']],
  ['teaching','Teaching',['teaching','instruction','pagtuturo']],
  ['learning','Learning',['learning','pagkatuto']],
  ['biodiversity','Biodiversity',['biodiversity','biological diversity','biodibersidad']],
  ['conservation','Conservation',['biodiversity conservation','wildlife conservation','pangangalaga sa kalikasan']],
  ['ecosystem','Ecosystem',['ecosystem','ecosystems','ekosistema']],
  ['agriculture','Agriculture',['agriculture','farming','agrikultura','pagsasaka']],
  ['sustainable-agriculture','Sustainable agriculture',['sustainable agriculture','sustainable farming','napapanatiling agrikultura']],
  ['climate-change','Climate change',['climate change','pagbabago ng klima']],
  ['global-warming','Global warming',['global warming','pag init ng mundo']],
  ['philippine-history','Philippine history',['philippine history','history of the philippines','kasaysayan ng pilipinas']],
  ['philippine-revolution','Philippine Revolution',['philippine revolution','rebolusyong pilipino','rebolusyon ng pilipinas']],
  ['library','Library',['library','libraries','aklatan']],
  ['information-literacy','Information literacy',['information literacy','literasiya sa impormasyon']],
  ['research-methods','Research methods',['research methodology','research methods','metodolohiya ng pananaliksik']],
  ['qualitative','Qualitative research',['qualitative research','kwalitatibong pananaliksik']],
  ['quantitative','Quantitative research',['quantitative research','kwantitatibong pananaliksik']]
 ];
 const edges=[
  ['reading-literacy','reading-comprehension','Related skill'],['reading-literacy','education','Broader field'],['education','teaching','Related practice'],['education','learning','Related process'],
  ['biodiversity','conservation','Related field'],['biodiversity','ecosystem','Related concept'],['sustainable-agriculture','agriculture','Broader field'],['sustainable-agriculture','climate-change','Related topic'],
  ['climate-change','global-warming','Related phenomenon'],['philippine-revolution','philippine-history','Broader topic'],['library','information-literacy','Related field'],['research-methods','qualitative','More specific approach'],['research-methods','quantitative','More specific approach']
 ];
 const normalize=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const stop=new Set('a an the of in on for to and or about what is are mga ang ng sa at tungkol may research studies papers articles study'.split(' '));
 const byId=new Map(vocabulary.map(([id,label,aliases])=>[id,{id,label,aliases}]));
 const aliases=vocabulary.flatMap(([id,,a])=>a.map(alias=>({id,alias:normalize(alias)}))).sort((a,b)=>b.alias.length-a.alias.length);
 function features(value){
  let s=' '+normalize(value)+' ';const concepts=new Set();
  for(const {id,alias} of aliases){const needle=' '+alias+' ';if(s.includes(needle)){concepts.add(id);s=s.split(needle).join(' ');}}
  return {concepts,terms:new Set(s.trim().split(/\s+/).filter(t=>t&&!stop.has(t)))};
 }
 function createIndex(){
  let docs=[];
  function update(records){const old=new Map(docs.map(d=>[d.record.id,d]));docs=records.slice(0,300).map(record=>{const prior=old.get(record.id);return prior&&prior.record.title===record.title&&prior.record.venue===record.venue?{...prior,record}:{record,f:features(record.title),v:features(record.venue)};});}
  function discover(query){
  const q=features(String(query||'').slice(0,300)),requested=[...q.concepts],terms=[...q.terms];
  if(!requested.length&&!terms.length)return {matches:[],concepts:[],relationships:[]};
  const df=new Map(terms.map(t=>[t,docs.filter(d=>d.f.terms.has(t)||d.v.terms.has(t)).length]));
  const matches=[];
  for(const {record,f,v} of docs){
   // Every requested concept and residual term must be covered. Related concepts are suggestions only.
   if(!requested.every(id=>f.concepts.has(id)||v.concepts.has(id))||!terms.every(t=>f.terms.has(t)||v.terms.has(t)))continue;
   const score=requested.reduce((s,id)=>s+(f.concepts.has(id)?5:2),0)+terms.reduce((s,t)=>s+(f.terms.has(t)?3:1)*Math.log(1+docs.length/(1+df.get(t))),0);
   matches.push({record,score,concepts:requested.map(id=>byId.get(id).label),terms});
  }
  matches.sort((a,b)=>b.score-a.score||(b.record.savedAt||0)-(a.record.savedAt||0)||String(a.record.id).localeCompare(String(b.record.id)));
  const relationships=edges.filter(([a,b])=>requested.includes(a)||requested.includes(b)).map(([a,b,type])=>({from:byId.get(a).label,to:byId.get(b).label,type}));
  return {matches:matches.slice(0,30),concepts:requested.map(id=>byId.get(id).label),relationships};
 }
  return {update,discover};
 }
 function discover(records,query){const index=createIndex();index.update(records);return index.discover(query);}
 root.ScholiSemantic={discover,createIndex};
 if(typeof document==='undefined')return;
 document.addEventListener('DOMContentLoaded',()=>{
  const panel=document.getElementById('semantic-discovery');if(!panel)return;
  const q=panel.querySelector('input'),out=panel.querySelector('[data-semantic-results]');
  let revision=0;
  async function render(){
   const current=++revision;
   out.replaceChildren();
   if(!q.value.trim()){out.textContent='Enter a topic to explore saved metadata.';return;}
   try{
    const result=root.ScholiIndexClient?await root.ScholiIndexClient.search("semantic",q.value):discover(root.ScholiMetadataLibrary.createStore(root.localStorage).read(),q.value);
    if(current!==revision)return;
    const add=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;out.append(e);return e;};
    add('p',result.concepts.length?'Recognized concepts: '+result.concepts.join(', '):'No controlled concept recognized; matching title and journal keywords.');
    if(result.relationships.length){add('h4','Related concepts · curated vocabulary, not research findings');for(const r of result.relationships)add('p',r.from+' → '+r.to+' · '+r.type);}
    add('h4',result.matches.length+' matching saved records (up to 30)');
    for(const {record,concepts,terms} of result.matches){const p=add('p',''),a=document.createElement('a');a.href=record.url;a.rel='noopener noreferrer';a.target='_blank';a.textContent=record.title;p.append(a,document.createTextNode(' — '+[record.year,record.provider].filter(Boolean).join(' · ')));const small=document.createElement('small');small.style.display='block';small.textContent='Matched: '+[...concepts,...terms].join(', ');p.append(small);}
    if(!result.matches.length)add('p','No matching saved metadata. Try a narrower query or harvest more records.');
   }catch{if(current===revision)out.textContent='Saved metadata unavailable.';}
  }
  q.addEventListener('input',()=>{revision++;out.textContent='Select Explore concepts to search.';});
  panel.querySelector('button').onclick=render;q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();render();}});
  root.addEventListener('scholi-metadata-change',render);root.addEventListener('scholi-metadata-cleared',render);root.addEventListener('storage',render);
 });
})(typeof window==='undefined'?globalThis:window);
