import {readFileSync,writeFileSync} from 'node:fs';
const dir=JSON.parse(readFileSync('public/read-volume-links.json','utf8'));
for(const [id,slug] of [['spy-family','spy-x-family'],['one-piece','one-piece'],['naruto','naruto']]){
 const base='https://www.viz.com/'+slug;
 try{const r=await fetch(base,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);const html=await r.text();const found=new Map();
 for(const m of html.matchAll(/href=["']([^"']+)["']/gi)){let u;try{u=new URL(m[1],base);}catch{continue;}if(u.origin!=='https://www.viz.com')continue;const match=u.pathname.match(new RegExp('^/manga-books/manga/'+slug+'-volume-([0-9]+)/product/[0-9]+/?$'));if(!match)continue;found.set(u.href,{kind:'volume',label:'Volume '+match[1],url:u.href,publisher:'VIZ Media',verifiedOn:new Date().toISOString().slice(0,10),evidence:'Exact volume URL linked from official series page '+base});}
 const key='publisher-directory:'+id;const old=dir.works[key]||[];dir.works[key]=[...new Map([...old,...found.values()].map(x=>[x.url,x])).values()];console.log(JSON.stringify({id,discovered:found.size}));}catch(e){console.error(id,e.message);}
}
writeFileSync('public/read-volume-links.json',JSON.stringify(dir,null,2)+'\n');
