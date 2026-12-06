import {compareText} from './scholi-integrity-core.mjs';
const $=id=>document.getElementById(id);
const node=(tag,content,cls)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=String(content);if(cls)e.className=cls;return e;};
const heading=(el,t)=>el.append(node('h3',t));
const para=(el,t,cls)=>el.append(node('p',t,cls));
function selectTool(id){
 for(const b of document.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===id));
 for(const p of document.querySelectorAll('.panel'))p.hidden=p.id!==id;
}
for(const b of document.querySelectorAll('[data-tool]'))b.addEventListener('click',()=>selectTool(b.dataset.tool));
async function request(body){
 const res=await fetch('/api/research/writing',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
 const j=await res.json().catch(()=>({error:'The service returned an unreadable response.'}));if(!res.ok||!j.ok)throw new Error(j.error||'Service unavailable.');return j;
}
async function run(btn,result,task){if(btn.disabled)return;btn.disabled=true;result.replaceChildren(node('p','Working…'));try{await task(result);}catch(e){result.replaceChildren(node('p',e.name==='TimeoutError'?'The request took too long. Try again.':e.message,'error'));}finally{btn.disabled=false;}}
function link(el,url,label){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return;const a=node('a',label);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';el.append(a);}catch{}}
// Small, safe display formatter. No model-produced HTML is interpreted.
function formatted(el,text){
 const box=node('div',undefined,'output');let list=null;
 for(const line of String(text).split(/\r?\n/)){
  const trimmed=line.trim();if(!trimmed){list=null;continue;}
  const h=trimmed.match(/^#{1,6}\s+(.+)$/)||trimmed.match(/^\*\*([^*]+)\*\*:?$/);
  if(h){list=null;box.append(node('h4',h[1]));continue;}
  const bullet=trimmed.match(/^[-*]\s+(.+)$/),numbered=trimmed.match(/^\d+[.)]\s+(.+)$/);
  if(bullet||numbered){const tag=bullet?'ul':'ol';if(!list||list.tagName.toLowerCase()!==tag){list=node(tag);box.append(list);}list.append(node('li',(bullet||numbered)[1]));continue;}
  list=null;if(/^---+$/.test(trimmed)){box.append(node('hr'));continue;}box.append(node('p',trimmed));
 }
 el.append(box);
}
function copy(el,value){const b=node('button','Copy result','secondary');b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);b.textContent='Copied';}catch{b.textContent='Copy unavailable';}});el.append(b);}
$('compare').addEventListener('click',()=>run($('compare'),$('similarity-result'),async out=>{
 const draft=$('draft').value,source=$('source').value,topic=$('similarity-topic').value.trim();
 if(!draft.trim()||(!source.trim()&&!topic))throw Error('Enter a draft and at least one reference text or research topic.');
 const sources=[];let failed=[],retrieved=0;
 if(source.trim())sources.push({title:'Pasted reference',text:source});
 if(topic){try{const j=await request({action:'literature',topic});failed=j.failed||[];for(const s of j.sources||[])if(s.abstract){sources.push({title:s.title,text:s.abstract,url:s.url});retrieved++;}}catch(e){failed.push('Literature service');if(!sources.length)throw e;}}
 out.replaceChildren();
 if(!sources.length){para(out,'No source text available for comparison. Paste a reference or change the topic.');return;}
 const r=compareText(draft,sources);
 if(r.words<r.phraseLength){para(out,'The draft is too short for a six-word phrase comparison.');return;}
 heading(out,'Matching-word coverage');out.append(node('div',r.percent+'%','score'));const meter=node('div',undefined,'meter'),bar=node('span');bar.style.width=r.percent+'%';meter.append(bar);out.append(meter);
 para(out,r.matchedWords+' of '+r.words+' draft words appear in shared phrases of at least '+r.phraseLength+' consecutive words, across '+sources.length+' compared source(s). '+retrieved+' retrieved abstract(s).');
 para(out,'Not a plagiarism verdict. Citations, quotations, common expressions and independently written text can match. No matching words does not prove originality. Only the sources shown were checked.','privacy');
 if(failed.length)para(out,'Some sources were unavailable: '+failed.join(', ')+'.','error');
 for(const s of r.results){const box=node('article');heading(box,s.title);para(box,s.percent+'% matching words');if(s.url)link(box,s.url,'Open source ↗');for(const p of s.passages)box.append(node('blockquote',p));out.append(box);}
 copy(out, 'Matching-word coverage: '+r.percent+'% ('+r.matchedWords+'/'+r.words+')\n'+r.results.map(s=>s.title+': '+s.percent+'% '+s.url+'\n'+s.passages.join('\n')).join('\n')+'\nLimited comparison, not a plagiarism verdict.');
}));
$('clear-similarity').addEventListener('click',()=>{for(const id of ['draft','source','similarity-topic'])$(id).value='';$('similarity-result').replaceChildren();});
for(const mode of ['paraphrase','summarize']){
 const form=$(mode+'-form'),out=$(mode+'-result'),btn=form.querySelector('button[type=submit]');
 form.addEventListener('submit',e=>{e.preventDefault();run(btn,out,async el=>{const j=await request({action:mode,text:$(mode+'-text').value,style:$(mode+'-style').value,consent:$(mode+'-consent').checked});el.replaceChildren();heading(el,mode==='paraphrase'?'Suggested revision':'Summary');formatted(el,j.answer);para(el,j.notice,'privacy');copy(el,j.answer);});});
 form.addEventListener('reset',()=>out.replaceChildren());
}
$('gap-form').addEventListener('submit',e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');run(btn,$('gap-result'),async out=>{
 const j=await request({action:'literature',topic:$('gap-topic').value,from:$('gap-from').value,to:$('gap-to').value});
 out.replaceChildren();heading(out,'Candidate literature and limitations');para(out,j.notice,'privacy');
 if(j.failed?.length)para(out,'Unavailable indexes: '+j.failed.join(', '),'error');
 if(!j.sources?.length){para(out,'No relevant records found. This does not establish a research gap; adjust keywords and inspect other databases.');return;}
 for(const s of j.sources){const a=node('article');heading(a,s.title);para(a,(s.year||'Year not supplied')+' · '+s.provider+' · '+(s.abstract?'Abstract available':'Metadata only'),'privacy');if(s.reference)para(a,s.reference);if(s.metadataWarning)para(a,s.metadataWarning,'error');link(a,s.url,'Open publication ↗');
 if(s.limitations?.length){heading(a,'Author-stated candidate passages');for(const p of s.limitations)a.append(node('blockquote',p));}else para(a,'No explicit limitation or future-research phrase identified in the retrieved abstract. Read the full paper.','privacy');out.append(a);}
 heading(out,'Build a defensible research gap');const list=node('ol');for(const t of ['Read the full papers and verify each author-stated limitation.','Compare populations, locations, methods, variables, outcomes and dates.','Formulate a tentative gap; search synonyms and adjacent topics in more databases.','Ask an adviser to verify novelty, feasibility and ethical requirements.'])list.append(node('li',t));out.append(list);
});});
