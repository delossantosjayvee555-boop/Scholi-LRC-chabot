-- Populate membership from a trusted school roster only. One classroom per account.
create table scholi_read.robot_members (
  user_id uuid primary key, classroom uuid not null, teacher boolean not null default false
);
alter table scholi_read.robot_members enable row level security;
create policy own_membership on scholi_read.robot_members for select to authenticated
  using (user_id = (select auth.uid()));
create table scholi_read.robot_projects (
  id uuid primary key, owner_id uuid not null default auth.uid(), classroom uuid not null,
  project jsonb not null check(jsonb_typeof(project)='object' and octet_length(project::text)<=250000),
  visible boolean not null default false
);
alter table scholi_read.robot_projects enable row level security;
create policy read_projects on scholi_read.robot_projects for select to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from scholi_read.robot_members m where m.classroom=robot_projects.classroom and (m.teacher or visible)));
create policy submit_project on scholi_read.robot_projects for insert to authenticated
  with check (owner_id=(select auth.uid()) and not visible and classroom in (select classroom from scholi_read.robot_members));
create policy moderate on scholi_read.robot_projects for update to authenticated
  using (classroom in (select classroom from scholi_read.robot_members where teacher))
  with check (classroom in (select classroom from scholi_read.robot_members where teacher));
revoke all on scholi_read.robot_members, scholi_read.robot_projects from public, anon, authenticated;
grant usage on schema scholi_read to authenticated;
grant select on scholi_read.robot_members, scholi_read.robot_projects to authenticated;
grant insert(id,classroom,project),update(visible) on scholi_read.robot_projects to authenticated;
