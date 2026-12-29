import {embed} from './search.mjs';
import {school} from '../school-scope.mjs';
import {words} from '../references.mjs';

// Reuse ingested DC chunks. Title and subject affect ranking only, never evidence.
export const hybridSQL=`
with q as (select to_tsquery('simple',$1) ts),
ranked as (
 select r.id,r.title,r.creator,r.year,r.source,r.identifier,r.publisher,c.content,
 ts_rank_cd(to_tsvector('simple',c.content),q.ts) lexical,
 ts_rank_cd(to_tsvector('simple',concat_ws(' ',r.title,array_to_string(r.subject,' '))),q.ts) metadata,
 coalesce(1-(c.embedding <=> $2::vector),0) semantic
 from public.dc_records r join public.dc_chunks c on c.record_id=r.id cross join q
 where r.is_approved and (to_tsvector('simple',c.content) @@ q.ts
 or ($2::vector is not null and 1-(c.embedding <=> $2::vector)>=0.60))
), best as (
 select distinct on(id) *, lexical + 0.5*metadata + semantic as relevance
 from ranked order by id,relevance desc
)
select * from best order by relevance desc limit 8`;
let pool;
export async function readApproved(db,tenant,terms,vector){
 await db.query('begin read only');
 try{
  await db.query('set local role scholi_reference_reader');
  await db.query('set local row_security = on');
  await db.query('set local search_path = pg_catalog, public, extensions');
  await db.query("select set_config('scholi.school',$1,true)",[tenant||'']);
  const {rows:[state]}=await db.query("select row_security_active('public.dc_records') and row_security_active('public.dc_chunks') as enforced");
  if(!state.enforced)throw Error('Reference RLS required');
  return (await db.query(hybridSQL,[terms,vector])).rows;
 }finally{await db.query('rollback')}
}
export async function approved(query){
 const tenant=school();
 if(!tenant)return [];
 const connectionString=process.env.SCHOLI_REFERENCE_DATABASE_URL;
 const terms=[...new Set(words(query))].slice(0,12).join(' | ');
 if(!connectionString||!terms)return [];
 const {Pool}=await import('pg');
 pool??=new Pool({connectionString,max:2,connectionTimeoutMillis:1000,statement_timeout:1500,allowExitOnIdle:true});
 const embedding=process.env.SCHOLI_KNOWLEDGE_OPENAI_KEY?await embed(query).catch(()=>null):null;
 const vector=embedding?.length===1536&&embedding.every(Number.isFinite)?JSON.stringify(embedding):null;
 const db=await pool.connect();
 try{
  const rows=await readApproved(db,tenant,terms,vector);
  return sourceRecords(rows);
 }finally{db.release(true)}
}
export function sourceRecords(rows){
  return rows.flatMap(r=>{
   const doi=String(r.identifier).match(/^(?:https:\/\/doi\.org\/|doi:)?(10\.\d{4,9}\/\S+)$/i)?.[1];
   const url=doi?'https://doi.org/'+doi:[r.source,r.identifier].find(s=>/^https:\/\//i.test(s));
   if(!url||!r.title||!URL.canParse(url))return [];
   const link=new URL(url);
   if(link.protocol!=='https:'||link.username||link.password)return [];
   return [{title:r.title,authors:(r.creator||[]).map(name=>({name})),year:r.year,publisher:r.publisher,
    type:'educational',provider:'Curated library',url,doi,text:r.content.replace(/^Title:.*\nCreator:.*\nDate:.*\n\n/,'')}];
  });
}
