/* On-device study engine: reads every page, writes questions and finds answers with no AI and no network.
 * Pure functions (no DOM). Loaded before study-chat.js. */
'use strict';
const SE=(()=>{
 const EN='a an the and or but of to in on at for with from by as is are was were be been being has have had do does did not no it its this that these those there their they them he she his her we our you your i can could will would shall should may might must also than then so such which who whom whose what when where why how if into about over under between after before during each other some any all more most very just only same own both few many much one two';
 const TL='ang mga ng sa na at ay si ni kay sina nina kina ito iyon iyan dito doon rin din lang lamang pa po ba kung kapag dahil para upang nang hindi may mayroon wala siya sila kami tayo kayo ako ka ko mo niya nila namin natin ninyo isang isa nito niyan noon pero ngunit subalit o man mas pinaka kaysa habang tungkol mula hanggang bilang kanilang kanyang aking iyong ating amin atin akin iyo kanila kanya';
 const STOP=new Set((EN+' '+TL).split(' '));
 const tokens=t=>(String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!STOP.has(w)&&(w.length>2||/\d/.test(w)));
 const stem=w=>w.length>4?w.replace(/(ing|ed|es|s)$/,''):w;

 /* ---------- languages ---------- */
 const MARK=new Set('ang mga ng sa ano anong bakit paano sino sinong saan kailan alin ilan gumawa gawan bigyan magbigay tanong katanungan ipaliwanag ibigay tungkol ba po nga kay ayon naman kung dahil ito mo ko niya sagot sagutin buod'.split(' '));
 function language(text){
  const w=String(text).toLowerCase().match(/[a-zñ]+/g)||[];
  const tl=w.filter(x=>MARK.has(x)).length,en=w.filter(x=>/^(the|is|are|what|why|how|who|when|where|give|make|create|questions?|about|of|and|does|explain|from)$/.test(x)).length;
  return !tl?'English':en>=2?'Taglish':'Filipino';
 }
 /* Small school-vocabulary bridge so a Filipino question can find English passages, and the reverse. */
 const PAIRS='halaman:plant hayop:animal tubig:water araw:sun,day liwanag:light hangin:air lupa:soil,land,earth bahay:house,home paaralan:school guro:teacher mag-aaral:student,learner estudyante:student aklat:book aklatan:library pamahalaan:government batas:law bansa:country,nation kasaysayan:history lipunan:society ekonomiya:economy kultura:culture wika:language agham:science matematika:mathematics kalusugan:health pagkain:food sakit:disease,illness katawan:body puso:heart utak:brain dugo:blood pamilya:family komunidad:community kapaligiran:environment klima:climate panahon:weather,time,period bagyo:typhoon,storm baha:flood lindol:earthquake bulkan:volcano dagat:sea ilog:river bundok:mountain isla:island digmaan:war kalayaan:freedom,independence himagsikan:revolution layunin:objective,purpose,goal sanhi:cause dahilan:cause,reason bunga:effect,result epekto:effect resulta:result,finding paraan:method,way hakbang:step,process proseso:process uri:type,kind halimbawa:example kahulugan:meaning,definition katangian:characteristic,feature pagkakaiba:difference pagkakatulad:similarity kahalagahan:importance mahalaga:important suliranin:problem problema:problem solusyon:solution pag-aaral:study,research pananaliksik:research konklusyon:conclusion rekomendasyon:recommendation datos:data bahagi:part enerhiya:energy init:heat hininga:breath buhay:life tao:people,human bata:child kabataan:youth trabaho:work pera:money kalakalan:trade relihiyon:religion sining:art panitikan:literature tula:poem kuwento:story tauhan:character tagpuan:setting';
 const BRIDGE={};
 for(const pair of PAIRS.split(' ')){const [tl,en]=pair.split(':');for(const e of en.split(',')){(BRIDGE[tl]||=[]).push(e);(BRIDGE[e]||=[]).push(tl)}}
 const expand=query=>{const raw=String(query).toLowerCase().match(/[\p{L}-]+/gu)||[];return query+' '+raw.flatMap(w=>BRIDGE[w]||BRIDGE[w.replace(/s$/,'')]||[]).join(' ')};

 /* ---------- reading every sentence ---------- */
 function cleanParts(parts){
  // Drop running headers, footers and page numbers: short lines that repeat on many pages.
  const count=new Map(),norm=l=>l.trim().toLowerCase().replace(/\d+/g,'#');
  const edge=(lines,i)=>i<2||i>=lines.length-2;
  for(const p of parts){const lines=p.text.split('\n');for(const l of new Set(lines.filter((_,i)=>edge(lines,i)).map(norm)))if(l&&l.length<90)count.set(l,(count.get(l)||0)+1)}
  const limit=Math.max(3,parts.length*.4);
  return parts.map(p=>{const lines=p.text.split('\n');return {at:p.at,text:lines.filter((l,i)=>{const k=norm(l);return !/^#?$/.test(k)&&!(edge(lines,i)&&!/[.!?]$/.test(k)&&(count.get(k)||0)>=limit)}).join('\n')}});
 }
 /* A short unpunctuated line between sentences is a heading: close it so it does not merge into the next sentence. */
 function headings(text){
  const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
  return lines.map((l,i)=>l.length<=50&&l.split(' ').length<=7&&!/[.,;:!?-]$/.test(l)&&/^\p{Lu}/u.test(l)&&(!i||/[.!?]$/.test(lines[i-1]))&&/^\p{Lu}/u.test(lines[i+1]||'')?l+'.':l).join('\n');
 }
 const ABBR=/\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|Fig|No|vs|etc|e\.g|i\.e|al|Gen|Sen|Rep|Gov|Atty|Engr|Hon|Mt|[A-Z])\.\s/g;
 function split(text){
  const flat=headings(text).replace(/(\p{L})-\n(\p{Ll})/gu,'$1$2')
   .replace(/\n\s*(?:[•▪●◦*-]|\d+[.)])\s+/g,'. ').replace(/\s+/g,' ').replace(ABBR,m=>m.replace('. ','.\u0001'));
  return flat.split(/(?<=[.!?]["”)]?)\s+(?=["“(]?[\p{Lu}\d])/u).map(s=>s.replace(/\u0001/g,' ').replace(/^[.\s]+/,'').trim()).filter(Boolean);
 }
 function sentences(docs){
  const out=[];
  for(const d of docs){
   let carry='',carryAt='';
   for(const p of cleanParts(d.parts)){
    const list=split((carry?carry+' ':'')+p.text);
    const first=carry?carryAt:p.at;carry='';
    if(list.length&&!/[.!?]["”)]?$/.test(list.at(-1))&&/^p\. /.test(p.at)&&list.at(-1).length<300){carry=list.pop();carryAt=p.at}
    list.forEach((s,i)=>out.push({s,d,at:i?p.at:first}));
   }
   if(carry)out.push({s:carry,d,at:carryAt});
  }
  return out;
 }
 const usable=x=>{const n=x.s.split(' ').length;return n>=6&&n<=60&&x.s.length<=420&&!/https?:|www\.|©|ISBN|\.{4,}|\?$/.test(x.s)&&(x.s.match(/\p{L}/gu)||[]).length>x.s.length*.6};
 const similar=(a,b)=>{let both=0;for(const w of a)if(b.has(w))both++;return both/(a.size+b.size-both||1)};
 /** Keep one of every group of near-identical sentences or questions. */
 function unique(list,text,threshold=.7){
  const out=[],sets=[],index=new Map();
  for(const item of list){
   const set=new Set(tokens(text(item)).map(stem));if(!set.size)continue;
   const near=new Set();for(const w of set)for(const i of index.get(w)||[])near.add(i);
   if([...near].some(i=>similar(set,sets[i])>=threshold))continue;
   for(const w of set)(index.get(w)||index.set(w,[]).get(w)).push(sets.length);
   sets.push(set);out.push(item);
  }
  return out;
 }
 const frequencies=list=>{const f=new Map();for(const x of list)for(const w of new Set(tokens(x.s)))f.set(w,(f.get(w)||0)+1);return f};
 const weight=(x,f)=>{const t=tokens(x.s);return t.reduce((a,w)=>a+Math.log(1+(f.get(w)||0)),0)/Math.sqrt(t.length||1)+(/\b(is|are|refers to|means|defined|because|causes?|results?|called|known as|ay tumutukoy|tinatawag|dahil)\b/i.test(x.s)?2:0)};
 /** The strongest sentences from every section, first page to last, in reading order. */
 function digest(list,budget=11000){
  const good=list.filter(usable);if(!good.length)return [];
  const f=frequencies(good),slots=Math.min(good.length,Math.max(1,Math.floor(budget/170)));
  const out=[];let used=0;
  for(let i=0;i<slots;i++){
   const part=good.slice(Math.floor(i*good.length/slots),Math.floor((i+1)*good.length/slots));
   const top=part.reduce((a,b)=>weight(b,f)>weight(a,f)?b:a,part[0]);
   if(top&&used+top.s.length<=budget){used+=top.s.length;out.push(top)}
  }
  return out;
 }

 /* ---------- writing questions ---------- */
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const blank=(s,term)=>s.replace(new RegExp('(?<![\\p{L}\\p{N}])'+esc(term)+'(?![\\p{L}\\p{N}])','giu'),'_____');
 const kindOf=a=>/^(1[5-9]|20)\d\d$/.test(a)?'year':/^\d/.test(a)?'number':/^\p{Lu}/u.test(a)?'name':'term';
 function keyTerm(x,f,total){
  const year=/\b(1[5-9]\d\d|20\d\d)\b/.exec(x.s);if(year)return year[1];
  const names=[...x.s.matchAll(/(?<=[\p{Ll},;] )\p{Lu}[\p{L}’'-]+(?: (?:of |de |ng )?\p{Lu}[\p{L}’'-]+)*/gu)].map(m=>m[0]).filter(n=>!STOP.has(n.toLowerCase()));
  if(names.length)return names.sort((a,b)=>b.length-a.length)[0];
  const num=/\b\d+(?:[.,]\d+)*(?:\s?(?:%|percent|porsiyento|million|billion|days?|years?|km|kg|cm))?/.exec(x.s);if(num)return num[0];
  return tokens(x.s).filter(w=>w.length>4&&!/^\d/.test(w)&&!/(ly|ing|ed)$/.test(w)&&(f.get(w)||0)<Math.max(3,total*.3)).sort((a,b)=>(f.get(b)||0)-(f.get(a)||0)||b.length-a.length)[0];
 }
 function definition(s){
  const m=/^((?:An? |The |Ang )?[\p{L}\d’' -]{3,60}?) (is|are|refers to|means|is defined as|ay tumutukoy sa|ay) (.{15,})$/u.exec(s);
  if(!m||m[1].split(' ').length>6||/^(it|this|that|these|those|there|he|she|they|which|one|ito|siya|sila|isa)\b/i.test(m[1]))return null;
  if(m[2]==='is'||m[2]==='are'){if(!/^(an?|the|one|any|the process|the study)\b/i.test(m[3]))return null}
  return {term:m[1].replace(/^(An? |The |Ang )/,''),meaning:m[3].replace(/[.!]$/,'')};
 }
 const shuffle=(a,random)=>a.map(v=>[random(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]);
 const SAY={
  en:{blank:'Fill in the blank: ',year:'In what year? ',number:'How many or how much? ',name:'Who or what is missing? ',what:t=>'What is meant by “'+t+'”?',term:'Which term is described here? ',why:'Why? Give the reason the document states for this: ',how:'How? Explain the way the document says this happens: ',tf:'True or False: ',yes:'True',no:'False. The correct term is ',mc:'Choose the best answer: ',essay:t=>'Explain in your own words what the document says about “'+t+'”.'},
  tl:{blank:'Punan ang patlang: ',year:'Anong taon? ',number:'Ilan o gaano karami? ',name:'Sino o ano ang nawawala? ',what:t=>'Ano ang ibig sabihin ng “'+t+'”?',term:'Anong termino ang inilalarawan? ',why:'Bakit? Ibigay ang dahilang sinabi sa dokumento: ',how:'Paano? Ipaliwanag kung paano ito nangyayari ayon sa dokumento: ',tf:'Tama o Mali: ',yes:'Tama',no:'Mali. Ang tamang salita ay ',mc:'Piliin ang tamang sagot: ',essay:t=>'Ipaliwanag sa sariling salita ang sinasabi ng dokumento tungkol sa “'+t+'”.'}
 };
 /** One question per sentence, spread evenly from the first page to the last. */
 function questions(list,{count=20,type='mixed',lang='English',avoid=[],random=Math.random}={}){
  const say=lang==='English'?SAY.en:SAY.tl;
  const good=unique(list.filter(usable),x=>x.s),f=frequencies(good);
  const pools={};
  for(const x of good){const t=keyTerm(x,f,good.length);if(t)(pools[kindOf(t)]||=new Map()).set(t.toLowerCase(),t)}
  const others=(answer,k)=>shuffle([...(pools[k]?.values()||[])].filter(t=>{const a=t.toLowerCase(),b=answer.toLowerCase();return !a.includes(b)&&!b.includes(a)}),random);
  let turn=0;
  function make(x){
   const def=definition(x.s),answer=keyTerm(x,f,good.length),kind=answer&&kindOf(answer);
   const why=/^(.{20,}?),? (?:because|due to|dahil sa|dahil|sapagkat) (.{8,}?)[.!]?$/i.exec(x.s),how=/^(.{20,}?),? (?:through|by means of|sa pamamagitan ng|by (?=\p{L}+ing\b))\s*(.{8,}?)[.!]?$/iu.exec(x.s);
   const cloze=()=>answer&&{q:(kind==='term'?say.blank:say[kind])+'“'+blank(x.s,answer)+'”',answer};
   const mc=()=>{if(!answer)return null;const wrong=others(answer,kind).slice(0,3);if(wrong.length<3)return null;
    const all=shuffle([answer,...wrong],random);return {q:say.mc+'“'+blank(x.s,answer)+'”',options:all.map((o,i)=>'ABCD'[i]+'. '+o),answer:'ABCD'[all.indexOf(answer)]+'. '+answer}};
   const tf=()=>{if(!answer||turn++%2)return {q:say.tf+x.s,answer:say.yes};const other=others(answer,kind).find(o=>!x.s.toLowerCase().includes(o.toLowerCase()));
    return other?{q:say.tf+blank(x.s,answer).replace(/_____/g,other),answer:say.no+answer+'.'}:{q:say.tf+x.s,answer:say.yes}};
   const wh=()=>why?{q:say.why+'“'+why[1]+'”',answer:why[2]}:how?{q:say.how+'“'+how[1]+'”',answer:how[2]}:def?{q:say.what(def.term),answer:def.meaning}:cloze();
   const ident=()=>def?{q:say.term+'“'+def.meaning+'”',answer:def.term}:cloze();
   const essay=()=>answer&&{q:say.essay(def?def.term:answer),answer:x.s};
   const by={wh,mc,tf,ident,essay,situational:wh};
   if(by[type])return by[type]();
   const cycle=[wh,mc,tf,ident];
   for(let i=0,start=turn++;i<cycle.length;i++){const made=cycle[(start+i)%cycle.length]();if(made)return made}
   return null;
  }
  // Split the document into `count` equal stretches, take the best sentence of each, then fill from the rest.
  const slots=Math.min(count,good.length),queue=[],later=[];
  for(let i=0;i<slots;i++){
   const part=good.slice(Math.floor(i*good.length/slots),Math.floor((i+1)*good.length/slots)).sort((a,b)=>weight(b,f)-weight(a,f));
   if(part.length){queue.push(part[0]);later.push(part.slice(1))}
  }
  for(let r=0;later.some(p=>p.length>r);r++)for(const p of later)if(p[r])queue.push(p[r]);
  const out=[],spare=[],seen=new Set(avoid.map(a=>a.toLowerCase())),answers=new Map();
  for(const x of queue){
   if(out.length>=count)break;
   const item=make(x);if(!item||seen.has(item.q.toLowerCase()))continue;
   const key=item.answer.toLowerCase(),made={options:[],...item,at:x.at,file:x.d.name,order:good.indexOf(x)};
   seen.add(item.q.toLowerCase());
   // Prefer variety of answers; a fourth question with the same answer waits until the others run out.
   if(type!=='tf'&&!/^[a-d]\. /.test(key)&&(answers.get(key)||0)>=3){spare.push(made);continue}
   answers.set(key,(answers.get(key)||0)+1);out.push(made);
  }
  out.push(...spare.slice(0,Math.max(0,count-out.length)));
  return out.sort((a,b)=>a.order-b.order);
 }

 /* ---------- answering without AI: the document's own sentences, organised ---------- */
 function answer(list,query,limit=6){
  const good=unique(list.filter(x=>x.s.length>25&&x.s.length<500),x=>x.s,.85);
  const q=[...new Set(tokens(expand(query)).map(stem))];
  if(!q.length||!good.length)return [];
  const sets=good.map(x=>tokens(x.s).map(stem)),df=frequencies(good.map((x,i)=>({s:sets[i].join(' ')})));
  const cue=/^\s*(why|bakit)/i.test(query)?/\b(because|due to|since|dahil|sapagkat|reason)\b/i:/^\s*(how|paano)/i.test(query)?/\b(by|through|process|first|then|step|pamamagitan)\b/i:/^\s*(when|kailan)/i.test(query)?/\b(1[5-9]\d\d|20\d\d|january|february|march|april|may|june|july|august|september|october|november|december)\b/i:/^\s*(where|saan)/i.test(query)?/\b(in|at|sa)\s+\p{Lu}/u:/^\s*(who|sino)/i.test(query)?/(?<=\p{Ll} )\p{Lu}\p{L}+/u:/^\s*(what|ano)/i.test(query)?/\b(is|are|refers to|means|ay|tumutukoy)\b/i:null;
  return good.map((x,i)=>{let v=0,hit=0;for(const w of q){if(sets[i].includes(w)){hit++;v+=Math.log(1+good.length/(df.get(w)||1))}}if(hit&&cue?.test(x.s))v*=1.6;return {...x,v,hit}})
   .filter(x=>x.hit).sort((a,b)=>b.v-a.v).slice(0,limit);
 }
 return {tokens,language,expand,sentences,unique,digest,questions,answer};
})();
if(typeof globalThis!=='undefined')globalThis.SE=SE;
