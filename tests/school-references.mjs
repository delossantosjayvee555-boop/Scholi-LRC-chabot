import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readApproved,sourceRecords} from '../lib/knowledge/reference-search.mjs';
import {importApproved,prepareRecords} from '../scripts/import-reviewed-library.mjs';
import {checkAnswer} from '../lib/post-references.mjs';
const db=new PGlite({extensions:{vector}});
await db.exec(`create schema extensions;create extension vector with schema extensions;
set search_path=public,extensions;create role anon;create role authenticated;create role service_role;
create table schools(id uuid primary key default gen_random_uuid(),slug text,enabled boolean default true,license_until timestamptz default now()+interval '2 days',account_kind text default 'institution');
insert into schools(slug) values ('alpha'),('beta');`);
await db.exec(readFileSync(new URL('./fixtures/reference-store.sql',import.meta.url),'utf8'));
const text='Photosynthesis converts light energy into chemical energy.';
const record={approved:true,externalCheckingApproved:true,staffOnly:false,reviewId:'fixture',url:'https://example.org/lesson',title:'Test lesson',text,subject:['biology']};
const data={school:'alpha',records:[record]};
for(const change of [{approved:false},{staffOnly:true},{externalCheckingApproved:false},{reviewId:''},{url:'http://example.org'}])
 assert.throws(()=>prepareRecords({...data,records:[{...record,...change}]}));
assert.equal(await importApproved(db,data),1);
await assert.rejects(importApproved(db,{...data,records:[{...record,url:'https://example.org/new'},record]}));
assert.equal((await db.query('select count(*)::int n from public.dc_records')).rows[0].n,1);
const lookup=async tenant=>sourceRecords(await readApproved(db,tenant,'photosynthesis',null));
for(const tenant of ['beta','',null,'missing','alpha']){
 const r=await checkAnswer({question:'What is photosynthesis?',statements:[text]},{
  library:()=>lookup(tenant),web:async()=>[],match:()=>[{n:1,source:'S1',sentence:1}]
 });
 assert.deepEqual(r.references.map(x=>x.url),tenant==='alpha'?[record.url]:[]);
}
await db.exec("update public.schools set enabled=false where slug='alpha'");
assert.deepEqual(await lookup('alpha'),[]);
await db.exec("update public.schools set enabled=true;update public.dc_records set is_approved=false");
assert.deepEqual(await lookup('alpha'),[]);
console.log('Approval, rollback, restricted retrieval, source display, cross-school, disabled, revocation passed');
await db.close();
