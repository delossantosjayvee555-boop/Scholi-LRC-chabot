-- Run once as the knowledge database administrator, after checking existing
-- readers have their own policies. Does not grant access to anon/authenticated.
begin;
create role scholi_reference_reader nologin nosuperuser nobypassrls;
create schema scholi_reference;
revoke all on schema scholi_reference from public;
create table scholi_reference.visibility (
 record_id text not null, audience text not null check (audience <> ''),
 primary key (record_id,audience)
);
grant usage on schema scholi_reference,public to scholi_reference_reader;
grant select on scholi_reference.visibility, public.dc_records, public.dc_chunks to scholi_reference_reader;
alter table public.dc_records enable row level security;
alter table public.dc_chunks enable row level security;
create policy ref_records on public.dc_records for select to scholi_reference_reader using (true);
create policy ref_record_guard on public.dc_records as restrictive for select to scholi_reference_reader
using (is_approved and exists (select 1 from scholi_reference.visibility v
 where v.record_id=dc_records.id::text and v.audience in ('*',nullif(current_setting('scholi.school',true),''))));
create policy ref_chunks on public.dc_chunks for select to scholi_reference_reader using (true);
create policy ref_chunk_guard on public.dc_chunks as restrictive for select to scholi_reference_reader
using (exists (select 1 from public.dc_records r where r.id=dc_chunks.record_id));
create index if not exists ref_fts on public.dc_chunks using gin(to_tsvector('simple',content));
commit;
