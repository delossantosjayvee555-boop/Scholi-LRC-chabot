'use strict';
/* Study Studio brain: indexed retrieval, follow-ups, document map, optional AI answers. */
(()=>{
const seg=window.Intl?.Segmenter?new Intl.Segmenter(undefined,{granularity:'word'}):null;
const SKIP=new Set([...STOP,...'what why how when where who does did explain give tell describe please about more ano bakit paano saan sino'.split(' ')]);
const tok=t=>{t=t.toLowerCase();const w=seg?[...seg.segment(t)].filter(x=>x.isWordLike).map(x=>x.segment):t.match(/[\p{L}\p{M}\p{N}]+/gu)||[];
 return w.filter(x=>x.length>(/^[a-zñ0-9]+$/.test(x)?2:1)&&!SKIP.has(x)).map(x=>/^[a-z]{5,}$/.test(x)?x.replace(/ies$/,'y').replace(/(ing|ed|s)$/,''):x)};
const CATS={Definitions:/\b(is defined|are defined|refers? to|means|is an?|are the|tumutukoy|ay isang)\b/i,Purpose:/\b(purpose|aims?|objectives?|this (study|paper|chapter)|layunin)\b/i,Process:/\b(first|second|then|next|finally|steps?|process|method|procedure)\b/i,'Causes and effects':/\b(because|causes?|effects?|leads? to|results? in|therefore|due to|dahil)\b/i,Examples:/\b(for example|for instance|such as|e\.g\.|halimbawa)/i,Findings:/\b(found|findings|results? (show|reveal)|revealed|concluded?)\b/i,Recommendations:/\b(recommend|should|suggests?|implications?)\b/i};
let cache=null,memory=[];
function index(){
 const key=docs.map(d=>d.parts.length).join("|");
 if(cache?.key===key&&docs.every((d,i)=>cache.sources[i]===d))return cache;
 memory=[];
 const S=[],seen=new Set(),post=new Map();
 for(const d of docs)for(const p of d.parts)for(const raw of p.text.replace(/-\n/g,'').replace(/\s+/g,' ').split(/(?<=[.!?])\s+|(?<=[。！？])/)){
  const s=raw.trim(),k=s.toLowerCase();
  if(s.length<25||s.length>600||seen.has(k)||/doi\.org|https?:\/\//.test(s)||(s.match(/\d/g)||[]).length>s.length*.3)continue;
  seen.add(k);const t=tok(s),i=S.length;S.push({s,d,at:p.at,t});
  for(const w of t){let m=post.get(w);if(!m)post.set(w,m=new Map());m.set(i,(m.get(i)||0)+1)}
 }
 const idf=w=>Math.log(1+S.length/((post.get(w)?.size||0)+1));
 const count=new Map();
 S.forEach(x=>x.t.forEach((w,i)=>{for(const g of [w,x.t[i+1]&&w+' '+x.t[i+1]])if(g&&!/^\d/.test(g))count.set(g,(count.get(g)||0)+1)}));
 const concepts=[...count].filter(([g,n])=>n>2||(n>1&&g.includes(' '))).map(([g,n])=>[g,n*g.split(' ').reduce((a,w)=>a+idf(w),0)]).sort((a,b)=>b[1]-a[1]).map(x=>x[0])
  .filter((g,i,a)=>!a.slice(0,i).some(h=>h.includes(g)||g.includes(h))).slice(0,15);
 S.forEach(x=>x.w=x.t.reduce((a,w)=>a+post.get(w).size,0)/Math.sqrt(x.t.length||1));
 return cache={key,sources:docs.slice(),S,post,idf,concepts};
}
function search(q,extra=[]){
 const {S,post,idf}=index(),score=new Map(),terms=new Map();
 tok(q).forEach(w=>terms.set(w,1));
 const follow=memory.length&&(terms.size<3||/\b(it|its|this|that|these|those|they|them|more|also|ito|iyan|niya|nila)\b/i.test(q));
 if(follow)tok(memory.at(-1).q).forEach(w=>terms.has(w)||terms.set(w,.5));
 extra.flatMap(tok).forEach(w=>terms.has(w)||terms.set(w,.8));
 for(let [w,weight] of terms){
  if(!post.has(w)&&w.length>4){const near=[...post.keys()].find(v=>v.startsWith(w.slice(0,5)));if(near){w=near;weight*=.7}}
  for(const [i,tf] of post.get(w)||[])score.set(i,(score.get(i)||0)+weight*idf(w)*tf*2.2/(tf+1.2));
 }
 const want=/^(what (is|are)|define|ano ang)/i.test(q)?'Definitions':/\bwhy\b|bakit/i.test(q)?'Causes and effects':/\bhow\b|paano/i.test(q)?'Process':/example|halimbawa/i.test(q)?'Examples':/finding|result/i.test(q)?'Findings':/recommend/i.test(q)?'Recommendations':null;
 return [...score].map(([i,v])=>[i,want&&CATS[want].test(S[i].s)?v*1.6:v]).sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>x[0]);
}
const overview=()=>{const {S}=index(),pick=new Set();
 for(const k of ['Purpose','Findings','Recommendations']){const x=S.filter(x=>CATS[k].test(x.s)).sort((a,b)=>b.w-a.w)[0];if(x)pick.add(x)}
 [...S].sort((a,b)=>b.w-a.w).some(x=>(pick.add(x),pick.size>=5));
 return [...pick].sort((a,b)=>S.indexOf(a)-S.indexOf(b))};
const para=(c,list)=>{const p=el('p');list.forEach(x=>p.append(x.s+' ',el('span','('+x.d.name+', '+x.at+') ','cite')));c.append(p)};
async function api(body){
 const r=await fetch('/api/study',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),j=await r.json().catch(()=>({}));
 if(!r.ok||typeof j.reply!=='string'||!j.reply.trim())throw new Error(j.error||'The AI is unavailable. Sign in on the chat page, then retry.');return j.reply||''}

const label=el('label',null,'chk'),ai=el('input');ai.type='checkbox';ai.id='aiAnswers';
label.append(ai,' AI answers: any language, follow-ups, general knowledge');
$('#allowExt').closest('section').append(label,el('p','Optional AI sends your question, recent answers and selected passages to the provider. Each batch of up to 10 questions uses one request. Leave unchecked to work locally.','note'));

function remember(card,entry){
 memory.push(entry);
 card.addEventListener('dismiss',()=>{memory=memory.filter(item=>item!==entry)},{once:true});
}
document.addEventListener('study-clear',()=>{memory=[];cache=null});
async function answer(q){
 const c=card(q);if(!docs.length){c.append(el('p','Add a source first.'));return}
 const {S,concepts}=index();let ids=search(q);
 if(ai.checked){
  const wait=el('p','Thinking…','note');c.append(wait);const generation=sessionGeneration;
  const history=memory.slice(-3);
  try{
   if(ids.length<3){const k=await api({mode:'terms',question:q,history,vocabulary:concepts});ids=search(q,k.split(/[,\n]/))}
   if(!c.isConnected||generation!==sessionGeneration)return;
   const picked=ids.length?ids.flatMap(i=>[S[i-1],S[i],S[i+1]].filter(x=>x?.d===S[i].d)):overview();
   const passages=[...new Set(picked)].map(x=>'['+x.at+'] '+x.s).join('\n').slice(0,9000);
   const reply=await api({mode:'answer',question:q,history,passages,level:$('#level').value});
   if(!c.isConnected||generation!==sessionGeneration)return;
   const p=el('p',reply);p.style.whiteSpace='pre-wrap';wait.replaceWith(p);c.append(el('span','AI answer · check it against your source','cite'));
   remember(c,{q,a:reply.slice(0,700)});
   return;
  }catch{
   if(!c.isConnected||generation!==sessionGeneration)return;
   ids=search(q);
   wait.textContent=ids.length?'AI unavailable. Showing matching passages from your sources.':'AI unavailable. No local passage matched. Try another keyword.';
   if(!ids.length)return;
  }
 }
 if(!ids.length){c.append(el('p','No passage matches. Try a key concept ('+concepts.slice(0,5).join(', ')+') or tick “AI answers” for other languages.'));return}
 const top=ids.slice(0,4).sort((a,b)=>a-b).map(i=>S[i]);
 para(c,top);button(c,'Save note',()=>{notes.push(top.map(x=>x.s).join(' '));say('Saved to notes.')});
 remember(c,{q,a:top.map(x=>x.s).join(' ').slice(0,700)});
}
const original=$('#ask').onsubmit;
$('#ask').onsubmit=e=>{if(mode()==='external')return original(e);e.preventDefault();const q=$('#q').value.trim();if(!q)return;$('#q').value='';answer(q);if(mode()==='combined')external(q)};
$('#wipe').addEventListener('click',()=>{cache=null;memory=[]});

const section=el('section'),b=el('button','🗺️ Document map');b.type='button';
b.append(el('small','Abstract, concepts, categories and index'));section.append(el('h3','Analyze'),b);$('#tools').prepend(section);
b.onclick=()=>{
 if(!docs.length){say('Add a source first.');return}
 const {S,post,concepts}=index(),c=card('Document map');
 c.append(el('h4','Abstract'));para(c,overview());
 c.append(el('h4','Key concepts'));
 concepts.slice(0,10).forEach(g=>{const hit=S.filter(x=>x.t.join(' ').includes(g)),x=hit.find(y=>CATS.Definitions.test(y.s))||hit[0];if(x){c.append(el('b',g));para(c,[x])}});
 c.append(el('h4','Outline by category'));
 for(const [name,re] of Object.entries(CATS)){const list=S.filter(x=>re.test(x.s)).sort((a,b)=>b.w-a.w).slice(0,3);if(!list.length)continue;const d=el('details');d.append(el('summary',name));para(d,list);c.append(d)}
 const d=el('details');d.append(el('summary','Index vocabulary'));
 [...post].filter(([w,m])=>m.size>1&&!/^\d/.test(w)).sort((a,b)=>b[1].size-a[1].size).slice(0,80).sort((a,b)=>a[0].localeCompare(b[0]))
  .forEach(([w,m])=>d.append(el('div',w+': '+[...new Set([...m.keys()].map(i=>S[i].at))].slice(0,8).join(', '))));
 c.append(d);
};
})();
