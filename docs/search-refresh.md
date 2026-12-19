# Search and metadata updates

The homepage research search and the metadata tool use an in-process BM25 index of public OpenAlex records. The bundled snapshot contains 75 unique DOIs from six topic searches across Philippine and global scopes. A match identifies a publication for further review. Saved records supply no quotations or abstracts. Live records take precedence and a matching retraction flag excludes a duplicate.

Run `node scripts/build-search-seed.mjs` to rebuild the snapshot from OpenAlex bibliographic metadata (CC0). The build uses 12 preset queries for open-access articles since 2019, selecting highly cited candidates and omitting records with potentially truncated author lists. Review the generated JSON before committing it. The seed is a discovery sample, not a representative bibliography.

## Scheduled collection

Vercel calls `/api/metadata/refresh` daily at 03:15 UTC (11:15 Philippine time). The route checks the bearer token against `CRON_SECRET`. Set the following server variables in the deployment to enable incremental collection.

- `CRON_SECRET` for Vercel cron authentication
- `SCHOLI_METADATA_REFRESH=1`
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for a writable Redis database
- Optional `OPENALEX_API_KEY` and `OPENALEX_MAILTO` for the harvest adapter

Each successful run processes one preset batch of at most 15 works. The first cycle advances through the presets, the second revisits page one for new publications, and the next resumes backfill. Pagination stops at ten pages per preset and wraps. The collection retains up to 600 unique DOIs in addition to the bundled snapshot. It stores no user queries, full texts or abstracts. Page-based discovery can miss changes between runs. Recheck an older record with its publisher before citing it.

A short lock prevents concurrent runs. A failed request leaves the prior checkpoint intact. The endpoint returns a record count after an update and reports disabled storage or an already completed day without advancing progress. With Redis unavailable, discovery can still use the bundled index. Set `SCHOLI_METADATA_REFRESH=0` to disable stored collection reads and writes.

## Evidence and verification

The DOI tool checks the resolver response and matches the Crossref DOI. A redirect confirms registration routing only. Publisher pages are never followed by the DOI check. A missing record, timeout or rate limit cannot establish whether the publisher page is available. The age flag prompts review of materials older than ten years and does not disqualify historical evidence.

OpenConcept adds institutional pages, ERIC for education queries and Europe PMC for academic searches. Selected open-access PMC articles can supply body paragraphs after identifier and CC BY or CC0 checks. If the primary XML request times out or encounters a server error, the fallback uses NCBI EFetch with the same numeric PMC ID. Restricted or unavailable text stays at abstract level. Repository links are separate from the OpenAlex search for repository copies with Philippine affiliations.

Run `node --test tests/search-intelligence.test.mjs` for offline regression checks.
