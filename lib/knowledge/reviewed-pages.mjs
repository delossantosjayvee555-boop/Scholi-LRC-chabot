import {guardedFetch} from '../security/safe-url.mjs';

// Fixed editorial destinations only. Never request a URL supplied by a user or model.
const collections=[
 [/\b(?:adam smith|father of (?:modern )?economics|wealth of nations)\b/i,[
  'https://civics.asu.edu/wealth-of-nations',
  'https://research.open.ac.uk/news/five-reasons-adam-smith-remains-britains-most-important-economist-300-years'
 ]],
 [/\b(?:photosynthesis|cyanobacteria|great oxidation|oxygenation)\b/i,[
  'https://astrobiology.nasa.gov/news/revisiting-earths-oxygenation-24-billion-years-ago/',
  'https://evolution.berkeley.edu/evo-news/the-bacteria-that-changed-the-world/',
  'https://naturalhistory.si.edu/education/teaching-resources/life-science/early-life-earth-animal-origins'
 ]]
];
const entities={amp:'&',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',ndash:'–',mdash:'—'};
function plain(s){
 return s.replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(full,k)=>{
  if(!k.startsWith('#'))return Object.hasOwn(entities,k)?entities[k]:full;
  const code=Number(k.slice(1).replace(/^x/i,'0x'));
  return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';
 }).replace(/\s+/g,' ').trim();
}
async function read(url,fetchImpl){
 const provider=new URL(url).hostname;
 const res=await guardedFetch(url,{redirect:'error',signal:AbortSignal.timeout(4800),
  headers:{'user-agent':'ScholiReferences/1.0 (https://chat.scholinexus.com)',accept:'text/html'}},{allowHosts:[provider],fetchImpl});
 if(!res.ok||!res.headers.get('content-type')?.includes('text/html'))return;
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let html='',bytes=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if((bytes+=value.length)>1500000)return;
   html+=decoder.decode(value,{stream:true});
  }
  html+=decoder.decode();
 }finally{await reader.cancel().catch(()=>{})}
 html=html.replace(/<(script|style|nav|footer|aside|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
 const title=plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'');
 const text=[...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m=>plain(m[1])).filter(s=>s.length>=20).join('\n').slice(0,24000);
 if(!title||!text)return;
 return {provider,title:title.slice(0,300),url,text,type:'educational',authors:[]};
}
export async function reviewedSources(topic,fetchImpl){
 const urls=collections.filter(([pattern])=>pattern.test(topic)).flatMap(([,list])=>list).slice(0,4);
 const results=await Promise.allSettled(urls.map(url=>read(url,fetchImpl)));
 return results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
}
