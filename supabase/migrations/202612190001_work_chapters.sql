-- Chapter-level bibliographic records for books (metadata only; no text is stored).
-- Each row points at the publisher's own chapter page, normally through the chapter DOI, so the visit happens on the publisher's site.
-- Comics keep using the live MangaDex feed (lib/read/official-chapters.mjs); this table is for books with chapter DOIs or a table of contents.
create table if not exists scholi_read.work_chapters(
  work_id text not null references scholi_read.works(id) on delete cascade,
  position int not null check (position >= 1),            -- 1-based order inside the book; progress and bookmarks use this number
  title text not null check (length(title) between 1 and 300),
  authors text[] not null default '{}',                   -- chapter authors for edited volumes
  page_first int check (page_first is null or page_first >= 0),
  page_last int check (page_last is null or page_last >= page_first),
  doi text check (doi is null or doi ~ '^10\.\d{4,9}/\S+$'),
  url text not null check (url ~ '^https://[^/@[:space:]]+/'),  -- publisher chapter page (https only, no credentials)
  publisher text,                                         -- shown as "Provided by ..."
  source text not null default 'crossref' check (source ~ '^[a-z0-9-]{2,40}$'),
  harvested_at timestamptz not null default now(),
  primary key (work_id, position)
);
create unique index if not exists work_chapters_doi_idx on scholi_read.work_chapters(work_id, lower(doi)) where doi is not null;

-- Same rule as the rest of the catalogue: anyone may read, only the harvest job (service role) writes.
alter table scholi_read.work_chapters enable row level security;
drop policy if exists read_all on scholi_read.work_chapters;
create policy read_all on scholi_read.work_chapters for select using (true);
