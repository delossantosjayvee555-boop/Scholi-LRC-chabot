import {readFileSync} from 'node:fs';
const fold=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
let directory;
function entries(){
 if(directory)return directory;
 const {sources}=JSON.parse(readFileSync(new URL('../public/research-registry.json',import.meta.url),'utf8'));
 const {picks}=JSON.parse(readFileSync(new URL('../public/shelf-picks.json',import.meta.url),'utf8'));
 const rows=[
  ...sources.filter(x=>x.adapter==='link-only').map(x=>({title:x.name,detail:x.scope+' · '+x.note,url:x.url,type:'research'})),
  ...picks.map(x=>({title:x.title,detail:[x.author,x.kind,x.also].filter(Boolean).join(' · '),url:x.url,type:'shelf'}))
 ];
 directory=rows.filter(x=>{
   try{const u=new URL(x.url);return u.protocol==='https:'&&!u.username&&!u.password}
   catch{return false}
 });
 return directory;
}
export function discover(request){
 const send=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store'}});
 if(request.method!=='GET')return send({error:'Use GET.'},405);
 const params=new URL(request.url).searchParams;
 const query=(params.get('q')||'').trim(),type=params.get('type')||'all';
 if(query.length>160||!['all','research','shelf'].includes(type))return send({error:'Invalid search.'},400);
 const terms=fold(query).split(/\s+/);
 try{
  const items=entries().filter(row=>(type==='all'||type===row.type)&&terms.every(t=>fold(row.title+' '+row.detail).includes(t)));
  return send({items,total:items.length});
 }catch{return send({error:'Directory unavailable.'},503)}
}
