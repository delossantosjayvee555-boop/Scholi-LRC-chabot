# Scholi 2.1 implementation notes

This extension is designed to coexist with the current Scholi catch-all API and the earlier `/api/academic` and `/academic.html` extension. It adds two specific serverless routes (`/api/images`, `/api/metadata`), a separate frontend (`/library-studio.html`), and a Supabase migration. Do not replace `api/[...path].mjs`, `public/index.html`, or `public/knowledge_base.json`.

Deploy only after checking the existing API route conventions and adding environment variables in Vercel. The image endpoint returns base64 PNG data to the browser; it does not store images permanently. The metadata save action requires the SQL migration and service-role key. No automatic website-wide crawling or automatic publication approval is implemented.


## Changes in this audit pass (2.1.1)

Bugs found and fixed
- `api/metadata.mjs`: Crossref search never worked (the code called `normalizeCrossref`, which did not exist). Fixed; OpenAlex now also returns volume, issue and pages; Crossref JATS abstracts are cleaned to plain text.
- `supabase/migrations/...sql`: failed in Postgres with "generation expression is not immutable" because `array_to_string()` is only STABLE. Fixed with an IMMUTABLE wrapper (`scholi_array_text`). Verified by running the migration twice, an upsert on `doi`, and a full-text query in a real Postgres engine (PGlite). The unneeded `pgcrypto` line was removed (`gen_random_uuid()` is built in).
- `api/metadata.mjs` save: client records are now whitelisted, DOIs are lowercased and de-duplicated inside one batch (Postgres rejects a second touch of the same row), `review_status` is never sent so approved records are not reset, and the admin token is compared in constant time. Records without a DOI are inserted instead of colliding on NULL.
- Metadata search returns 502 only if both providers fail; otherwise partial results plus per-provider status. Added a per-IP rate limit.
- `academic.html`: each tab click registered another copy-button listener; removed. DOI links no longer percent-encode the slash; `javascript:` or other non-http(s) links are neutralised.
- The old "Word" export was HTML renamed `.doc`, and "Markdown" was plain text.

Added
- `public/scholi-export.js` (shared, no dependencies): Copy all, per-section copy, TXT, real Markdown, native `.docx`, HTML, Print/PDF, plus BibTeX, RIS and CSV for source records (CSV is protected against spreadsheet formula injection).
- Export toolbars on every Study & Research and Library Studio result; per-record Copy BibTeX.
- Librarian Skills Academy: 8-question self-check quiz with instant feedback.
- A homepage card linking to `/library-studio.html`.

Testing: 25 automated tests pass (`node --test tests/*.test.mjs`; the bare directory form `node --test tests/` fails on Node 22). The two pages were exercised in headless Chromium with mocked APIs: image generation, metadata search, .docx/BibTeX/RIS/Markdown downloads, save-to-queue, indexing, quiz and clipboard, with no console errors. NOT tested against live services: real Crossref/OpenAlex responses, OpenAI image/chat calls, and a real Supabase project.

Deploy note: copy `public/scholi-export.js` too, since both pages load it. If your live `index.html` has changed, merge only the new card.
