-- Reading progress for individual accounts.
-- Run this in the separate individual-accounts Supabase project (it needs Supabase Auth), NOT in the institutional project.
-- Until accounts exist, the homepage keeps reading progress on the reader's device (localStorage).
create table public.story_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id text not null check (story_id ~ '^[a-z0-9-]{2,80}$'),
  chapters_read integer not null default 0 check (chapters_read >= 0),
  saved boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

alter table public.story_progress enable row level security;

create policy "story_progress_select_own" on public.story_progress
  for select to authenticated using (user_id = (select auth.uid()));
create policy "story_progress_insert_own" on public.story_progress
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "story_progress_update_own" on public.story_progress
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "story_progress_delete_own" on public.story_progress
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.story_progress from anon;
grant select, insert, update, delete on public.story_progress to authenticated;
