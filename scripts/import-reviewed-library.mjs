// Operator-only import for a librarian-reviewed export. No client endpoint.
// The restricted retrieval login cannot write to the store.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {validTenant} from '../lib/entitlements.mjs';

export function prepareRecords(manifest){
 if(!validTenant(manifest?.school)||!Array.isArray(manifest.records)||!manifest.records.length||manifest.records.length>500)
  throw Error('Expected a school slug and 1–500 approved records');
 const urls=new Set();
 return manifest.records.map(r=>{
  if(r.approved!==true||r.externalCheckingApproved!==true||r.staffOnly!==false||!r.reviewId?.trim())
   throw Error('Missing explicit review or external processing clearance');
  const url=new URL(r.url);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||urls.has(url.href))
   throw Error('Expected distinct canonical HTTPS URLs without credentials, queries or fragments');
  urls.add(url.href);
  if(typeof r.title!=='string'||!r.title.trim()||r.title.length>400||typeof r.text!=='string'||r.text.trim().length<16||r.text.length>120000||
   /@|\b(?:student id|school id|phone number|password|home address)\b|\d{7,}/i.test(r.text+r.title))throw Error('Check title, passage length and personal information');
  const chunks=[];
  for(const part of r.text.trim().split(/(?<!\b[A-Z]\.)(?<=[.!?])\s+|\n+/)){
   if(part.length>1500)throw Error('Break lengthy text into sentences');
   if(chunks.length&&chunks.at(-1).length+part.length<1200)chunks[chunks.length-1]+=' '+part;
   else chunks.push(part);
  }
  if(chunks.some(x=>x.length<16))throw Error('Check short or incomplete passages');
  return {url:url.href,title:r.title.trim(),creator:r.creator||[],subject:r.subject||[],chunks,review:r.reviewId.trim()};
 });
}

export async function importApproved(db,manifest){
 const records=prepareRecords(manifest);
 await db.query('begin');
 try{
  const {rows}=await db.query("select id from public.schools where slug=$1 and account_kind='institution' and enabled and license_until>now() for update",[manifest.school]);
  if(rows.length!==1)throw Error('No unique licensed school');
  const id=rows[0].id;
  for(const r of records){
   const existing=await db.query('select 1 from public.dc_records r join scholi_reference.visibility v on r.id=v.record_id where v.school_id=$1 and r.source=$2',[id,r.url]);
   if(existing.rows.length)throw Error('Source already present. Review the existing record first.');
   const result=await db.query('insert into public.dc_records(title,creator,subject,source,relation,is_approved) values ($1,$2,$3,$4,$5,true) returning id',[r.title,r.creator,r.subject,r.url,r.review]);
   const rid=result.rows[0].id;
   for(const chunk of r.chunks)await db.query('insert into public.dc_chunks(record_id,content) values($1,$2)',[rid,chunk]);
   await db.query('insert into scholi_reference.visibility(record_id,school_id) values($1,$2)',[rid,id]);
  }
  await db.query('commit');
  return records.length;
 }catch(e){await db.query('rollback');throw e}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const manifest=JSON.parse(await readFile(process.argv[2],'utf8'));
 const records=prepareRecords(manifest);
 if(process.argv[3]!=='--apply')console.log('Validated only',records.length);
 else{
  if(!process.env.SCHOLI_IMPORT_DATABASE_URL)throw Error('Missing operator connection');
  const {Client}=await import('pg');
  const db=new Client({connectionString:process.env.SCHOLI_IMPORT_DATABASE_URL,connectionTimeoutMillis:5000});
  await db.connect();
  try{console.log('Imported',await importApproved(db,manifest))}finally{await db.end()}
 }
}
