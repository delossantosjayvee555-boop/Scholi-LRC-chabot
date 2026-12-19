import {fuzzySentenceMatches} from './scholi-sentences.mjs';
import {shingles,jaccardSimilarity,containment,alignLocal} from './scholi-reuse.mjs';
/** Private, exact phrase matching against the reference texts actually supplied.
 * Token coverage is not a probability of plagiarism. No records are transmitted. */
const tokens=s=>[...String(s||'').normalize('NFKC').toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)].map(m=>m[0]);
export function compareText(draft,sources,{phraseLength=6}={}){
 const n=Math.max(4,Math.min(10,Math.floor(phraseLength)||6));
 const words=tokens(String(draft||'').slice(0,60000)),covered=new Uint8Array(words.length),results=[];
 for(const source of sources.slice(0,12)){
  const ref=tokens(String(source.text||'').slice(0,60000)),grams=new Set(),marked=new Uint8Array(words.length);
  for(let i=0;i<=ref.length-n;i++)grams.add(ref.slice(i,i+n).join(' '));
  for(let i=0;i<=words.length-n;i++)if(grams.has(words.slice(i,i+n).join(' ')))for(let j=i;j<i+n;j++){marked[j]=1;covered[j]=1;}
  const spans=[];let start=-1;
  for(let i=0;i<=marked.length;i++){if(marked[i]&&start<0)start=i;else if(!marked[i]&&start>=0){if(spans.length<12)spans.push(words.slice(start,Math.min(i,start+45)).join(' ')+(i-start>45?' …':''));start=-1;}}
  const count=marked.reduce((a,b)=>a+b,0);
  results.push({title:String(source.title||'Reference'),url:source.url||'',matchedWords:count,percent:words.length?Math.round(1000*count/words.length)/10:0,passages:spans});
 }
 const matchedWords=covered.reduce((a,b)=>a+b,0);
 return {words:words.length,matchedWords,percent:words.length?Math.round(1000*matchedWords/words.length)/10:0,phraseLength:n,results:results.sort((a,b)=>b.matchedWords-a.matchedWords)};
}

/* ---------- Writing and integrity analysis (all local; nothing is transmitted) ---------- */
const WORD=/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
const STOP=new Set('about after again also because before being between could during each every from have having into more most other should since some such than that their them then there these they this those through under until very were what when where which while with would your'.split(' '));
const FILLERS=['very','really','basically','actually','just','quite','somewhat','a lot of','in order to','due to the fact that','it is important to note','in my opinion','needless to say','at the end of the day'];
const CITE=/\([^()]*\b(?:19|20)\d{2}[a-z]?\b[^()]*\)|\[\d+(?:[,–-]\s*\d+)*\]/;
const syll=w=>{w=w.toLowerCase().replace(/[^a-z]/g,'');if(!w)return 1;if(w.length<=3)return 1;w=w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,'').replace(/^y/,'');return Math.max(1,(w.match(/[aeiouy]{1,2}/g)||[]).length);};
export function similarityBand(p){return p<5?{level:'low',label:'Very little shared phrasing'}:p<20?{level:'moderate',label:'Some shared phrasing to review'}:p<40?{level:'high',label:'Substantial shared phrasing: check citations and quotation marks'}:{level:'very-high',label:'Extensive shared phrasing: revise and cite carefully'};}
export function analyzeWriting(input){
 const text=String(input||'').slice(0,60000),flat=text.replace(/\s+/g,' ').trim();
 const words=flat.match(WORD)||[],sentences=flat?flat.split(/(?<=[.!?]["”)]?)\s+(?=["“(]?[\p{Lu}\p{N}])/u).filter(s=>s.trim()):[];
 const paragraphs=text.split(/\n\s*\n/).filter(p=>p.trim()).length||(flat?1:0),w=words.length,s=Math.max(1,sentences.length);
 const sy=words.reduce((a,x)=>a+syll(x),0),wps=w/s,spw=w?sy/w:0;
 const flesch=w?Math.round((206.835-1.015*wps-84.6*spw)*10)/10:0,grade=w?Math.max(0,Math.round((0.39*wps+11.8*spw-15.59)*10)/10):0;
 const longSentences=sentences.filter(x=>(x.match(WORD)||[]).length>35).map(x=>x.slice(0,200));
 const passive=sentences.filter(x=>/\b(?:is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?\w+(?:ed|en)\b(?!\s+(?:up|out)\b)/i.test(x)).map(x=>x.slice(0,200));
 const lower=flat.toLowerCase(),fillers=FILLERS.map(f=>({w:f,n:(lower.match(new RegExp('\\b'+f.replace(/ /g,'\\s+')+'\\b','g'))||[]).length})).filter(f=>f.n);
 const freq=new Map();for(const x of words){const k=x.toLowerCase();if(k.length>=5&&!STOP.has(k))freq.set(k,(freq.get(k)||0)+1);}
 const repeated=[...freq].filter(([,n])=>n>=4&&n/Math.max(w,1)>.006).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([w,n])=>({w,n}));
 const refAt=text.search(/^\s*(?:references|reference list|bibliography|works cited)\s*:?\s*$/im),body=refAt>=0?text.slice(0,refAt):text,inText=(body.replace(/\s+/g,' ').match(new RegExp(CITE.source,'g'))||[]).length,hasReferences=/^\s*(?:references|reference list|bibliography|works cited)\s*:?\s*$/im.test(text);
 const quotesNoCite=[];for(const m of text.matchAll(/["“]([^"”\n]{40,}?)["”]/g)){const after=text.slice(m.index+m[0].length,m.index+m[0].length+60);if(!CITE.test(after)&&!CITE.test(m[0]))quotesNoCite.push(m[1].slice(0,160));}
 const uncited=sentences.filter(x=>/(?:\d+(?:\.\d+)?\s*%|\b(?:19|20)\d{2}\b|according to|studies (?:show|have shown)|research (?:shows|has shown)|experts (?:say|agree)|it is (?:well )?known)/i.test(x)&&!CITE.test(x)).slice(0,8).map(x=>x.slice(0,200));
 const f=[];const add=(level,t)=>f.push({level,text:t});
 if(!w)return{words:0,sentences:0,paragraphs:0,readingMinutes:0,flesch:0,grade:0,avgSentence:0,longSentences:[],passive:[],fillers:[],repeated:[],citations:{inText:0,hasReferences:false,quotesNoCite:[],uncited:[]},findings:[]};
 const prose=body.replace(/["“][^"”]*["”]/g,' ');
 const rules=[
  [/\bthese (?:results|findings|studies) (?:shows|suggests|indicates)\b/i,'Use a plural verb such as “show”, “suggest” or “indicate”.'],
  [/(?<!\bdoes |\bdid |\bcan |\bwill |\bmight )\bthis (?:study|analysis|paper) (?:show|suggest|indicate)\b/i,'Check singular agreement. Use “shows”, “suggests” or “indicates” for a statement.'],
  [/\b(the|of|to|and|in)\s+\1\b/i,'Check for an accidentally repeated word.'],
  [/\b(?:a lot of|lots of)\b/i,'Give a quantity if available, or use “many” for countable items and “much” for quantities.'],
  [/\b(?:however|therefore|moreover),?\s+(?:but|so|and)\b/i,'Use one transition that expresses the intended relationship.']
 ];
 for(const [pattern,tip] of rules){
  const hit=prose.match(pattern);
  if(hit)add('info','“'+hit[0]+'” — '+tip);
 }
 const openings=prose.split(/\n\s*\n/).map(p=>p.trim().match(/^(however|moreover|therefore|furthermore)\b/i)?.[0].toLowerCase());
 if(openings.some((v,i)=>v&&v===openings[i-1]))add('info','Consecutive paragraphs repeat a transition. Connect the previous finding to the next claim by naming the shared topic.');
 if(w<80)add('info','The text is short, so these indicators are rough. Paste a fuller section for steadier results.');
 if(quotesNoCite.length)add('warn',quotesNoCite.length+' quotation(s) have no nearby citation. Add the author, year and page, or remove the quotation marks if the words are your own.');
 if(uncited.length)add('warn',uncited.length+' sentence(s) state facts, statistics or years without an in-text citation. Add a source for each claim.');
 if(w>250&&!inText)add('warn','No in-text citations were detected in '+w+' words. Academic writing normally supports claims with sources.');
 if(inText&&!hasReferences)add('warn','In-text citations were found but no "References" heading. Every citation needs a matching reference-list entry.');
 if(inText&&hasReferences)add('good','In-text citations and a reference section were both detected. Confirm each citation has a matching entry.');
 if(longSentences.length)add('info',longSentences.length+' very long sentence(s) (over 35 words). Consider splitting them.');
 if(passive.length>Math.max(3,s*.3))add('info','Many sentences may use passive voice ('+passive.length+'). Prefer active verbs where the doer matters.');
 if(fillers.length)add('info','Filler or wordy phrases found: '+fillers.slice(0,5).map(x=>'"'+x.w+'" ×'+x.n).join(', ')+'.');
 if(repeated.length)add('info','Frequently repeated words: '+repeated.slice(0,4).map(x=>x.w+' ×'+x.n).join(', ')+'. Vary wording or combine ideas.');
 if(grade>16)add('info','Reading level is very dense (grade '+grade+'). Check that key ideas stay clear to your reader.');
 if(!f.length)add('good','No major issues detected by these automatic checks. A human read-through is still essential.');
 return{words:w,sentences:sentences.length,paragraphs,readingMinutes:Math.max(1,Math.round(w/200)),flesch,grade,avgSentence:Math.round(wps*10)/10,longSentences,passive:passive.slice(0,6),fillers,repeated,citations:{inText,hasReferences,quotesNoCite:quotesNoCite.slice(0,6),uncited},findings:f};
}
/** Splits the original draft into segments; hit segments share a phrase of n+ words with a source (src = index of the first matching source). */
export function markDraft(draft,sources,{phraseLength=6}={}){
 const n=Math.max(4,Math.min(10,Math.floor(phraseLength)||6)),text=String(draft||'').slice(0,60000),toks=[...text.matchAll(/[\p{L}\p{N}]+/gu)].map(m=>({a:m.index,b:m.index+m[0].length,v:m[0].normalize('NFKC').toLowerCase()}));
 const who=new Int16Array(toks.length).fill(-1);
 sources.slice(0,12).forEach((src,si)=>{const ref=[...String(src.text||'').slice(0,60000).matchAll(/[\p{L}\p{N}]+/gu)].map(m=>m[0].normalize('NFKC').toLowerCase()),g=new Set();for(let i=0;i<=ref.length-n;i++)g.add(ref.slice(i,i+n).join(' '));
  for(let i=0;i<=toks.length-n;i++)if(g.has(toks.slice(i,i+n).map(t=>t.v).join(' ')))for(let j=i;j<i+n;j++)if(who[j]<0)who[j]=si;});
 const segs=[];let pos=0,i=0;
 while(i<toks.length){if(who[i]<0){i++;continue;}let j=i;while(j+1<toks.length&&who[j+1]>=0&&who[j+1]===who[i])j++;if(toks[i].a>pos)segs.push({text:text.slice(pos,toks[i].a),hit:false});segs.push({text:text.slice(toks[i].a,toks[j].b),hit:true,src:who[i]});pos=toks[j].b;i=j+1;}
 if(pos<text.length)segs.push({text:text.slice(pos),hit:false});return segs;
}

/* ---------- ScholiNexus Similarity Analysis (research integrity review) ----------
   Exact n-word shingles plus a separate near-match pass over the supplied corpus only. Not a plagiarism verdict and not a Turnitin score.
   Denominator = eligible words (all words minus excluded references, quotations and boilerplate). Overlaps are merged, so no word is counted twice. */
const SW=new Set('a an and are as at be by for from in is it of on or that the this to was were with ang ng sa na at ay mga si ni kay para sa ito ay ko mo niya namin natin'.split(' '));
const BOILER=['in partial fulfillment of the requirements','the purpose of this study is to','the results of the study','review of related literature','statement of the problem','scope and limitations'];
const toks=(t)=>[...String(t).matchAll(/[\p{L}\p{N}]+/gu)].map(m=>({a:m.index,b:m.index+m[0].length,v:m[0].normalize('NFKC').toLowerCase()}));
export function analyzeSimilarity(draft,corpus,{shingle=6,excludeQuotes=false,excludeReferences=false,near=true,fuzzy=true,fuzzyThreshold=80,minSourceWords=20}={}){
 const n=Math.max(4,Math.min(10,shingle)),text=String(draft||'').slice(0,60000),limits=['Compared only against the sources supplied in this scan; a low result is not proof of originality.','Exact and near word-sequence overlap only; it does not detect paraphrase of ideas or translation.','Lightly edited sentences are found with fuzzy string scoring (RapidFuzz-style) and MinHash candidate search (Datasketch-style); these are heuristics with uncalibrated thresholds.'];
 const usable=[], refs=[], seen=new Set();
 for(const source of corpus||[]){
  if(!source?.text || seen.has(source.text))continue;
  if(usable.length>=40){limits.push('Only the first 40 eligible sources were checked.');break;}
  const raw=String(source.text).slice(0,60000), tokens=toks(raw);
  if(tokens.length<minSourceWords)continue;
  seen.add(source.text);
  usable.push({...source,text:raw});
  refs.push(tokens.map(t=>t.v));
  if(raw.length<source.text.length)limits.push('Source '+usable.length+' was limited to 60,000 characters.');
 }
 if(!usable.length)return{status:'unavailable',reason:'Scan unavailable: no eligible comparison sources were supplied.',limitations:limitations()};
 function limitations(){return limits;}
 const T=toks(text),ex=new Uint8Array(T.length);let exRef=0,exQuote=0,exBoiler=0;
 if(excludeReferences){const m=text.search(/^\s*(?:references|reference list|bibliography|works cited)\s*:?\s*$/im);if(m>=0)T.forEach((t,i)=>{if(t.a>=m&&!ex[i]){ex[i]=1;exRef++;}});}
 if(excludeQuotes)for(const m of text.matchAll(/["\u201c]([^"\u201d\n]{20,}?)["\u201d]/g)){const a=m.index,b=a+m[0].length;if(toks(m[1]).length>=5)T.forEach((t,i)=>{if(t.a>=a&&t.b<=b&&!ex[i]){ex[i]=1;exQuote++;}});}
 const lowerJoin=T.map(t=>t.v).join(' ');for(const p of BOILER){let at=lowerJoin.indexOf(p);while(at>=0){const s=lowerJoin.slice(0,at).split(' ').length-(at===0?1:0),len=p.split(' ').length;for(let i=at===0?0:s;i<Math.min(T.length,(at===0?0:s)+len);i++)if(!ex[i]){ex[i]=1;exBoiler++;}at=lowerJoin.indexOf(p,at+p.length);}}
 const eligible=T.length-ex.reduce((a,b)=>a+b,0);
 if(eligible<n)return{status:'unavailable',reason:'Scan unavailable: too little eligible text after exclusions.',limitations:limitations()};
 const who=new Int16Array(T.length).fill(-1),kind=new Uint8Array(T.length),meaningful=(arr)=>arr.filter(w=>!SW.has(w)).length/arr.length>=.4;
 const locations=[], D=T.map(t=>t.v), draftIndex=new Map();
 for(let i=0;i<=D.length-n;i++){
  const words=D.slice(i,i+n);
  if(ex.subarray(i,i+n).some(Boolean)||!meaningful(words))continue;
  const key=words.join(' ');
  if(!draftIndex.has(key))draftIndex.set(key,[]);
  draftIndex.get(key).push(i);
 }
 refs.forEach((words,si)=>{
  for(let p=0;p<=words.length-n;p++){
   const key=words.slice(p,p+n).join(' '), starts=draftIndex.get(key);
   if(!starts)continue;
   for(const i of starts)for(let j=i;j<i+n;j++)if(who[j]<0){
    who[j]=si;kind[j]=1;locations[j]=p+j-i;
   }
   draftIndex.delete(key);
  }
 });
 if(near){const W=12,tri=(a,i)=>{const s=new Set();for(let k=i;k<i+W-2;k++)s.add(a[k]+' '+a[k+1]+' '+a[k+2]);return s;};
  usable.forEach((src,si)=>{const R=refs[si];if(R.length<W)return;const idx=new Map();for(let i=0;i<=R.length-W;i+=3)for(const q of tri(R,i)){if(!idx.has(q))idx.set(q,[]);idx.get(q).push(i);}
   for(let i=0;i<=D.length-W;i+=4){let free=0;for(let k=i;k<i+W;k++)if(who[k]<0&&!ex[k])free++;if(free<W-2||ex.subarray(i,i+W).some(Boolean))continue;const ts=tri(D,i),cnt=new Map();for(const q of ts)for(const p of idx.get(q)||[])cnt.set(p,(cnt.get(p)||0)+1);let best=0,at=0;for(const [p,c] of cnt)if(c>best){best=c;at=p;}if(best/(W-2)>=.5&&meaningful(D.slice(i,i+W)))for(let k=i;k<i+W;k++)if(who[k]<0&&!ex[k]){who[k]=si;kind[k]=2;locations[k]="source words "+(at+1)+"–"+(at+W);}}});}
 let fuzzyStats=null;
 if(near&&fuzzy){const fm=fuzzySentenceMatches(text,T,usable,(k)=>ex[k]||who[k]>=0,{excluded:k=>ex[k],stop:SW,threshold:Math.max(60,Math.min(100,+fuzzyThreshold||80))});fuzzyStats=fm.stats;for(const m of fm.matches)for(let k=m.from;k<m.to;k++)if(who[k]<0&&!ex[k]){who[k]=m.src;kind[k]=2;locations[k]="source characters "+(m.sourceStart+1)+"–"+m.sourceEnd;}}
 if(fuzzyStats?.truncated)limits.push("Sentence matching reached its work limit. Edited passages may be missed.");
 /* Textreuse-style measures per source: shingle Jaccard, containment (share of the draft found in the source) and one local alignment. */
 const K=5,dSet=new Set();
 // Never create an artificial phrase across a quotation or bibliography gap.
 for(let i=0;i<=D.length-K;i++){
  if(!ex.subarray(i,i+K).some(Boolean))dSet.add(D.slice(i,i+K).join(' '));
 }
 const dWords=D.map((word,i)=>ex[i]?null:word);
 const reuse=refs.map(sw=>{const ss=shingles(sw,K);return{jaccard:Math.round(jaccardSimilarity(dSet,ss)*1000)/10,sourceContainment:Math.round(containment(ss,dSet)*1000)/10,containment:Math.round(containment(dSet,ss)*1000)/10,words:sw};});
 let topAlignment=null;{let bi=-1;reuse.forEach((r,k)=>{if(r.containment>0&&(bi<0||r.containment>reuse[bi].containment))bi=k;});
  if(bi>=0){const ref=refs[bi];
   let da=0,sa=0,size=2500;
   if(dWords.length>size||ref.length>size){
    // Anchor a bounded alignment around an exact hit in long documents.
    const anchor=who.findIndex((v,i)=>v===bi&&kind[i]===1);
    if(anchor>=0){
     da=Math.max(0,anchor-400);
     sa=Math.max(0,locations[anchor]-400);
    }
   }
   const al=alignLocal(dWords.slice(da,da+size),ref.slice(sa,sa+size));
   al.aStart+=da;al.aEnd+=da;
   if(!al.skipped&&al.matches>=10&&!dWords.slice(al.aStart,al.aEnd).includes(null))topAlignment={source:bi,title:usable[bi].title||'Source '+(bi+1),matches:al.matches,alignedWords:al.length,identity:Math.round(1000*al.matches/Math.max(1,al.length))/10,passage:dWords.slice(al.aStart,Math.min(al.aEnd,al.aStart+60)).join(' ')+(al.aEnd-al.aStart>60?' …':'')};}}
 let mE=0,mN=0;const per=usable.map(()=>0);for(let i=0;i<T.length;i++)if(who[i]>=0&&!ex[i]){kind[i]===1?mE++:mN++;per[who[i]]++;}
 const segs=[];let pos=0,i=0;while(i<T.length){if(who[i]<0||ex[i]){i++;continue;}let j=i;while(j+1<T.length&&who[j+1]===who[i]&&kind[j+1]===kind[i]&&!ex[j+1]&&(kind[i]===1?locations[j+1]===locations[j]+1:locations[j+1]===locations[j]))j++;if(T[i].a>pos)segs.push({text:text.slice(pos,T[i].a),hit:false});segs.push({text:text.slice(T[i].a,T[j].b),hit:true,location:kind[i]===1?'source words '+(locations[i]+1)+'–'+(locations[j]+1):locations[i],src:who[i],type:kind[i]===1?'exact':'near',confidence:kind[i]===1?'high':'moderate'});pos=T[j].b;i=j+1;}
 if(pos<text.length)segs.push({text:text.slice(pos),hit:false});
 const pct=(x)=>Math.round(x/eligible*1000)/10;
 return{status:'ok',eligibleWords:eligible,totalWords:T.length,exactWords:mE,nearWords:mN,exactPercent:pct(mE),nearPercent:pct(mN),totalPercent:pct(mE+mN),
  sources:usable.map((s,k)=>({id:s.id||String(k),title:s.title||'Source '+(k+1),url:s.url||'',matchedWords:per[k],percent:pct(per[k]),jaccard:reuse[k].jaccard,sourceContainment:reuse[k].sourceContainment,containment:reuse[k].containment})),segments:segs,topAlignment,engine:{fuzzy:fuzzyStats},
  settings:{shingle:n,excludeQuotes,excludeReferences,near,fuzzy},excluded:{references:exRef,quotations:exQuote,boilerplate:exBoiler},generatedAt:new Date().toISOString(),limitations:limitations()};
}

/* Plain-text report for an analyzeSimilarity result. Never prints a score when the scan was unavailable. */
export function similarityReport(r,sources=[],{now=new Date()}={}){
 const head='SCHOLINEXUS similarity review\nGenerated: '+now.toISOString()+'\n';
 if(!r||r.status!=='ok')return head+'\nResult: UNAVAILABLE\n'+((r&&r.reason)||'Scan unavailable.')+'\n\n'+((r&&r.limitations)||[]).join('\n');
 const st=r.settings||{},ex=r.excluded||{};
 const lines=[head,'Exact overlap: '+r.exactPercent+'% ('+r.exactWords+' words)','Near-match overlap: '+r.nearPercent+'% ('+r.nearWords+' words)','Total (merged, no double counting): '+r.totalPercent+'% of '+r.eligibleWords+' eligible words ('+r.totalWords+' total)','',
  'Settings: phrase length '+st.shingle+', near-match '+(st.near?'on':'off')+', quotations '+(st.excludeQuotes?'excluded':'included')+', references '+(st.excludeReferences?'excluded':'included'),
  'Excluded words: references '+(ex.references||0)+', quotations '+(ex.quotations||0)+', common boilerplate '+(ex.boilerplate||0),'','Per source:'];
 for(const s of r.sources)lines.push('- '+s.title+': '+s.percent+'% ('+s.matchedWords+' words)'+(s.containment!=null?'; draft shingles found in source '+s.containment+'%, Jaccard '+s.jaccard+'%':'')+(s.url?' '+s.url:''));
 if(r.topAlignment)lines.push('','Longest aligned passage in the selected comparison window ('+r.topAlignment.title+'): '+r.topAlignment.matches+' matching words, '+r.topAlignment.identity+'% identity: "'+r.topAlignment.passage+'"');
 if(r.engine&&r.engine.fuzzy&&r.engine.fuzzy.truncated)lines.push('','Note: sentence-level fuzzy matching stopped early on this large text; results may under-report edited sentences.');
 const hits=(r.segments||[]).filter(g=>g.hit);
 if(hits.length){lines.push('','Matched passages:');for(const g of hits)lines.push('- ['+g.type+', '+g.confidence+' confidence] "'+g.text.replace(/\s+/g,' ').trim()+'" <- '+((r.sources[g.src]||{}).title||'source')+' ('+g.location+')');}
 lines.push('',...(r.limitations||[]),'Not a plagiarism verdict, not a Turnitin score. Thresholds are uncalibrated.');
 return lines.join('\n');
}
