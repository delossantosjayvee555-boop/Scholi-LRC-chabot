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
