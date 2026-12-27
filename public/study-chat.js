/* Chat with your document. Loaded after study-studio.js and shares its globals (docs, chunks, words, stem, el, card, button). */
'use strict';
const SC={history:[],questions:[],lastQuery:'',busy:false};

/* ---------- understanding the request ---------- */
function scIntent(q){
 // A page number is never a requested question count.
 const s=q.toLowerCase().replace(/\b(?:pages?|pp?\.|pahina)\s*\d+(?:\s*(?:-|–|to)\s*\d+)?/g,' ')
  .replace(/(\d+)[-–]items?\b/g,'$1 items').replace(/\bmcqs?\b/g,'multiple choice questions');
 const n=/(\d{1,4})\s*(?:[\w/-]+\s+){0,4}?(?:questions?|items?|quiz|test|exam|tanong|katanungan)\b/.exec(s)||/(?:questions?|quiz|test|exam|tanong)\D{0,20}?(\d{1,4})\s*(?:items?)?/.exec(s);
 const make=/\b(give|provide|make|create|generate|prepare|write|list|formulate|construct|gumawa|gawa|gawan|gawin|igawa|magbigay|bigyan|ibigay)\b/.test(s)&&/\b(questions?|quiz|test|exam|items|tanong|katanungan)\b/.test(s);
 const about=/^(?:explain|answer|sagutin|ipaliwanag)\b.*(?:item|tanong|#)\s*\d/i.test(s)||/\b(answer|explain|sagutin|ipaliwanag)\b.*\b(question|number|no\.|#)/.test(s);
 if(!about&&(make||(n&&!/^\s*(what|why|how|who|when|where)\b/.test(s)))){
  const type=/multiple[- ]choice|\bmcq\b/.test(s)?'mc':/true\s*(or|\/)\s*false|tama o mali/.test(s)?'tf':/identification/.test(s)?'ident':/essay/.test(s)?'essay':/situation|scenario/.test(s)?'situational':/\bwh\b|wh[- ]questions?/.test(s)?'wh':'mixed';
  return {task:'questions',type,count:Math.min(500,Math.max(1,n?+n[1]:10)),ai:/\b(use|with|gamit(?:in)?)\b.{0,12}\bai\b/.test(s),offline:/\b(no ai|without ai|offline|walang ai)\b/.test(s)};
 }
 return {task:'answer'};
}
const scFollowUp=q=>words(q).length<3||/\b(it|its|they|them|their|this|that|these|those|he|she|above|previous|more|again|also|another|iyon|ito|niya|nila)\b|^(and|so|then|why|how about|what about|paano|bakit)\b/i.test(q);

/* ---------- finding the right parts of the document ---------- */
function scPages(q){
 const m=/\b(?:pages?|pp?\.|pahina)\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?/i.exec(q);
 return m?[+m[1],+(m[2]||m[1])]:null;
}
function scSpread(list,budget){
 const size=list.reduce((a,c)=>a+c.s.length,0);if(size<=budget)return list;
 const want=Math.max(1,Math.floor(budget/(size/list.length)));
 return Array.from({length:want},(_,i)=>list[Math.floor(i*list.length/want)]);
}
/* Overview requests read every section: the strongest sentences from first page to last, packed with page labels. */
function scDigest(all,budget){
 const groups=[];
 for(const x of SE.digest(SE.sentences(docs),budget-600)){const last=groups.at(-1);
  if(last&&last.d===x.d&&last.s.length<1100){last.s+=' '+x.s;last.to=x.at}else groups.push({s:x.s,d:x.d,from:x.at,to:x.at})}
 const out=groups.map(g=>({s:g.s,d:g.d,at:g.from===g.to?g.from:g.from+' to '+g.to}));
 return out.length?out:scSpread(all,budget);
}
function scFit(list,budget){const out=[];let used=0;for(const c of list){if(used+c.s.length>budget)continue;used+=c.s.length;out.push(c)}return out}
function scSelect(all,query,budget=12000){
 const range=scPages(query);
 if(range){const inside=all.filter(c=>{const n=/^p\. (\d+)/.exec(c.at);return n&&+n[1]>=range[0]&&+n[1]<=range[1]});return scFit(scSpread(inside,budget),budget)}
 const q=[...new Set(words(query).map(stem))],toks=all.map(c=>words(c.s).map(stem)),df={};
 toks.forEach(t=>new Set(t).forEach(w=>df[w]=(df[w]||0)+1));
 const avg=toks.reduce((a,t)=>a+t.length,0)/(toks.length||1);
 const ranked=toks.map((t,i)=>{let v=0;for(const w of q){const tf=t.filter(x=>x===w).length;if(tf)v+=Math.log(1+(all.length-df[w]+.5)/(df[w]+.5))*tf*2.2/(tf+1.2*(.25+.75*t.length/avg))}return{i,v}}).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
 const overview=/\b(summar|overview|main (idea|point|topic)|about|whole|entire|conclusion|theme|buod|tungkol)/i.test(query);
 if(overview||!ranked.length){
  const whole=all.map(c=>c.s.length).reduce((a,b)=>a+b,0);
  return whole<=budget?all:scDigest(all,budget);
 }
 const pick=new Set();ranked.slice(0,7).forEach(x=>pick.add(x.i));
 ranked.slice(0,4).forEach(x=>{if(x.i>0)pick.add(x.i-1);if(x.i+1<all.length)pick.add(x.i+1)});
 for(let k=0;k<6&&k<all.length;k++)pick.add(Math.floor(k*all.length/Math.min(6,all.length)));
 return scFit([...pick].map(i=>all[i]),budget).sort((a,b)=>all.indexOf(a)-all.indexOf(b));
}
const scNumbered=list=>(list.length>30?Array.from({length:30},(_,i)=>list[Math.round(i*(list.length-1)/29)]):list).map((c,i)=>({id:i+1,file:c.d.name,at:c.at,text:clean(c.s)}));

/* ---------- tidy output, built with text nodes only (no HTML from the AI) ---------- */
const scCite=(text,used)=>text.replace(/\[?\bS(\d+)\b\]?(?:\s*,\s*\[?S(\d+)\b\]?)*/g,m=>{
 const where=[...new Set((m.match(/\d+/g)||[]).map(n=>used[n-1]).filter(Boolean).map(p=>(docs.length>1?p.file+', ':'')+p.at))];
 return where.length?'('+where.join('; ')+')':'';
});
function scRich(node,text){text.split(/\*\*(.+?)\*\*/g).forEach((t,i)=>{if(t)node.append(i%2?el('strong',t):document.createTextNode(t))})}
function scRender(box,text){
 let list=null;
 for(const raw of text.split('\n')){
  const line=raw.trim();if(!line){list=null;continue}
  const h=/^#{1,6}\s+(.*)/.exec(line),b=/^[-*•]\s+(.*)/.exec(line),n=/^(\d+)[.)]\s+(.*)/.exec(line);
  if(h){list=null;box.append(el('h4',h[1].replace(/\*\*/g,'')))}
  else if(b||n){const tag=b?'UL':'OL';if(!list||list.tagName!==tag){list=el(tag);if(n)list.start=+n[1];box.append(list)}const li=el('li');scRich(li,b?b[1]:n[2]);list.append(li)}
  else{list=null;const p=el('p');scRich(p,line);box.append(p)}
 }
}
function scParse(reply){
 return reply.replace(/\*\*/g,'').split(/\n(?=\s*(?:\d+[.)]\s*)?Q(?:uestion)?\s*\d*\s*:)/i).map(block=>{
  const item={q:'',options:[],answer:'',source:''};let field='';
  for(const raw of block.split('\n')){
   const line=raw.trim();if(!line||/^-{3,}$/.test(line))continue;let m;
   if(m=/^(?:\d+[.)]\s*)?Q(?:uestion)?\s*\d*\s*:\s*(.*)/i.exec(line)){item.q=m[1];field='q'}
   else if(m=/^ANSWER\s*:\s*(.*)/i.exec(line)){item.answer=m[1];field='answer'}
   else if(m=/^SOURCE\s*:\s*(.*)/i.exec(line)){item.source=m[1];field=''}
   else if(field!=='answer'&&(m=/^([A-D])[.)]\s+(.*)/.exec(line)))item.options.push(m[1]+'. '+m[2]);
   else if(field)item[field]+=(item[field]?' ':'')+line;
  }
  return item;
 }).filter(x=>x.q&&x.answer);
}
const scSheet=(items,key)=>items.map((x,i)=>(i+1)+'. '+x.q+(x.options.length?'\n   '+x.options.join('\n   '):'')).join('\n\n')+(key?'\n\nANSWER KEY\n'+items.map((x,i)=>(i+1)+'. '+x.answer+(x.where?' '+x.where:'')).join('\n'):'');
function scTools(c,text,name){
 button(c,'Copy',()=>navigator.clipboard.writeText(text).then(()=>say('Copied.'),()=>say('Could not copy.')));
 button(c,'Download',()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)});
}

/* ---------- talking to the server ---------- */
async function scAsk(body){
 const r=await fetch('/api/study',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...body,question:clean(body.question),passages:body.passages.slice(0,30).map(({id,text,at})=>({id,text,at})),history:body.history?.map(h=>({...h,content:clean(h.content)})),avoid:body.avoid?.slice(-20).map(t=>clean(t).slice(0,120))}),signal:AbortSignal.timeout(58000)});
 const j=await r.json().catch(()=>({}));
 if(!r.ok||typeof j.reply!=='string'||!j.reply.trim())throw Object.assign(new Error('AI unavailable. Using local material.'),{signin:!!j.signin||r.status===401});
 return j.reply;
}
function scError(c,err){
 c.append(el('p',err.message||'Something went wrong.','note'));
 if(err.signin){const a=el('a','Sign in on the chatbot page (opens a new tab, your files stay here)');a.href='/';a.target='_blank';a.rel='noopener';c.append(a,el('p','After signing in, ask again.','note'))}
}
function scConsent(){
 return $('#aiAnswers').checked;
}

function scLang(q){const found=SE.language(q);return found==='English'?$('#lang').value:found}
function scPool(q){
 const range=scPages(q);if(!range)return SE.sentences(docs);
 return SE.sentences(docs.map(d=>({name:d.name,parts:d.parts.filter(x=>{const n=/^p\. (\d+)/.exec(x.at);return n&&+n[1]>=range[0]&&+n[1]<=range[1]})})));
}
const scKey=x=>x.q+' '+x.options.join(' ')+' '+x.answer;

function scGenerate(pool,settings,card){
 if(pool.length<200||typeof Worker==='undefined')return SE.questions(pool,settings);
 return new Promise((resolve,reject)=>{
  const worker=new Worker('/study-questions-worker.js?v=2');
  const cancel=()=>finish([]);
  function finish(items){
   worker.terminate();
   clearTimeout(timer);
   document.removeEventListener('study-clear',cancel);
   card.removeEventListener('dismiss',cancel);
   if(items)resolve(items);else reject(Error('Question worker unavailable'));
  }
  const timer=setTimeout(()=>finish(null),60000);
  card.addEventListener('dismiss',cancel);
  document.addEventListener('study-clear',cancel);
  worker.onmessage=e=>finish(e.data);
  worker.onerror=()=>finish(null);
  worker.postMessage({sentences:pool.map(({s,at,d})=>({s,at,d:{name:d.name}})),settings});
 });
}
async function scQuestions(q,intent,c,live){
 const status=el('p','Reading every page…','note');c.append(status);
 const lang=scLang(q),pool=scPool(q),items=[];let failure;
 // AI writes small sets (and essay or situational items). Large sets are written on this device: no quota, no time-outs.
 const hard=intent.type==='situational'||intent.type==='essay';
 const useAI=!intent.offline&&(intent.count<=20||hard||intent.ai)&&await scConsent();
 if(!live())return;
 const aiTarget=useAI?Math.min(intent.count,50):0;
 if(aiTarget){
  const all=chunks(),range=scPages(q),source=range?scSelect(all,q,1e9):all,batches=Math.ceil(aiTarget/10);
  for(let b=0;b<batches&&scConsent()&&items.length<aiTarget&&live();b++){
   const whole=source.slice(Math.floor(b*source.length/batches),Math.ceil((b+1)*source.length/batches));
   const part=whole.length?whole:source,size=part.reduce((a,x)=>a+x.s.length,0);
   const passages=scNumbered(size<=12000?part:scFit(scSpread(part,12000),12000)),want=Math.min(10,aiTarget-items.length);
   status.textContent='Writing questions with AI… '+items.length+' of '+intent.count+' ready';
   try{
    const reply=await scAsk({task:'questions',question:q.slice(0,600),count:want,type:intent.type,level:$('#level').value,lang,passages,avoid:items.map(x=>x.q)});
    for(const x of scParse(reply)){
     const ids=x.source.match(/\d+/g);
     if(!ids?.length||ids.some(id=>!passages[Number(id)-1]))continue;
     x.where=scCite(ids.map(id=>'S'+id).join(', '),passages);
     if(items.length<aiTarget)items.push(x);
    }
    items.splice(0,items.length,...SE.unique(items,scKey,.75));
   }catch(err){failure=err;break}
  }
 }
 if(!live())return;
 const fromAI=items.length;
 if(items.length<intent.count){
  status.textContent='Writing questions on this device…';await new Promise(ok=>setTimeout(ok,30));
  if(!live())return;
  const local=await scGenerate(pool,{count:intent.count+20,type:intent.type,lang},c);
  if(!live())return;
  const taken=new Set(SE.unique([...items,...local],scKey,.75));
  const extra=local.filter(x=>taken.has(x)),need=intent.count-items.length;
  const picked=extra.length>need?Array.from({length:need},(_,i)=>extra[Math.floor(i*extra.length/need)]):extra;
  items.push(...picked.map(x=>({...x,where:'('+(docs.length>1?x.file+', ':'')+x.at+')'})));
 }
 status.remove();if(!live())return;
 if(!items.length){scError(c,{message:'No usable questions were generated. Check the extracted text or add a longer passage.',signin:failure?.signin});return}
 SC.questions=items;SC.lastSet=c;
 const ol=el('ol',null,'sc-questions');
 items.forEach(x=>{const li=el('li',x.q);if(x.options.length){const ul=el('ul');x.options.forEach(o=>ul.append(el('li',o)));li.append(ul)}ol.append(li)});
 const key=el('details'),answers=el('ol');key.append(el('summary','Answer key'),answers);
 items.forEach(x=>{const li=el('li',x.answer+' ');li.append(el('span',x.where,'cite'));answers.append(li)});
 c.append(el('p',items.length+' questions · '+fromAI+' written by AI · '+(items.length-fromAI)+' written on this device','note'),ol,key);
 if(items.length<intent.count)c.append(el('p','You asked for '+intent.count+'. The text supports '+items.length+' without repeating a fact. Add more files or use a longer document.'+(failure?' AI unavailable.':''),'note'));
 if(items.length>fromAI)c.append(el('p',(lang==='English'?'':'The question wording is in Filipino; quoted text stays in the language of your document. ')+'Device-written questions come straight from sentences in your file. Read through them before using them in class.','note'));
 const noKey=/without (the )?(answers?|answer key)|no answers?|walang sagot/i.test(q);if(noKey)key.remove();
 scTools(c,scSheet(items,!noKey),'questions.txt');
 SC.history.push({role:'user',content:q.slice(0,600)},{role:'assistant',content:scSheet(items.slice(0,8),true).slice(0,1200)});
}

/* No AI: the best matching sentences, organised, in the document's own words. */
function scLocal(c,q,query){
 const found=SE.answer(scPool(q),query),tl=scLang(q)!=='English';
 if(!found.length){c.append(el('p',tl?'Wala akong nakitang tugmang bahagi sa dokumento. Subukang gamitin ang mga salitang nasa file.':'I found no matching sentence in the document. Try words that appear in the file.'));return ''}
 const where=x=>(docs.length>1?x.d.name+', ':'')+x.at,line=x=>{const n=el('p',x.s+' ');n.append(el('span',where(x),'cite'));return n};
 c.append(el('h4',tl?'Pinakamalapit na sagot':'Closest answer'),line(found[0]));
 if(found.length>1){const ul=el('ul');found.slice(1).forEach(x=>{const li=el('li',x.s+' ');li.append(el('span',where(x),'cite'));ul.append(li)});c.append(el('h4',tl?'Kaugnay na detalye':'Related details'),ul)}
 c.append(el('p',tl?'Sinagot sa device na ito gamit ang mismong pangungusap ng dokumento (walang AI).':'Answered on this device with the document’s own sentences (no AI).','note'));
 scTools(c,q+'\n\n'+found.map(x=>x.s+' ('+where(x)+')').join('\n'),'answer.txt');
 return found[0].s;
}

const rangeQuery=(q,query)=>scPages(q)?q:SE.expand(query);
async function scAnswer(q,c,live){
 const all=chunks(),follow=SC.lastQuery&&scFollowUp(q);
 let asked=q;
 const ref=/(?:question|number|item|no\.|#|bilang|tanong)\s*(\d{1,3})\b/i.exec(q),item=ref&&SC.questions[ref[1]-1];
 if(item)asked=(q+'\n(Question '+ref[1]+' was: '+item.q+' '+item.options.join(' ')+' | keyed answer: '+item.answer+')').slice(0,600);
 const query=item?item.q+' '+item.answer:follow&&!scPages(q)?SC.lastQuery+' '+q:q;
 SC.lastQuery=query.slice(0,300);
 const allowed=!/\b(no ai|without ai|offline|walang ai)\b/i.test(q)&&await scConsent();
 if(!live())return;
 if(!allowed){scLocal(c,q,query);return}
 const passages=scNumbered(scSelect(all,rangeQuery(q,query))),status=el('p','Reading your document…','note');c.append(status);
 try{
  const reply=await scAsk({task:'answer',question:asked,history:SC.history,level:$('#level').value,lang:scLang(q),passages});
  if(!live())return;status.remove();
  const tidy=scCite(reply,passages);scRender(c,tidy);
  const src=el('details');src.append(el('summary','Passages consulted'));passages.forEach(p=>{const x=el('p',p.text+' ');x.append(el('span',p.file+' · '+p.at,'cite'));src.append(x)});c.append(src);
  scTools(c,q+'\n\n'+tidy,'answer.txt');
  SC.history.push({role:'user',content:q},{role:'assistant',content:reply.slice(0,1200)});
 }catch(err){if(live()){status.remove();scError(c,{message:'AI unavailable. Showing local matches.',signin:err.signin});scLocal(c,q,query)}}
}

// Preserve the existing indexed chat and external search, including streaming outage recovery.
const indexedSubmit=$('#ask').onsubmit;
function resetStudyChat(){
 SC.history=[];SC.questions=[];SC.lastQuery='';SC.sources=[];SC.busy=false;SC.turn=null;SC.lastSet=null;
}
if(typeof document!=='undefined')document.addEventListener('study-clear',resetStudyChat);
$('#ask').onsubmit=async e=>{
 const q=$('#q').value.trim();
 if(!q||!docs.length||mode()==='external')return indexedSubmit(e);
 if(SC.sources?.length!==docs.length||docs.some((d,i)=>SC.sources[i]!==d)){
  resetStudyChat();SC.sources=docs.slice();
 }
 const intent=scIntent(q),range=scPages(q);
 const follow=SC.questions.length&&/(?:question|number|item|no\.|#|bilang|tanong)\s*\d+/i.test(q);
 const special=intent.task==='questions'||follow||range||/\b(offline|without ai|no ai|walang ai|use ai|buod)\b/i.test(q);
 if(!special)return indexedSubmit(e);
 e.preventDefault();
 if(SC.busy){say('Finishing your previous request…');return}
 const c=card(q),generation=sessionGeneration;
 $('#q').value='';c.classList.add('sc');
 SC.busy=true;SC.turn=c;
 const live=()=>SC.turn===c&&c.isConnected&&generation===sessionGeneration&&SC.sources.length===docs.length&&docs.every((d,i)=>SC.sources[i]===d);
 c.addEventListener('dismiss',()=>{if(SC.turn===c||SC.lastSet===c)resetStudyChat()},{once:true});
 try{
  if(range&&!scPool(q).length){c.append(el('p','No readable text in that page range. Check the extracted pages.'));return}
  if(intent.task==='questions')await scQuestions(q,intent,c,live);
  else if(follow&&!scConsent()){
   const n=Number(q.match(/(?:question|number|item|no\.|#|bilang|tanong)\s*(\d+)/i)[1]);
   const item=SC.questions[n-1];
   c.append(el('p',item?item.q+' — '+item.answer+' '+item.where:'That item is not in the last set.'));
  }else await scAnswer(q,c,live);
  if(live())SC.history=SC.history.slice(-4);
 }catch{if(live())c.append(el('p','Unable to prepare this result. Try a smaller page range.'))}
 finally{if(SC.turn===c)SC.busy=false}
};
