-- Empty reference store only. Run once in the confirmed target with pgvector in extensions.
-- No changes to existing tables or memberships. Any name collision aborts the transaction.
begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,public,extensions;
create role scholi_reference_reader nologin noinherit nobypassrls;
create schema scholi_reference;
revoke all on schema scholi_reference from public,anon,authenticated,service_role;
create table public.dc_records (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title))>0),
 identifier text not null default '', creator text[] not null default '{}',
 subject text[] not null default '{}', year integer, publisher text,
 type text not null default 'educational',relation text,
 source text not null check (source ~ '^https://[^/@[:space:]]+(/[^[:space:]]*)?$'),
 is_approved boolean not null default false
);
create table public.dc_chunks (
 id uuid primary key default gen_random_uuid(),
 record_id uuid not null references public.dc_records(id) on delete cascade,
 content text not null check (length(trim(content)) between 16 and 8000),
 embedding extensions.vector(1536)
);
create index dc_chunks_parent on public.dc_chunks(record_id);
create index dc_chunks_full_text on public.dc_chunks using gin(to_tsvector('simple',content));
create table scholi_reference.visibility (
 record_id uuid not null references public.dc_records(id) on delete cascade,
 school_id uuid not null references public.schools(id) on delete cascade,
 primary key(record_id,school_id)
);
create index reference_visibility_school on scholi_reference.visibility(school_id);
revoke all on public.dc_records,public.dc_chunks,scholi_reference.visibility from public,anon,authenticated,service_role;
alter table public.dc_records enable row level security;
alter table public.dc_chunks enable row level security;
alter table scholi_reference.visibility enable row level security;
grant usage on schema public,extensions,scholi_reference to scholi_reference_reader;
grant select on public.dc_records,public.dc_chunks to scholi_reference_reader;
create function scholi_reference.can_read(rid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (select 1 from scholi_reference.visibility v
 join public.schools s on s.id=v.school_id
 where v.record_id=rid and s.enabled and s.slug=nullif(current_setting('scholi.school',true),'')
 and (s.license_until is null or s.license_until>now()))
$$;
revoke all on function scholi_reference.can_read(uuid) from public,anon,authenticated,service_role;
grant execute on function scholi_reference.can_read(uuid) to scholi_reference_reader;
create policy approved_records on public.dc_records for select to scholi_reference_reader
 using (is_approved and scholi_reference.can_read(id));
create policy approved_chunks on public.dc_chunks for select to scholi_reference_reader
 using (exists(select 1 from public.dc_records r where r.id=record_id));
commit;
