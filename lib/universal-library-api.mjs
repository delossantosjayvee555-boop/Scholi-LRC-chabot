import {normalizeRecord} from './universal-library.mjs';
import pg from 'pg';
let pool;
export async function universalLibrary(request){
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
 if(request.method!=='GET')return reply({error:'Use GET'},405);
 const q=new URL(request.url).searchParams.get('q')?.trim();
 if(!q||q.length>200)return reply({error:'Query must contain 1–200 characters'},400);
 const connectionString=process.env.SCHOLI_LIBRARY_DATABASE_URL?.trim();
 if(!connectionString)return reply({error:'Library not configured'},503);
 try{
 const url=new URL(connectionString);
 if(!['postgres:','postgresql:'].includes(url.protocol))throw Error('Invalid database protocol');
 url.searchParams.delete('sslmode');
 url.searchParams.delete('ssl');
 pool??=new pg.Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true,...(process.env.SCHOLI_LIBRARY_CA_CERT?{ca:process.env.SCHOLI_LIBRARY_CA_CERT.replace(/\\n/g,'\n')}: {})},max:2,connectionTimeoutMillis:4000,statement_timeout:5000,idleTimeoutMillis:10000});
 const {rows}=await pool.query("select source,id,title,authors,subjects,kind,audience from scholi_library.records where audience='reviewed-child-safe' and to_tsvector('simple',title) @@ plainto_tsquery('simple',$1) order by title limit 30",[q]);
 return reply({records:rows.map(normalizeRecord).filter(r=>r&&r.audience==='reviewed-child-safe'),access:'metadata-only'});
 }catch(e){console.warn('Library database error',typeof e.code==='string'&&/^[A-Z0-9_]{1,40}$/.test(e.code)?e.code:'unknown');return reply({error:'Library temporarily unavailable'},503);}
}
