import pg from 'pg';
import {classifyMetadata} from '../lib/library-classification.mjs';
import {normalizeRecord} from '../lib/universal-library.mjs';
const {SCHOLI_HARVEST_DATABASE_URL, SCHOLI_LIBRARY_CA_CERT, SCHOLI_HARVEST_CONTACT}=process.env;
if(!SCHOLI_HARVEST_DATABASE_URL) throw Error('Missing SCHOLI_HARVEST_DATABASE_URL repository secret');
if(!SCHOLI_HARVEST_CONTACT) throw Error('Missing SCHOLI_HARVEST_CONTACT repository variable');
const u=new URL(SCHOLI_HARVEST_DATABASE_URL);u.searchParams.delete('sslmode');u.searchParams.delete('ssl');
const pool=new pg.Pool({connectionString:u.toString(),ssl:{rejectUnauthorized:true,...(SCHOLI_LIBRARY_CA_CERT?{ca:SCHOLI_LIBRARY_CA_CERT.replace(/\\n/g,'\n')}: {})},max:1,connectionTimeoutMillis:5000});
const topic=process.argv[2]||'education';
const source='datacite';
try{
 const c=await pool.connect();
 try{
 await c.query('begin');
 await c.query('insert into scholi_library.harvest_checkpoints(source,topic) values($1,$2) on conflict do nothing',[source,topic]);
 const {rows:[state]}=await c.query('select next_page from scholi_library.harvest_checkpoints where source=$1 and topic=$2 for update',[source,topic]);
 const url=new URL('https://api.datacite.org/dois');url.searchParams.set('query',topic);url.searchParams.set('page[size]','100');url.searchParams.set('page[number]',String(state.next_page));url.searchParams.set('sort','created');
 const response=await fetch(url,{headers:{'User-Agent':'SCHOLI-Nexus/1.0 (mailto:'+SCHOLI_HARVEST_CONTACT+')'},signal:AbortSignal.timeout(30000),redirect:'error'});
 if(!response.ok)throw Error('Source HTTP '+response.status);
 const data=await response.json();if(!Array.isArray(data.data))throw Error('Invalid source payload');
 let inserted=0;
 for(const item of data.data){const a=item.attributes||{};const r=normalizeRecord({source,id:a.doi?.toLowerCase(),title:a.titles?.[0]?.title,authors:a.creators?.map(x=>x.name),kind:'academic',audience:'unclassified'});if(!r)continue;const result=await c.query('insert into scholi_library.records(source,id,title,authors,subjects,kind,audience) values($1,$2,$3,$4,$5,$6,$7) on conflict(source,id) do nothing',[r.source,r.id,r.title,r.authors,[...new Set([...r.subjects,...classifyMetadata(r).subjects])],r.kind,r.audience]);inserted+=result.rowCount;}
 if(data.links?.next)await c.query('update scholi_library.harvest_checkpoints set next_page=next_page+1,updated_at=now() where source=$1 and topic=$2',[source,topic]);
 await c.query('commit');console.log(JSON.stringify({source,topic,page:state.next_page,inserted,hasNext:!!data.links?.next}));
 }catch(e){await c.query('rollback');throw e;}finally{c.release();}
}finally{await pool.end();}
