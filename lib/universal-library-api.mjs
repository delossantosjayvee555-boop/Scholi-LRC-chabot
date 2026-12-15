import pg from 'pg';
import {normalizeRecord} from './universal-library.mjs';
let pool;
export async function universalLibrary(request){
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
 if(request.method!=='GET') return reply({error:'Use GET'},405);
 const q=new URL(request.url).searchParams.get('q')?.trim();
 if(!q||q.length>200) return reply({error:'Query must contain 1–200 characters'},400);
 if(!process.env.SCHOLI_LIBRARY_DATABASE_URL) return reply({error:'Library not configured'},503);
 try{
 pool ||= new pg.Pool({connectionString:process.env.SCHOLI_LIBRARY_DATABASE_URL,max:2,connectionTimeoutMillis:4000,statement_timeout:5000});
 const {rows}=await pool.query("select source,id,title,authors,subjects,kind,audience from scholi_library.records where audience='reviewed-child-safe' and to_tsvector('simple',title) @@ plainto_tsquery('simple',$1) order by title limit 30",[q]);
 return reply({records:rows.map(normalizeRecord).filter(Boolean),access:'metadata-only'});
 }catch{return reply({error:'Library temporarily unavailable'},503);}
}
