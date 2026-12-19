import {readFileSync} from 'node:fs';
export const base=JSON.parse(readFileSync(new URL('../public/open-works.json',import.meta.url)));
export function search({q='',coll,sort,page,size,from,to,subjects}){
 const tokens=q.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 const counts=new Map();
 const items=base.collection.filter(b=>{
  const words=[b.t,b.a,b.cn,b.sub,b.c].join(' ').toLowerCase();
  if((subjects&&!b.sub)||!tokens.every(w=>words.includes(w))||(from&&+b.y<+from)||(to&&(!b.y||+b.y>+to)))return false;
  counts.set(b.c,(counts.get(b.c)||0)+1);
  return !coll||b.c===coll;
 });
 items.sort((a,b)=>sort==='newest'?+b.y-+a.y:sort==='author'?a.a.localeCompare(b.a):a.t.localeCompare(b.t));
 size=Math.max(1,Math.min(50,parseInt(size)||12));
 const total=items.length,pages=Math.ceil(total/size)||1;
 page=Math.min(pages,Math.max(1,parseInt(page)||1));
 return {total,page,size,pages,q,items:items.slice((page-1)*size,page*size),facets:{coll:Object.fromEntries(counts)}};
}
export function publicAnswer(q,type){
 if(type==='library_info')return {reply:'Please use School Access at scholinexus.com for institution-specific library information.'};
 const books=search({q,size:5});
 return {intent:'CATALOG',reply:books.total?'Here are matching public works.':'Try a shorter title, author or topic in Find a Book.',books:{...books,facets:books.facets.coll},chips:[]};
}
