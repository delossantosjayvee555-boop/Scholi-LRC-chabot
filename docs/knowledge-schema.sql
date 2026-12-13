-- Unified knowledge store: Dublin Core records + pgvector chunks.
-- Run once. Safe to re-run (IF NOT EXISTS). Works on Supabase, Neon, Vercel Postgres.
-- NOTE: vector(1536) matches openai/text-embedding-3-small. If you change the
-- embedding model, change the dimension here AND in lib/knowledge/config.ts, then re-ingest.

CREATE EXTENSION IF NOT EXISTS vector;

-- array_to_string is only STABLE, so wrap it to use it in a generated column.
CREATE OR REPLACE FUNCTION immutable_array_to_string(text[], text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS
$$ SELECT array_to_string($1, $2) $$;

CREATE TABLE IF NOT EXISTS dc_records (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- The 15 Dublin Core elements
  identifier   text   NOT NULL UNIQUE,
  title        text   NOT NULL,
  creator      text[] NOT NULL DEFAULT '{}',
  subject      text[] NOT NULL DEFAULT '{}',   -- stored lower-cased for exact filtering
  description  text,
  publisher    text,
  contributor  text[] NOT NULL DEFAULT '{}',
  "date"       text,                            -- "2021", "2021-03", "2021-03-04" ...
  type         text,
  format       text,
  source       text,
  language     text,
  relation     text,                            -- e.g. journal / series the item belongs to
  coverage     text,
  rights       text,

  -- Pipeline columns
  origin       text    NOT NULL CHECK (origin IN ('toolkit','upload','crawl')),
  is_approved  boolean NOT NULL DEFAULT false,  -- curation gate
  content_hash text    NOT NULL,                -- sha256(metadata + body)
  body         text    NOT NULL DEFAULT '',

  -- Derived
  year int GENERATED ALWAYS AS (
    CASE WHEN substring("date" from '\d{4}') IS NULL THEN NULL
         ELSE substring("date" from '\d{4}')::int END
  ) STORED,
  fts tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', immutable_array_to_string(creator, ' ')), 'B') ||
    setweight(to_tsvector('english', immutable_array_to_string(subject, ' ')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dc_records_creator_gin  ON dc_records USING gin (creator);
CREATE INDEX IF NOT EXISTS dc_records_subject_gin  ON dc_records USING gin (subject);
CREATE INDEX IF NOT EXISTS dc_records_fts_gin      ON dc_records USING gin (fts);
CREATE INDEX IF NOT EXISTS dc_records_type_idx     ON dc_records (lower(type));
CREATE INDEX IF NOT EXISTS dc_records_year_idx     ON dc_records (year);
CREATE INDEX IF NOT EXISTS dc_records_approved_idx ON dc_records (is_approved) WHERE is_approved;

CREATE TABLE IF NOT EXISTS dc_chunks (
  id          bigserial PRIMARY KEY,
  record_id   uuid NOT NULL REFERENCES dc_records(id) ON DELETE CASCADE,
  chunk_index int  NOT NULL,
  content     text NOT NULL,                    -- includes Title/Creator/Date header
  embedding   vector(1536) NOT NULL,
  UNIQUE (record_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS dc_chunks_embedding_hnsw
  ON dc_chunks USING hnsw (embedding vector_cosine_ops);

-- Only the dedicated server-side reader should have SELECT privileges.
ALTER TABLE dc_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE dc_chunks ENABLE ROW LEVEL SECURITY;
