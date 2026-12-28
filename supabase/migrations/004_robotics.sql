-- Populate membership from a trusted school roster only. One classroom per account.
create table public.robot_members (
  user_id uuid primary key, classroom uuid not null, teacher boolean not null default false
);
alter table public.robot_members enable row level security;
create policy own_membership on public.robot_members for select to authenticated
  using (user_id = (select auth.uid()));
create table public.robot_projects (
  id uuid primary key, owner_id uuid not null default auth.uid(), classroom uuid not null,
  project jsonb not null check(jsonb_typeof(project)='object' and octet_length(project::text)<=250000),
  visible boolean not null default false
);
alter table public.robot_projects enable row level security;
create policy read_projects on public.robot_projects for select to authenticated
  using (exists (
    select 1 from public.robot_members m where m.user_id=(select auth.uid()) and m.classroom=robot_projects.classroom and (owner_id=m.user_id or m.teacher or visible)));
create policy submit_project on public.robot_projects for insert to authenticated
  with check (owner_id=(select auth.uid()) and not visible and classroom in (select classroom from public.robot_members where user_id=(select auth.uid())));
create policy moderate on public.robot_projects for update to authenticated
  using (classroom in (select classroom from public.robot_members where teacher and user_id=(select auth.uid())))
  with check (classroom in (select classroom from public.robot_members where teacher and user_id=(select auth.uid())));
revoke all on public.robot_members, public.robot_projects from public, anon, authenticated;

grant select on public.robot_members to authenticated;
grant select(id,classroom,project,visible) on public.robot_projects to authenticated;
create index robot_projects_classroom on public.robot_projects(classroom);
grant insert(id,classroom,project),update(visible) on public.robot_projects to authenticated;
