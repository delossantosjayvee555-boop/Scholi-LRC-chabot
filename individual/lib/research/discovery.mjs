import {buildIndex,bm25} from '../search/hybrid.mjs';

// Only share in-flight requests. Never persist arbitrary searches or failed responses.
const pending=new WeakMap();
export async function together(fetcher,key,load){
 let jobs=pending.get(fetcher);
 if(!jobs)pending.set(fetcher,jobs=new Map());
 if(!jobs.has(key)){
   if(jobs.size>=128)return load();
   jobs.set(key,Promise.resolve().then(load).finally(()=>jobs.delete(key)));
 }
 return structuredClone(await jobs.get(key));
}

const concepts=[
 ['reading comprehension','reading literacy','pag unawa sa pagbasa'],
 ['climate change','pagbabago ng klima','global warming'],
 ['renewable energy','solar energy','wind energy'],
 ['earthquake','seismic waves','lindol'],
 ['water cycle','hydrologic cycle','siklo ng tubig'],
 ['photosynthesis','chlorophyll','light dependent reactions'],
 ['cell division','mitosis','meiosis'],
 ['financial literacy','personal finance','budgeting'],
 ['information literacy','source evaluation','media literacy'],
 ['online learning','distance education','e learning'],
 ['philippines','philippine','pilipinas','filipino'],
 ['biodiversity','biological diversity']
];
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
export function related(query){
 const q=' '+norm(query)+' ';
 return concepts.filter(group=>group.some(t=>q.includes(' '+t+' '))).flat().filter(t=>!q.includes(' '+t+' '));
}
export function indexRecords(records){
 const index=buildIndex(records,r=>norm([r.title,r.title,r.venue,r.publisher,...(r.aliases||[]),...(r.authors||[]).map(a=>a.name||a.family||a)].join(' ')));
 return (query,limit=12)=>{
   const direct=new Map(bm25(index,norm(query)).map(x=>[x.i,x.score]));
   const scores=new Map(direct);
   for(const {i,score} of bm25(index,related(query).join(' ')))scores.set(i,(scores.get(i)||0)+score*.22);
   return [...scores].sort(([i,a],[j,b])=>Number(direct.has(j))-Number(direct.has(i))||b-a||(records[j].year||0)-(records[i].year||0)).slice(0,limit).map(([i])=>records[i]);
 };
}
export function suspect(r){
 return r.retracted===true||r.is_retracted===true||r.retractionStatus==='retracted'||/^\s*(?:\[?retracted\]?|withdrawn|retraction(?: notice)?(?: of| to)?)\s*[:—-]/i.test(r.title);
}
export function freshness(r,now=new Date().getFullYear()){
 return !r.year?'unknown':r.year>now+1?'check-date':r.year<now-10?'older':'recent';
}
