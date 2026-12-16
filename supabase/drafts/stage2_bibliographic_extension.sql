-- Stage 2 draft: apply only after staging validation of 001 and 002.
begin;
create table if not exists scholi_read.publishers (
 id text primary key, name text not null, homepage text not null check(homepage ~ '^https://'),
 allowed_hosts text[] not null default '{}', terms_url text, metadata_permission text not null default 'pending' check(metadata_permission in ('pending','approved','denied')), reviewed_at timestamptz
);
create table if not exists scholi_read.chapters (
 id bigint generated always as identity primary key,
 work_id text not null references scholi_read.works(id) on delete cascade,
 publisher_id text not null references scholi_read.publishers(id),
 external_id text not null, label text not null, title text, sort_order numeric(12,4) not null check(sort_order >= 0),
 language text not null default 'en', official_url text not null check(official_url ~ '^https://'),
 access_type text not null default 'unknown' check(access_type in ('free','paid','subscription','unknown')),
 published_at timestamptz, verified_at timestamptz,
 unique(work_id,publisher_id,external_id,language)
);
create index if not exists chapters_work_order on scholi_read.chapters(work_id,language,sort_order);
create table if not exists scholi_read.cover_permissions (
 id bigint generated always as identity primary key,
 work_id text not null references scholi_read.works(id) on delete cascade,
 asset_url text not null check(asset_url ~ '^https://'), evidence_url text,
 permission text not null default 'pending' check(permission in ('pending','approved','denied','revoked')),
 commercial_use boolean not null default false, attribution text, reviewed_at timestamptz, expires_at timestamptz,
 unique(work_id,asset_url), check(permission <> 'approved' or (evidence_url is not null and reviewed_at is not null))
);
create table if not exists scholi_read.recommendations (
 work_id text primary key references scholi_read.works(id) on delete cascade,
 publisher_id text not null references scholi_read.publishers(id),
 rank int not null default 0, enabled boolean not null default false,
 school_approved boolean not null default false, official_url text not null check(official_url ~ '^https://'),
 reviewed_at timestamptz, starts_at timestamptz not null default now(), ends_at timestamptz,
 check(ends_at is null or ends_at > starts_at), check(not enabled or reviewed_at is not null)
);
create table if not exists scholi_read.release_history (
 id bigint generated always as identity primary key, chapter_id bigint not null references scholi_read.chapters(id) on delete cascade,
 observed_at timestamptz not null default now(), event_type text not null check(event_type in ('published','updated','withdrawn'))
);
-- Keep all new metadata administrative/server-only until an audited API is implemented.
do $$ declare t text; begin
 foreach t in array array['publishers','chapters','cover_permissions','recommendations','release_history'] loop
 execute format('alter table scholi_read.%I enable row level security',t);
 execute format('revoke all on scholi_read.%I from public, anon, authenticated',t);
 execute format('grant select,insert,update,delete on scholi_read.%I to service_role',t);
 end loop;
end $$;
grant usage on schema scholi_read to service_role;
grant usage,select on sequence scholi_read.chapters_id_seq,scholi_read.cover_permissions_id_seq,scholi_read.release_history_id_seq to service_role;
-- Only the server may query this projection; validate destination hosts against allowed_hosts before returning URLs.
create or replace view scholi_read.approved_recommendations with (security_invoker=true) as
select w.id,w.title,w.kind,w.status,w.chapters,r.official_url,r.rank,
 c.asset_url as cover_url,c.attribution,p.name as publisher,
 (select string_agg(wc.name, ', ' order by wc.position) from scholi_read.work_creators wc where wc.work_id=w.id and wc.role='author') as author
from scholi_read.recommendations r join scholi_read.works w on w.id=r.work_id
join scholi_read.publishers p on p.id=r.publisher_id
join lateral (select cp.asset_url,cp.attribution from scholi_read.cover_permissions cp where cp.work_id=w.id and cp.permission='approved' and cp.commercial_use and (cp.expires_at is null or cp.expires_at>now()) order by cp.reviewed_at desc,cp.id desc limit 1) c on true
where r.enabled and r.school_approved and w.rating='general' and p.metadata_permission='approved' and r.starts_at<=now() and (r.ends_at is null or r.ends_at>now());
revoke all on scholi_read.approved_recommendations from public,anon,authenticated;
grant select on scholi_read.approved_recommendations to service_role;
alter view scholi_read.works_school set (security_invoker=true);
commit;
