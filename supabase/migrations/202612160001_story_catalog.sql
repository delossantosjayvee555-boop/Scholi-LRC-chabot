-- Story catalog for the homepage "Stories to read next" shelf.
-- Public catalog data only: no reader accounts and no reading progress live in this project.
-- Reading progress stays on the reader's device (see docs/STORIES.md) or, later, in the separate individual-accounts project.
create schema if not exists scholi_stories;
revoke all on schema scholi_stories from public, anon, authenticated;

create table scholi_stories.stories (
  id text primary key check (id ~ '^[a-z0-9-]{2,80}$'),
  title text not null check (char_length(title) between 1 and 120),
  title_alt text,
  author text,
  artist text,
  formats text[] not null check (cardinality(formats) > 0 and formats <@ array['manga','manhwa','manhua','webtoon']),
  genres text[] not null default '{}',
  status text not null default 'ongoing' check (status in ('ongoing','completed','hiatus')),
  summary text,
  language text not null default 'en',
  min_age smallint check (min_age is null or min_age between 0 and 21),
  age_rating text,
  approved boolean not null default false,
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per official reading site. Chapter counts differ between sites, so they belong here.
create table scholi_stories.story_sources (
  id bigint generated always as identity primary key,
  story_id text not null references scholi_stories.stories(id) on delete cascade,
  platform text not null,
  series_url text not null check (series_url ~ '^https://[^/@[:space:]]+(/|$)'),
  chapter_url_template text check (chapter_url_template is null or (chapter_url_template ~ '^https://[^/@[:space:]]+/' and position('{n}' in chapter_url_template) > 0)),
  is_official boolean not null default true,
  license_note text,
  total_chapters integer check (total_chapters is null or total_chapters > 0),
  chapters_as_of date,
  last_checked_at timestamptz,
  unique (story_id, platform)
);

-- Cover art is shown only after the librarian confirms permission to use it.
create table scholi_stories.story_covers (
  story_id text primary key references scholi_stories.stories(id) on delete cascade,
  cover_url text check (cover_url is null or cover_url ~ '^https://[^/@[:space:]]+/'),
  cover_credit text,
  cover_approved boolean not null default false,
  approved_by text,
  approved_at timestamptz
);

alter table scholi_stories.stories enable row level security;
alter table scholi_stories.story_sources enable row level security;
alter table scholi_stories.story_covers enable row level security;
revoke all on all tables in schema scholi_stories from public, anon, authenticated;

-- Exports the approved catalog in the exact shape of public/stories.json.
-- Run `select scholi_stories.catalog_json();` with the service role and save the result as public/stories.json.
create function scholi_stories.catalog_json()
returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(q.item order by q.sort_title), '[]'::jsonb)
  from (
    select s.title as sort_title,
      jsonb_strip_nulls(jsonb_build_object(
        'id', s.id,
        'title', s.title,
        'author', s.author,
        'formats', to_jsonb(s.formats),
        'platform', src.platform,
        'url', src.series_url,
        'chapterUrlTemplate', src.chapter_url_template,
        'chapters', src.total_chapters,
        'chaptersAsOf', src.chapters_as_of,
        'minAge', s.min_age,
        'ageRating', s.age_rating,
        'approved', true,
        'coverApproved', coalesce(c.cover_approved, false),
        'cover', case when c.cover_approved then c.cover_url end,
        'coverCredit', case when c.cover_approved then c.cover_credit end
      )) as item
    from scholi_stories.stories s
    join lateral (
      select x.* from scholi_stories.story_sources x
      where x.story_id = s.id and x.is_official
      order by x.id limit 1
    ) src on true
    left join scholi_stories.story_covers c on c.story_id = s.id
    where s.approved
  ) q
$$;
revoke all on function scholi_stories.catalog_json() from public, anon, authenticated;
