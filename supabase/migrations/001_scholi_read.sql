-- SCHOLI READ catalogue schema (custom, replaces MARC 21). Postgres / Supabase.
-- Public bibliographic metadata only. Full text is never stored here.
create schema if not exists scholi_read;

create table if not exists scholi_read.categories(
  slug text primary key, label text not null, parent text references scholi_read.categories(slug), sort int not null default 0);

insert into scholi_read.categories(slug,label,parent,sort) values
 ('fiction','Fiction',null,1),('novels','Novels','fiction',2),('light-novels','Light novels','fiction',3),('picture-books','Picture books','fiction',4),
 ('comics','Comics & graphic works',null,5),('manga','Manga (Japan)','comics',6),('manhwa','Manhwa (Korea)','comics',7),('manhua','Manhua (China)','comics',8),
 ('webcomics','Webcomics & webtoons','comics',9),('graphic-novels','Graphic novels','comics',10),
 ('nonfiction','Non-fiction',null,11),('academic','Academic & open textbooks','nonfiction',12),('filipiniana','Filipiniana',null,13),('classics','Classics (public domain)',null,14)
on conflict(slug) do nothing;

create table if not exists scholi_read.works(
  id text primary key,                         -- '<source>:<sourceId>'
  source text not null check (source ~ '^[a-z0-9-]{2,40}$'),
  source_id text not null,
  source_url text,
  title text not null check (length(title) between 1 and 300),
  subtitle text, alt_titles text[] not null default '{}',
  kind text not null check (kind in ('novel','light-novel','manga','manhwa','manhua','webcomic','graphic-novel','picture-book','nonfiction','academic','filipiniana','other')),
  language text, original_language text, year int check (year is null or year between 1 and 2199),
  publisher text, description text,
  status text not null default 'unknown' check (status in ('ongoing','completed','hiatus','cancelled','unknown')),
  chapters int, volumes int, cover_url text,
  rating text not null default 'unrated' check (rating in ('general','teen','mature','unrated')),
  access text not null default 'metadata-only' check (access in ('read-here','official-link','metadata-only')),
  rights_status text not null default 'unknown' check (rights_status in ('public-domain','open-license','user-upload','institutional','copyrighted','unknown')),
  rights_statement text, rights_license text,
  readable jsonb,                              -- {type:'gutenberg',id:'1342'} etc.
  tags text[] not null default '{}', subjects text[] not null default '{}',
  harvested_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(source, source_id),
  -- Core rights rule: only freely readable works may be offered as "read-here".
  constraint read_here_requires_free_rights check (access <> 'read-here' or (rights_status in ('public-domain','open-license','user-upload','institutional') and readable is not null))
);
create index if not exists works_kind_idx on scholi_read.works(kind);
create index if not exists works_title_fts on scholi_read.works using gin (to_tsvector('simple', title || ' ' || coalesce(subtitle,'')));
create index if not exists works_tags_idx on scholi_read.works using gin(tags);

create table if not exists scholi_read.work_creators(
  work_id text references scholi_read.works(id) on delete cascade, position int not null,
  name text not null, role text not null default 'author' check (role in ('author','artist','illustrator','translator','editor')),
  born int, died int, primary key(work_id, position));
create index if not exists work_creators_name_idx on scholi_read.work_creators(lower(name));

create table if not exists scholi_read.work_categories(
  work_id text references scholi_read.works(id) on delete cascade, category text references scholi_read.categories(slug),
  primary key(work_id, category));

create table if not exists scholi_read.work_identifiers(
  work_id text references scholi_read.works(id) on delete cascade, scheme text not null, value text not null, primary key(work_id, scheme, value));
create index if not exists work_identifiers_lookup on scholi_read.work_identifiers(scheme, value);

create table if not exists scholi_read.work_links(
  id bigint generated always as identity primary key, work_id text references scholi_read.works(id) on delete cascade,
  label text not null, url text not null check (url ~ '^https://'), kind text not null default 'info' check (kind in ('official','read','info')));

-- Public catalogue is read-only to anonymous users; writes come from the harvest job (service role).
alter table scholi_read.works enable row level security;
alter table scholi_read.work_creators enable row level security;
alter table scholi_read.work_categories enable row level security;
alter table scholi_read.work_identifiers enable row level security;
alter table scholi_read.work_links enable row level security;
alter table scholi_read.categories enable row level security;
do $$ declare t text; begin
  foreach t in array array['works','work_creators','work_categories','work_identifiers','work_links','categories'] loop
    execute format('drop policy if exists read_all on scholi_read.%I', t);
    execute format('create policy read_all on scholi_read.%I for select using (true)', t);
  end loop; end $$;
-- School mode view: only general-rated works.
create or replace view scholi_read.works_school with (security_invoker=true) as select * from scholi_read.works where rating = 'general';
