-- SCHOLI NEXUS tenant foundation. This migration provisions metadata only;
-- it does not migrate existing SSAM content or turn legacy API routes multi-tenant.
create extension if not exists pgcrypto;

create table if not exists public.tenants (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
 name text not null check (length(name) between 2 and 120),
 status text not null default 'provisioning' check (status in ('provisioning','active','suspended','closed')),
 settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.tenant_domains (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 hostname text not null unique check (hostname=lower(hostname) and hostname !~ '[/@: ]'),
 is_primary boolean not null default false,
 verification_token_hash text,
 verified_at timestamptz,
 created_at timestamptz not null default now(),
 unique(tenant_id,hostname)
);
create unique index if not exists tenant_domains_one_primary_idx on public.tenant_domains(tenant_id) where is_primary;

create table if not exists public.tenant_memberships (
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('tenant_owner','tenant_admin','librarian','teacher','member')),
 status text not null default 'invited' check (status in ('invited','active','suspended')),
 created_at timestamptz not null default now(),
 primary key(tenant_id,user_id)
);
create index if not exists tenant_memberships_user_idx on public.tenant_memberships(user_id,status);

create table if not exists public.tenant_subscriptions (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null unique references public.tenants(id) on delete cascade,
 plan text not null check (plan in ('starter','campus','network')),
 status text not null default 'pending' check (status in ('pending','trialing','active','past_due','suspended','canceled')),
 billing_provider text check (billing_provider is null or billing_provider in ('manual','stripe','paymongo')),
 provider_customer_id text,
 provider_subscription_id text unique,
 period_starts_at timestamptz,
 period_ends_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create or replace function public.scholi_is_tenant_member(target_tenant uuid)
returns boolean language sql stable security definer set search_path=public,auth set row_security=off as $$
 select exists(select 1 from public.tenant_memberships m where m.tenant_id=target_tenant and m.user_id=auth.uid() and m.status='active');
$$;
revoke all on function public.scholi_is_tenant_member(uuid) from public;
grant execute on function public.scholi_is_tenant_member(uuid) to authenticated;

alter table public.tenants enable row level security;
alter table public.tenant_domains enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.tenant_subscriptions enable row level security;
revoke all on public.tenants,public.tenant_domains,public.tenant_memberships,public.tenant_subscriptions from anon,authenticated;
grant select on public.tenants to authenticated;
grant select on public.tenant_memberships to authenticated;
create policy tenant_member_read_tenant on public.tenants for select to authenticated using (public.scholi_is_tenant_member(id));
create policy tenant_member_read_memberships on public.tenant_memberships for select to authenticated using (public.scholi_is_tenant_member(tenant_id));
-- Tenant domains and subscription/provider identifiers are private server-only metadata.
-- No client write policies are created. Provision and update using a trusted backend/service role.
