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
