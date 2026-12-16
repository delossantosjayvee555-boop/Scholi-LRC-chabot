-- Per-user reading state (individual-accounts Supabase project; user_id = auth.uid()).
create table if not exists scholi_read.progress(
  user_id uuid not null, work_id text not null, chapter int not null default 0, page int not null default 0,
  ratio real not null default 0 check (ratio between 0 and 1), mode text, updated_at timestamptz not null default now(),
  primary key(user_id, work_id));
create table if not exists scholi_read.bookmarks(
  id uuid primary key default gen_random_uuid(), user_id uuid not null, work_id text not null,
  chapter int not null, page int not null, note text check (length(note) <= 500), created_at timestamptz not null default now());
create index if not exists bookmarks_user_work on scholi_read.bookmarks(user_id, work_id);
create table if not exists scholi_read.shelf(
  user_id uuid not null, work_id text not null, shelf text not null default 'saved' check (shelf in ('saved','reading','finished')),
  added_at timestamptz not null default now(), primary key(user_id, work_id));
alter table scholi_read.progress enable row level security;
alter table scholi_read.bookmarks enable row level security;
alter table scholi_read.shelf enable row level security;
do $$ declare t text; begin
  foreach t in array array['progress','bookmarks','shelf'] loop
    execute format('drop policy if exists own_rows on scholi_read.%I', t);
    execute format('create policy own_rows on scholi_read.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop; end $$;
