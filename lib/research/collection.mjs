import {readFileSync} from 'node:fs';
import {harvestMetadata,HARVEST_TOPICS,MAX_PAGE} from './metadata-harvest.mjs';
import {indexRecords,suspect,related,together} from './discovery.mjs';

const seed=JSON.parse(readFileSync(new URL('../knowledge/search-seed.json',import.meta.url),'utf8'));
const batches=Object.keys(HARVEST_TOPICS).flatMap(topic=>['ph','global'].map(scope=>({topic,scope})));
const key='scholi:discovery:openalex:v1';
const enabled=()=>process.env.SCHOLI_METADATA_REFRESH==='1'&&process.env.UPSTASH_REDIS_REST_URL&&process.env.UPSTASH_REDIS_REST_TOKEN;
async function redis(args){
 const u=new URL(process.env.UPSTASH_REDIS_REST_URL);
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid index store');
 const r=await fetch(u.origin,{method:'POST',headers:{authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'content-type':'application/json'},
   body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(2000)});
 if(!r.ok)throw Error('Index unavailable');
 const j=await r.json();
 if(j.error||!Object.hasOwn(j,'result'))throw Error('Invalid index response');
 return j.result;
}

// Rotate through presets, advancing only after a complete response. Revisit
// page one every other cycle to pick up recently published articles.
export async function advance(state={},load=harvestMetadata){
 const cursor=state.cursor||0,batch=batches[cursor%batches.length];
 const id=batch.scope+':'+batch.topic;
 const pages={...state.pages};
 const latest=Math.floor(cursor/batches.length)%2===1;
 const page=latest?1:pages[id]||1;
 const result=await load({...batch,page});
 if(!result.ok||!Array.isArray(result.records)||result.records.length>15)throw Error('Invalid batch');
 if(!latest)pages[id]=result.done||page>=MAX_PAGE?1:page+1;
 const works=new Map();
 for(const r of [...result.records,...(state.records||[])]){
   if(!r.doi||!r.title||suspect(r)||works.has(r.doi))continue;
   const {doi,title,year,authors,venue}=r;
   works.set(doi,{doi,title,year,authors,venue});
 }
 return {cursor:cursor+1,pages,records:[...works.values()].slice(0,600)};
}
let cached,expires=0;
export async function refreshCollection(){
 if(!enabled())return {enabled:false};
 const day=new Date().toISOString().slice(0,10);
 if(await redis(['SET',key+':lock',day,'NX','EX',60])!=='OK')return {busy:true};
 const state=JSON.parse(await redis(['GET',key])||'{}');
 if(state.day===day)return {updated:false};
 const next=await advance(state);
 if(await redis(['SET',key,JSON.stringify({...next,day})])!=='OK')throw Error('Checkpoint unavailable');
 expires=0;
 return {updated:true,records:next.records.length};
}

function build(records){
 const byDoi=new Map([...seed,...records].map(r=>[r.doi,r]));
 const search=indexRecords([...byDoi.values()]);
 return query=>{
   const words=s=>String(s).toLowerCase().match(/[\p{L}\d]+/gu)||[];
   const terms=words(query),expansion=related(query);
   return search(query,30).filter(r=>{
     const tokens=new Set(words([r.title,r.venue,...r.authors.map(a=>a.family||a.name)].join(' ')));
     return terms.length&&(terms.every(t=>tokens.has(t))||expansion.some(t=>words(t).every(w=>tokens.has(w))));
   }).slice(0,6).map(r=>({...r,container_title:r.venue,source:'Local OpenAlex index',url:'https://doi.org/'+r.doi,abstract:'',type:'article',snapshot:true}));
 };
}
const local=build([]);
export async function indexedMetadata(query){
 if(!enabled())return local(query);
 if(Date.now()>expires){
   try{
     const raw=await together(globalThis.fetch,key,()=>redis(['GET',key]));
     cached=build(JSON.parse(raw||'{}').records||[]);
     expires=Date.now()+300000;
   }catch{expires=Date.now()+30000;}
 }
 return (cached||local)(query);
}
