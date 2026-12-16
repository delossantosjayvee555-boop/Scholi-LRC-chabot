-- Stage 3 draft; requires Stage 2 and existing reader schema.
begin;
create unique index if not exists chapters_work_id_pair on scholi_read.chapters(work_id,id);
create table if not exists scholi_read.chapter_completion (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 work_id text not null, chapter_id bigint not null,
 completed_at timestamptz not null default now(),
 primary key(user_id,work_id,chapter_id),
 foreign key(work_id,chapter_id) references scholi_read.chapters(work_id,id) on delete cascade
);
create table if not exists scholi_read.chapter_bookmarks (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 work_id text not null, chapter_id bigint not null,
 note text check(length(note)<=500), created_at timestamptz not null default now(),
 primary key(user_id,work_id,chapter_id),
 foreign key(work_id,chapter_id) references scholi_read.chapters(work_id,id) on delete cascade
);
do $$ declare t text; begin
 foreach t in array array['chapter_completion','chapter_bookmarks','progress','bookmarks','shelf'] loop
 execute format('alter table scholi_read.%I enable row level security',t);
 execute format('drop policy if exists own_rows on scholi_read.%I',t);
 execute format('create policy own_rows on scholi_read.%I for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',t);
 execute format('revoke all on scholi_read.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on scholi_read.%I to authenticated',t);
 end loop;
end $$;
grant usage on schema scholi_read to authenticated;
commit;
