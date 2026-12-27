import {guardedFetch} from '../security/safe-url.mjs';
import {normalizeDoi} from './normalize.mjs';
import {unpaywallLookup} from './adapters.mjs';
import {suspect} from './discovery.mjs';

const safe=value=>{
  try {
    const u=new URL(value);
    if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;
  } catch {}
  return '';
};
const clean=value=>String(value||'').replace(/<[^>]*>/g,' ').trim().slice(0,400);
function author(a){
  if(!a?.family)return clean(a?.name||(typeof a==='string'?a:''));
  const initials=clean(a.given).split(/[\s.]+/).filter(Boolean).map(part=>part[0].toUpperCase()+'.').join(' ');
  return [clean(a.family),initials].filter(Boolean).join(', ');
}
export const bookTopic=q=>/\b(books?|novels?|textbooks?|isbn|archives?|aklat)\b/i.test(q);

export async function books(query,{env=process.env,fetchImpl}={}){
  const q=encodeURIComponent(query);
  const providers=[
    ['Open Library','https://openlibrary.org/search.json?limit=5&q='+q,j=>j.docs.map(d=>[d.title,d.author_name,d.first_publish_year,'https://openlibrary.org'+d.key])],
    ['Internet Archive','https://archive.org/advancedsearch.php?output=json&rows=5&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&q='+encodeURIComponent('mediatype:texts AND ('+query+')'),j=>j.response.docs.map(d=>[d.title,d.creator,d.year,'https://archive.org/details/'+encodeURIComponent(d.identifier)])]
  ];
  if(env.GOOGLE_BOOKS_API_KEY&&env.SCHOLI_GOOGLE_BOOKS_APPROVED==='1')providers.push(['Google Books','https://www.googleapis.com/books/v1/volumes?maxResults=5&q='+q+'&key='+encodeURIComponent(env.GOOGLE_BOOKS_API_KEY),j=>(j.items||[]).map(({id,volumeInfo:d})=>[d.title,d.authors,d.publishedDate?.slice(0,4),'https://books.google.com/books?id='+encodeURIComponent(id)])]);
  const results=await Promise.allSettled(providers.map(async ([provider,url,parse])=>{
    const r=await guardedFetch(url,{redirect:'error',signal:AbortSignal.timeout(3500)},{fetchImpl,allowHosts:['openlibrary.org','archive.org','www.googleapis.com']});
    if(!r.ok)throw Error('Book index unavailable');
    return parse(await r.json()).map(([title,names,year,url])=>({type:'book',provider,title:clean(title),authors:[names].flat().filter(Boolean).map(name=>({name:clean(name)})),year:Number(year)||null,url,text:''}));
  }));
  if(results.every(r=>r.status==='rejected'))throw Error('Book indexes unavailable');
  return results.flatMap(r=>r.value||[]);
}

export async function openLinks(records,options={}){
  if(!(options.email||process.env.UNPAYWALL_EMAIL))return records;
  const seen=new Set();
  await Promise.all(records.filter(r=>{
    const doi=normalizeDoi(r.doi);
    if(!doi||r.oaUrl||seen.has(doi)||suspect(r))return false;
    seen.add(doi);return true;
  }).slice(0,2).map(async r=>{
    const hit=await unpaywallLookup(r.doi,options);
    if(hit?.isOpenAccess&&safe(hit.oaUrl))Object.assign(r,hit);
  }));
  return records;
}

// Return only public citation fields. Descriptions and abstracts never become full text.
export function citations(records,query){
  const terms=[...new Set(query.toLowerCase().match(/[\p{L}\d]{3,}/gu)||[])];
  const withdrawn=new Set(records.filter(suspect).map(r=>normalizeDoi(r.doi)).filter(Boolean));
  const rows=[];
  for(const r of records){
    const title=clean(r.title),doi=normalizeDoi(r.doi),url=doi?'https://doi.org/'+doi:safe(r.url);
    if(!title||!url||suspect(r)||withdrawn.has(doi))continue;
    const key=title.toLowerCase().replace(/[^\p{L}\d]/gu,'');
    const hits=terms.filter(t=>title.toLowerCase().includes(t)).length;
    const score=hits*5+Number(!!doi)+Number(!!r.authors?.length)+Number(!!r.year);
    rows.push({key,score,title,doi,url,year:Number(r.year)||null,authors:(r.authors||[]).slice(0,30).map(author).filter(Boolean),journal:clean(r.journal||r.venue),vol:clean(r.volume||r.vol),issue:clean(r.issue),pages:clean(r.pages),src:clean(r.provider||r.source),oaUrl:r.isOpenAccess?safe(r.oaUrl):''});
  }
  const out=[];
  for(const {key,score,...row} of rows.sort((a,b)=>b.score-a.score)){
    const hit=out.find(x=>row.doi&&x.doi?x.doi===row.doi:x.key===key&&x.year===row.year);
    if(hit)hit.oaUrl ||= row.oaUrl;
    else out.push({...row,key});
  }
  return out.slice(0,20).map(({key,...row})=>row);
}
