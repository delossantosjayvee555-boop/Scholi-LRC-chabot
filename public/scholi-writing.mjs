import {sections,pastedSources} from './scholi-writing-sections.mjs';
import {compareText,analyzeWriting,markDraft,similarityBand,analyzeSimilarity,similarityReport} from './scholi-integrity-core.mjs';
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
async function collectReferences(source, topic){
 const sources=[];let failed=[],retrieved=0;
 if(source.trim())sources.push(...pastedSources(source));
 if(topic){try{const j=await request({action:'literature',topic,similarity:true});failed=j.failed||[];for(const s of j.sources||[])if(s.abstract){sources.push({title:s.title,text:s.abstract,url:s.url});retrieved++;}}catch(e){failed.push('Literature service');if(!sources.length)throw e;}}
 return {sources, failed, retrieved};
}
$('compare').addEventListener('click',()=>run($('compare'),$('similarity-result'),async out=>{
 const draft=$('draft').value,source=$('source').value,topic=$('similarity-topic').value.trim();
 if(!draft.trim()||(!source.trim()&&!topic))throw Error('Enter a draft and at least one reference text or research topic.');
 const {sources, failed, retrieved}=await collectReferences(source,topic);
 out.replaceChildren();
 const opts={excludeQuotes:$('sim-quotes').checked,excludeReferences:$('sim-refs').checked,near:$('sim-near').checked};
 const r=analyzeSimilarity(draft,sources,opts);
 if(r.status!=='ok'){heading(out,'Scan unavailable');para(out,r.reason,'error');para(out,'No percentage is shown because nothing could be compared. This is not a result of 0%.','privacy');if(failed.length)para(out,'Some sources were unavailable: '+failed.join(', ')+'.','error');report(out,similarityReport(r,sources),'scholi-similarity-report');return;}
 heading(out,'Overlap with the compared sources');
 const grid=node('div',undefined,'stats');stat(grid,'Exact overlap',r.exactPercent+'%',r.exactWords+' words');stat(grid,'Near-match overlap',r.nearPercent+'%',r.nearWords+' words');stat(grid,'Total (merged)',r.totalPercent+'%','of '+r.eligibleWords+' eligible words');out.append(grid);
 const meter=node('div',undefined,'meter'),bar=node('span');bar.style.width=Math.min(100,r.totalPercent)+'%';meter.append(bar);out.append(meter);
 const band=similarityBand(r.totalPercent);para(out,band.label+'.','band band-'+band.level);
 para(out,'Compared against '+r.sources.length+' source(s)'+(retrieved?' ('+retrieved+' retrieved abstract(s))':'')+'. Overlapping matches are counted once.');
 const ex=r.excluded;if(ex.references||ex.quotations||ex.boilerplate)para(out,'Excluded from the percentage: '+ex.references+' reference-list words, '+ex.quotations+' quoted words, '+ex.boilerplate+' common-phrase words.','privacy');
 for(const l of r.limitations)para(out,l,'privacy');
 para(out,'Not a plagiarism verdict or a Turnitin score. Citations, quotations and common expressions can match. Only the sources shown were checked.','privacy');
 if(failed.length)para(out,'Some sources were unavailable: '+failed.join(', ')+'.','error');
 heading(out,'Your draft with matching passages highlighted');const legend=node('p',undefined,'legend');r.sources.forEach((s,i)=>{legend.append(node('span',s.title,'hl hl'+(i%6)),' ');});out.append(legend);
 const view=node('div',undefined,'hl-draft');for(const g of r.segments){if(g.hit){const m=node('mark',g.text,'hl hl'+(g.src%6)+(g.type==='near'?' near':''));m.title=(g.type==='near'?'Near match: ':'Exact match: ')+r.sources[g.src].title+' · '+g.location;view.append(m);}else view.append(document.createTextNode(g.text));}out.append(view);
 const details=node('details');details.append(node('summary','Matching passages and source locations'));
 for(const g of r.segments)if(g.hit)para(details,g.text+' — '+r.sources[g.src].title+' · '+g.location+' ('+g.type+')');
 out.append(details);
 for(const s of r.sources){const box=node('article');heading(box,s.title);para(box,s.percent+'% of eligible words ('+s.matchedWords+' words)');para(box,s.containment+'% of draft five-word sequences occur in this source. '+s.sourceContainment+'% of source sequences occur in the draft.');if(s.url)link(box,s.url,'Open source ↗');out.append(box);}
 const rep=similarityReport(r,sources);report(out,rep,'scholi-similarity-report');copy(out,rep);
}));

let nativeReview = 0;
$('compare-native').addEventListener('click', () => {
 const revision = ++nativeReview;
 const btn = $('compare-native'), out = $('native-result');
 const draft = $('draft').value, source = $('source').value, topic = $('similarity-topic').value.trim();
 run(btn, out, async () => {
  try {
   if (!draft.trim() || (!source.trim() && !topic)) throw Error('Enter a draft and a reference or topic.');
   const route = '/api/research/native-similarity';
   const status = await fetch(route, {cache:'no-store', signal:AbortSignal.timeout(8000)});
   if (!status.ok || !(await status.json()).enabled) throw Error('Server comparison is unavailable. You can still review in your browser.');
   if (revision !== nativeReview) return;
   const candidates = await collectReferences(source, topic);
   const {failed} = candidates;
   if (draft.length > 15000 || source.length > 15000) throw Error('Shorten the draft and pasted reference to 15,000 characters each, or use the browser review.');
   const sources = [];
   let total = draft.length;
   for (const ref of candidates.sources) {
    if (sources.length < 15 && total + ref.text.length <= 60000) {
     sources.push(ref);
     total += ref.text.length;
    }
   }
   const skipped = candidates.sources.length - sources.length;
   if (revision !== nativeReview) return;
   if (!sources.length) throw Error('No references with text were available. Paste a reference to compare.');
   const res = await fetch(route,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({draft,sources:sources.map(s=>s.text)}),signal:AbortSignal.timeout(42000)});
   const data = await res.json();
   if (!res.ok || !data.ok) throw Error(data.error || 'Server comparison failed.');
   if (revision !== nativeReview) return;
   out.replaceChildren();
   heading(out,'Server comparison');
   const summary = ['Compared '+sources.length+' reference(s). Five-word overlap measures shared distinct word sequences across both texts. Passage scores measure wording similarity on a 0–100 scale.'];
   summary.push(data.search==='indexed'?'MinHash shortlisted passages. Some similar passages may be missed.':'All eligible passage pairs were scored.');
   if (skipped) summary.push(skipped+' retrieved abstract(s) exceeded this comparison’s limits and were skipped.');
   if (failed.length) summary.push('Unavailable sources: '+failed.join(', '));
   summary.forEach(line=>para(out,line));
   for (const row of data.sources) {
    const ref = sources[row.id], title = ref.title || 'Retrieved reference';
    heading(out,title); summary.push(title);
    if (ref.url) {link(out,ref.url,'Open reference');summary.push(ref.url);}
    const lines=['Five-word overlap (Jaccard): '+(row.jaccard*100).toFixed(1)+'%.'];
    if (!row.matches.length) lines.push('No passage pair reached 80/100.');
    for (const hit of row.matches) lines.push('Passage score '+hit.score+'/100','Draft: '+hit.draft,'Reference: '+hit.source);
    lines.forEach(line=>para(out,line));summary.push(...lines);
   }
   para(out,'Review the wording and citation in context before drawing conclusions.');
   report(out,summary.join('\n'),'scholi-server-comparison');
  } catch (e) {if (revision===nativeReview) throw e;}
 });
});

function report(el,text,name){const row=node('div',undefined,'actions noprint');const d=node('button','Download report (.txt)','secondary');d.type='button';d.addEventListener('click',()=>{const u=URL.createObjectURL(new Blob([text],{type:'text/plain'})),a=document.createElement('a');a.href=u;a.download=name+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);});const p=node('button','Print / save as PDF','secondary');p.type='button';const content=node('div');
 for(const line of text.split('\n'))if(line.trim())content.append(node('p',line));
 const title=name.replaceAll('-',' ');
 p.addEventListener('click',()=>window.ScholiExport.printPdf(content,title));
 const word=node('button','Word (.docx)','secondary');word.type='button';
 word.onclick=()=>window.ScholiExport.download(name+'.docx',window.ScholiExport.toDocxBytes(content,title),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 row.append(d,p,word);el.append(row);}
const stat=(el,label,value,hint)=>{const c=node('div',undefined,'stat');c.append(node('b',value),node('span',label));if(hint)c.append(node('small',hint));el.append(c);};
const flesch=f=>f>=70?'Easy to read':f>=50?'Fairly standard':f>=30?'Difficult':'Very difficult';
const SAMPLE='Social media has changed how students study. Studies show that 68% of learners use it daily. Many teachers believe that "digital tools can distract students from deep reading and sustained attention" which is a problem. It is important to note that the results were really very surprising and were discussed by the researchers in order to explain the findings. According to Santos (2021), reading habits are shaped by family routines.\n\nReferences\nSantos, M. (2021). Reading habits of Filipino learners. Manila Press.';

function copyBtn(label,value){const b=node('button',label);b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);b.textContent='Copied ✓';}catch{b.textContent='Copy unavailable';}setTimeout(()=>{b.textContent=label;},1600);});return b;}
const initials=g=>String(g||'').split(/[\s.-]+/).filter(Boolean).map(x=>x[0].toUpperCase()+'.').join(' ');
const apaName=n=>{const [f,g]=String(n).split(/,\s*/);return g?f+', '+initials(g):f;};
function apa(r){const au=(r.authors||[]).map(apaName),a=au.length>1?au.slice(0,-1).join(', ')+', & '+au.at(-1):au[0]||'';const j=r.journal||r.container_title||'';return [a,'('+(r.year||'n.d.')+').',(r.title||'').replace(/\.$/,'')+'.',j?j+(r.volume?', '+r.volume:'')+(r.issue?'('+r.issue+')':'')+(r.pages?', '+r.pages:'')+'.':'','https://doi.org/'+r.doi].filter(Boolean).join(' ');}
function bibtex(r){const fam=((r.authors||[])[0]||'ref').split(',')[0].replace(/\W/g,'').toLowerCase();return '@article{'+fam+(r.year||'')+',\n  author = {'+(r.authors||[]).join(' and ')+'},\n  title = {'+(r.title||'')+'},\n  journal = {'+(r.journal||r.container_title||'')+'},\n  year = {'+(r.year||'')+'}'+(r.volume?',\n  volume = {'+r.volume+'}':'')+(r.issue?',\n  number = {'+r.issue+'}':'')+(r.pages?',\n  pages = {'+r.pages+'}':'')+',\n  doi = {'+r.doi+'}\n}';}
async function crossCheck(out,t){
 heading(out,'Open-access metadata cross-check');
 const dois=[...new Set((t.match(/10\.\d{4,9}\/[^\s"<>)\]]+/g)||[]).map(d=>d.replace(/[.,;:]+$/,'')))].slice(0,8);
 if(!dois.length){para(out,'No DOIs were found. Add DOIs to your reference entries so SCHOLINEXUS can verify them against Crossref open metadata.','privacy');return;}
 para(out,'Verifying '+dois.length+' DOI(s) against Crossref open scholarly metadata. Only the DOIs are sent. Metadata is open, so you may copy it freely.','privacy');
 let ok=0;
 for(const doi of dois){
  const card=node('article');out.append(card);
  try{
   const res=await fetch('/api/tools',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'doi',doi}),signal:AbortSignal.timeout(20000)}),j=await res.json().catch(()=>({}));
   if(!res.ok||!j.record)throw new Error(j.error||'Not found');
   const r={...j.record,doi:j.record.doi||doi},line=(t.split(/\r?\n/).find(l=>l.includes(doi))||'').toLowerCase(),issues=[];
   const sur=String((r.authors||[])[0]||'').split(',')[0].toLowerCase();if(line){if(sur&&!line.includes(sur))issues.push('first author "'+sur+'" not found in your entry');if(r.year&&!line.includes(String(r.year)))issues.push('year '+r.year+' not found in your entry');const tw=String(r.title||'').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[];if(tw.length&&tw.filter(x=>line.includes(x)).length/tw.length<.5)issues.push('title words differ from your entry');}
   if(!issues.length)ok++;
   heading(card,r.title||doi);para(card,[(r.authors||[]).slice(0,4).join('; '),r.year,r.journal||r.container_title].filter(Boolean).join(' · '),'privacy');
   para(card,issues.length?'⚠ Check this reference: '+issues.join('; ')+'.':'✓ DOI exists and matches your reference entry.',issues.length?'error':'');
   link(card,'https://doi.org/'+doi,'Open via DOI ↗');
   const row=node('div',undefined,'sc-copy');row.append(copyBtn('Copy APA reference',apa(r)),copyBtn('Copy BibTeX',bibtex(r)),copyBtn('Copy DOI link','https://doi.org/'+doi));card.append(row);
  }catch(e){heading(card,doi);para(card,'⚠ Not verified: '+(e.name==='TimeoutError'?'the lookup timed out.':e.message)+' A DOI that cannot be found may be mistyped or invented. Confirm it with the publisher.','error');}
 }
 para(out,ok+' of '+dois.length+' DOI(s) verified and consistent with your entries. Crossref data can occasionally be incomplete; confirm against the source.','privacy');
}
$('check-sample').addEventListener('click',()=>{$('check-text').value=SAMPLE;});
$('check-clear').addEventListener('click',()=>{$('check-text').value='';$('check-result').replaceChildren();});
$('check-run').addEventListener('click',async()=>{const out=$('check-result'),t=$('check-text').value;out.replaceChildren();if(!t.trim()){para(out,'Paste some writing to analyze.','error');return;}
 const a=analyzeWriting(t);heading(out,'Writing profile');const grid=node('div',undefined,'stats');
 stat(grid,'Words',a.words);stat(grid,'Sentences',a.sentences);stat(grid,'Paragraphs',a.paragraphs);stat(grid,'Reading time',a.readingMinutes+' min');stat(grid,'Avg. sentence',a.avgSentence+' words');stat(grid,'Readability',a.flesch,flesch(a.flesch)+' · grade '+a.grade);stat(grid,'In-text citations',a.citations.inText,a.citations.hasReferences?'Reference list found':'No reference list');out.append(grid);
 heading(out,'Findings');const ul=node('ul',undefined,'findings');for(const f of a.findings){const li=node('li',f.text,'f-'+f.level);li.prepend(node('span',f.level==='warn'?'⚠':f.level==='good'?'✓':'ℹ','ic'));ul.append(li);}out.append(ul);
 const sec=(title,items)=>{if(!items.length)return;const d=node('details');d.open=true;d.append(node('summary',title+' ('+items.length+')'));for(const x of items)d.append(node('blockquote',x));out.append(d);};
 sec('Claims that may need a citation',a.citations.uncited);sec('Quotations without a nearby citation',a.citations.quotesNoCite);sec('Very long sentences',a.longSentences);sec('Possible passive voice',a.passive);
 heading(out,'Before you submit');const c=node('ol');for(const x of ['Put every borrowed phrase in quotation marks or paraphrase it fully, and cite it.','Match every in-text citation with a reference-list entry, and the reverse.','Check names, years and page numbers against the original source.','Run the Similarity review against sources you used.','Follow your school’s academic integrity policy and ask your teacher when unsure.'])c.append(node('li',x));out.append(c);
 para(out,'Automatic checks can miss problems and can flag correct writing. Use them to guide your own revision.','privacy');
 await crossCheck(out,t);
 report(out,'SCHOLINEXUS writing and integrity check\nGenerated: '+new Date().toLocaleString()+'\nWords: '+a.words+' | Sentences: '+a.sentences+' | Readability: '+a.flesch+' ('+flesch(a.flesch)+')\n\n'+a.findings.map(f=>'- '+f.text).join('\n')+'\n\nAutomatic learning aid, not a verdict.','scholi-writing-check');});
$('clear-similarity').addEventListener('click',()=>{for(const id of ['draft','source','similarity-topic'])$(id).value='';$('similarity-result').replaceChildren();nativeReview++;$('native-result').replaceChildren();});
for(const mode of ['paraphrase','summarize']){
 const form=$(mode+'-form'),out=$(mode+'-result'),btn=form.querySelector('button[type=submit]');
 form.addEventListener('submit',e=>{e.preventDefault();run(btn,out,async el=>{const text=$(mode+'-text').value.trim(),style=$(mode+'-style').value;
  const parts=mode==='summarize'?sections(text):[text], answers=[];
  el.replaceChildren();
  for(const [i,part] of parts.entries()){
   const label='Section '+(i+1)+' of '+parts.length;
   const progress=node('p',label+'…');el.append(progress);
   try{
    const j=await request({action:mode,text:part,style,consent:$(mode+'-consent').checked});
    progress.remove();
    heading(el,parts.length>1?label:mode==='paraphrase'?'Suggested revision':'Summary');
    formatted(el,j.answer);answers.push(j.answer);
    if(i===parts.length-1)para(el,j.notice,'privacy');
   }catch(error){
    progress.remove();
    if(!answers.length)throw error;
    para(el,'Incomplete summary. '+label+' failed. '+error.message,'error');break;
   }
  }
  window.ScholiExport.attach(el,{name:'scholi-'+mode,title:mode==='summarize'?'Academic summary':'Suggested revision'});
  });});
 form.addEventListener('reset',()=>out.replaceChildren());
}
$('gap-form').addEventListener('submit',e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');run(btn,$('gap-result'),async out=>{
 const j=await request({action:'literature',topic:$('gap-topic').value,from:$('gap-from').value,to:$('gap-to').value});
 out.replaceChildren();heading(out,'Candidate literature and limitations');para(out,j.notice,'privacy');
 if(j.failed?.length)para(out,'Unavailable indexes: '+j.failed.join(', '),'error');
 if(!j.sources?.length){para(out,'No relevant records found. This does not establish a research gap; adjust keywords and inspect other databases.');return;}
 for(const s of j.sources){const a=node('article');heading(a,s.title);para(a,(s.year||'Year not supplied')+' · '+s.provider+' · '+(s.abstract?'Abstract available':'Metadata only'),'privacy');if(s.reference)para(a,s.reference);if(s.metadataWarning)para(a,s.metadataWarning,'error');link(a,s.url,'Open publication ↗');{const row=node('div',undefined,'sc-copy');if(s.reference)row.append(copyBtn('Copy reference',s.reference));if(s.url)row.append(copyBtn('Copy link',s.url));a.append(row);}
 if(s.limitations?.length){heading(a,'Author-stated candidate passages');for(const p of s.limitations)a.append(node('blockquote',p));}else para(a,'No explicit limitation or future-research phrase identified in the retrieved abstract. Read the full paper.','privacy');out.append(a);}
 heading(out,'Build a defensible research gap');const list=node('ol');for(const t of ['Read the full papers and verify each author-stated limitation.','Compare populations, locations, methods, variables, outcomes and dates.','Formulate a tentative gap; search synonyms and adjacent topics in more databases.','Ask an adviser to verify novelty, feasibility and ethical requirements.'])list.append(node('li',t));out.append(list);
});});
