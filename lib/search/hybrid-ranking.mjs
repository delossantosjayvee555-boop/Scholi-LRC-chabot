/** Deterministic metadata-first relevance. No model, network or private storage. */
const phrases=[
 [/\b(?:siklo ng tubig|ikot ng tubig)\b/gi,'water cycle'],
 [/\b(?:pagkakaiba sa pagitan ng|pagkakaiba ng)\b/gi,'difference between'],
 [/\b(?:at)\b/gi,'and'],
 [/\b(?:rebolusyong pilipino|rebolusyon ng pilipinas)\b/gi,'Philippine revolution'],
 [/\b(?:kasarinlan ng pilipinas|kalayaan ng pilipinas)\b/gi,'Philippine independence'],
 [/\b(?:pilipinas|pilipino|pilipina)\b/gi,'Philippines'],
 [/\b(?:selula ng halaman)\b/gi,'plant cell'],
 [/\b(?:potosintesis|fotosintesis)\b/gi,'photosynthesis'],
 [/\b(?:ano ang ibig sabihin ng|ano ang|ipaliwanag ang|paki explain ang|paki explain)\b/gi,''],
 [/\b(?:mga sanggunian|kaugnay na literatura)\b/gi,'references']
];
const vocabulary=['photosynthesis','mitosis','meiosis','ecosystem','biodiversity','chromosome','chlorophyll','evaporation','condensation','precipitation','gravitation','philippines','philippine','revolution','filipiniana','bibliography','bibliographic','classification','dewey','metadata','cataloging','curriculum','literacy','methodology','qualitative','quantitative','hypothesis','earthquake','volcano','evolution','respiration'];
function distance(a,b){
 if(Math.abs(a.length-b.length)>1)return 2;
 if(a===b)return 0;
 if(a.length===b.length){const dif=[...a].map((c,i)=>c!==b[i]?i:-1).filter(i=>i>=0);return dif.length===1||dif.length===2&&dif[1]===dif[0]+1&&a[dif[0]]===b[dif[1]]&&a[dif[1]]===b[dif[0]]?1:2;}
 const [short,long]=a.length<b.length?[a,b]:[b,a];let j=0,skip=0;
 for(const c of long){if(c===short[j])j++;else if(++skip>1)return 2;}return 1;
}
export function normalizeSearchQuery(input){
 let q=String(input||'').normalize('NFKC').slice(0,1000);
 // Do not rewrite ordinary English "at": only use conjunction translation for an explicit Filipino comparison.
 for(const [pattern,replacement] of phrases){if(replacement==='and'&&!/pagkakaiba|difference between/i.test(q))continue;q=q.replace(pattern,replacement);}
 q=q.replace(/\b[A-Za-z]{6,24}\b/g,word=>{
   const w=word.toLowerCase();if(vocabulary.includes(w)||vocabulary.includes(w.replace(/s$/,'')))return word;
   const candidates=vocabulary.filter(v=>distance(w,v)===1);
   return candidates.length===1?candidates[0]:word;
 });
 return q.replace(/\s+/g,' ').trim();
}
const tokens=s=>String(s||'').normalize('NFKD').toLowerCase().match(/[a-z0-9]+/g)||[];
/** BM25 title-weighted, normalized within the candidate set. Existing relevance is the gate. */
export function bm25Scores(sources,queryTerms){
 const terms=[...new Set(queryTerms)].slice(0,24),wanted=new Set(terms),docs=sources.map(s=>{
   const title=tokens(s.title).slice(0,100),body=tokens(s.text).slice(0,2000);
   const freq=new Map();for(const w of title)if(wanted.has(w))freq.set(w,(freq.get(w)||0)+3);
   for(const w of body)if(wanted.has(w))freq.set(w,(freq.get(w)||0)+1);
   return {freq,length:Math.max(1,title.length*3+body.length)};
 });
 const N=docs.length,avg=docs.reduce((sum,d)=>sum+d.length,0)/Math.max(N,1);
 const df=new Map(terms.map(t=>[t,docs.filter(d=>d.freq.has(t)).length]));
 const raw=docs.map(d=>terms.reduce((sum,t)=>{const tf=d.freq.get(t)||0;if(!tf)return sum;const idf=Math.log(1+(N-df.get(t)+.5)/(df.get(t)+.5));return sum+idf*(tf*2.2)/(tf+1.2*(.25+.75*d.length/avg));},0));
 const max=Math.max(0,...raw);return raw.map(x=>max?x/max:0);
}
export function philippineBoost(source,query){
 if(!/\b(?:philippines|philippine|filipino|filipiniana|pilipinas)\b/i.test(query))return 0;
 // Only explicit metadata, not inferred from author's surname.
 const location=[source.title,source.journal,source.institution,source.countryCode,source.repository_tag].filter(Boolean).join(' ');
 return /\b(?:philippines|philippine|filipino|filipiniana|pilipinas)\b/i.test(location)||source.countryCode==='PH' ? .06 : 0;
}
