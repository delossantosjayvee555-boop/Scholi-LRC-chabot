import pg from 'pg';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {normalizeRecord} from '../lib/universal-library.mjs';
const input=process.argv[2];
if(!input||!process.env.SCHOLI_LIBRARY_DATABASE_URL)throw Error('Supply JSONL path and SCHOLI_LIBRARY_DATABASE_URL');
const pool=new pg.Pool({connectionString:process.env.SCHOLI_LIBRARY_DATABASE_URL,max:1,connectionTimeoutMillis:10000,statement_timeout:30000});
let batch=[],count=0,skipped=0;
async function flush(){
 if(!batch.length)return;
 const unique=[...new Map(batch.map(r=>[r.source+':'+r.id,r])).values()];
 await pool.query("insert into scholi_library.records(source,id,title,authors,subjects,kind) select source,id,title,authors,subjects,kind from jsonb_to_recordset($1::jsonb) as r(source text,id text,title text,authors text[],subjects text[],kind text) on conflict(source,id) do update set title=excluded.title,authors=excluded.authors,subjects=excluded.subjects,kind=excluded.kind,updated_at=now(),audience=case when records.title=excluded.title and records.authors=excluded.authors and records.subjects=excluded.subjects and records.kind=excluded.kind then records.audience else 'unclassified' end",[JSON.stringify(unique)]);
 count+=unique.length;batch=[];
}
try{for await(const line of createInterface({input:createReadStream(input),crlfDelay:Infinity})){let r;try{r=normalizeRecord(JSON.parse(line))}catch{}if(!r){skipped++;continue}batch.push(r);if(batch.length>=250)await flush()}await flush();console.log(JSON.stringify({processed:count,skipped}));}finally{await pool.end()}
