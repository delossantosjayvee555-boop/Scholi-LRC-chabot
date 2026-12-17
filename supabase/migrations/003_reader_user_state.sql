-- Account sync: one JSON document per signed-in reader (progress, bookmarks, shelf, tracker). RLS = own row only.
create table if not exists scholi_read.user_state(
  user_id uuid primary key default auth.uid(),
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 262144),
  updated_at timestamptz not null default now());
alter table scholi_read.user_state enable row level security;
drop policy if exists own_state on scholi_read.user_state;
create policy own_state on scholi_read.user_state for all using (user_id = auth.uid()) with check (user_id = auth.uid());
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on scholi_read.user_state from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then grant select, insert, update on scholi_read.user_state to authenticated; end if;
end $$;
-- Dashboard: Settings > API > Exposed schemas must include scholi_read for PostgREST to serve it.
