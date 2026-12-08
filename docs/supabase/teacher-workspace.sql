-- Teacher's Toolkit: cloud workspace and shared library.
-- Run once in the Supabase SQL editor (it is safe to run again). Nothing here is applied automatically.
-- Access model: RLS is ON and there are NO policies, and anon/authenticated are revoked, so only the server's
-- service-role key (used by /api/teacher/workspace after it has checked the school Microsoft sign-in) can read or write.

create table if not exists public.teacher_workspaces (
  tenant_id   uuid        not null,
  owner_oid   uuid        not null,
  owner_name  text        not null default '',
  data        jsonb       not null,
  version     integer     not null default 1 check (version >= 1),
  updated_at  timestamptz not null default now(),
  primary key (tenant_id, owner_oid),
  constraint teacher_workspaces_data_object check (jsonb_typeof(data) = 'object'),
  constraint teacher_workspaces_data_size   check (pg_column_size(data) <= 2000000)
);

create table if not exists public.teacher_shared (
  id          uuid        primary key default gen_random_uuid(),
  tenant_id   uuid        not null,
  owner_oid   uuid        not null,
  owner_name  text        not null default '',
  kind        text        not null check (kind in ('plan', 'resources', 'bank')),
  title       text        not null check (char_length(title) between 1 and 120),
  summary     text        not null default '' check (char_length(summary) <= 300),
  body        jsonb       not null check (jsonb_typeof(body) = 'object' and pg_column_size(body) <= 300000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists teacher_shared_tenant_idx on public.teacher_shared (tenant_id, kind, updated_at desc);
create index if not exists teacher_shared_owner_idx  on public.teacher_shared (tenant_id, owner_oid);

create table if not exists public.teacher_audit (
  id        bigserial   primary key,
  tenant_id uuid        not null,
  actor_oid uuid        not null,
  action    text        not null check (char_length(action) <= 60),
  at        timestamptz not null default now()
);
create index if not exists teacher_audit_tenant_idx on public.teacher_audit (tenant_id, at desc);

alter table public.teacher_workspaces enable row level security;
alter table public.teacher_shared     enable row level security;
alter table public.teacher_audit      enable row level security;

revoke all on public.teacher_workspaces, public.teacher_shared, public.teacher_audit from anon, authenticated;
revoke all on sequence public.teacher_audit_id_seq from anon, authenticated;
