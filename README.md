# Scholi — Vercel deployment package (v3.4.0)

This is the deployment-ready bundle, not the full editable development source. It preserves the existing Scholi website, knowledge base, catalog/retrieval features, librarian panel, and the prebuilt catch-all API.

## Repository layout

```text
api/            gateway.mjs, [...path].mjs (prebuilt main API), browse, academic, images, metadata, backup
lib/            ai.mjs, followup.mjs, library-records.mjs
public/         index.html, catalog.html, academic.html, library-studio.html, reading-list.html,
                reservation.html, reservation-card.html, knowledge_base.json, scholi-*.js, 404.html
tests/          npm test (56 offline tests)
docs/           implementation notes and gap report
vercel.json, package.json, .env.example
```

## Deploy to GitHub and Vercel

1. Upload the **contents** of this folder to the root of your GitHub repository (do not put them inside another nested folder).
2. In Vercel, import that repository. Set Root Directory to `./` and Framework Preset to `Other`.
3. Keep the output directory as `public` (already configured in `vercel.json`).
4. Add the environment variables below in Vercel Project Settings → Environment Variables.
5. Deploy, then test `https://YOUR-DOMAIN/api/health`.

## Environment variables

- Optional limits: `RATE_PER_MIN` (300), `RATE_PER_HOUR` (6000), `DAILY_LIMIT` (5000), `ACADEMIC_RATE_PER_MIN` (150), `IMAGE_RATE_PER_MIN` (12), `METADATA_RATE_PER_MIN` (100).

- `OPENCHEAP_API_KEY` — your OpenCheap key. Add it in Vercel only; never commit it.
- `OPENCHEAP_MODEL` — optional; default `opencheap/claude-sonnet-5`.
- `OPENCHEAP_BASE_URL` — optional; default `https://api.opencheap.si/v1`.

- `ADMIN_PIN` — set a strong librarian/admin PIN (required to unlock the librarian panel).
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` — configure Upstash Redis for persistence of settings, notices, suggestions, feedback, logs, and live-chat data across serverless invocations. Without Redis, in-memory data may be lost when Vercel instances restart.
- `OPENAI_API_KEY` — required to enable OpenAI-powered responses.
- `OPENAI_MODEL` — set the OpenAI model you intend to use.
- `AI_PROVIDER` — optional; use `openai`, `anthropic`, or `free`.
- `ANTHROPIC_API_KEY` — optional alternative provider key.
- `BOTPRESS_CHAT_URL` — optional Botpress bridge endpoint.
- `LIVE_CHAT` — optional; set to `on` to enable built-in live chat. Redis is strongly recommended.

Never put API keys in `public/`, frontend JavaScript, or GitHub. Add secrets only through Vercel Environment Variables.

## Important architecture notes

- The API file is deliberately named `api/[...path].mjs`; it handles the application's `/api/*` routes. Do not rename it.
- `vercel.json` deliberately has no `functions` glob. This avoids the previous Vercel `unused_function` pattern error. Vercel should detect the catch-all function from its file location.
- `public/knowledge_base.json` is required; the frontend fetches it from `/knowledge_base.json`.
- This deployment bundle does **not** connect Supabase. The existing Vercel build uses its current storage adapter and Upstash Redis configuration. Supabase Auth, database tables, and document/vector storage would require a separate integration.
- Keep your original full source ZIP as a backup. This compact bundle contains the prebuilt API, not the original backend source modules, tests, or build scripts.


## v2.6.0 additions

New pages and routes (all additive; the catch-all `api/[...path].mjs`, `index.html` and `knowledge_base.json` keep working):

- `/academic.html` + `POST /api/academic` — Study & Research: DDC help, curriculum Q&A, open-access resource search, RRL drafts, APA 7, page fetch (allow-listed domains).
- `/library-studio.html` + `POST /api/images`, `POST /api/metadata` — Visual Learning Studio, metadata harvesting (Crossref/OpenAlex), indexing/abstracting assistant, librarian skills quiz.
- `public/scholi-export.js` — shared Copy / TXT / Markdown / .docx / HTML / PDF / BibTeX / RIS / CSV exporter.
- `supabase/migrations/202612020001_library_resources.sql` — optional curated metadata repository.
- `tests/` — run `npm test` (25 offline tests).
- `docs/` — original pack README and implementation notes.

Extra environment variables (all optional): `OPENAI_IMAGE_MODEL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SCHOLI_METADATA_ADMIN_TOKEN`. Keep them server-side only.

Chatbot routing fix: availability and copy-count questions ("copies of El Filibusterismo", "is X available") now reach the catalog search instead of generic statistics cards. See `CHANGELOG.md`.

## Catalog (Follett Destiny) and prices

- The library catalog link is `config.catalog_url` (currently `http://121.58.237.99:8080/`). It is set in `public/knowledge_base.json` and in the embedded config of `api/[...path].mjs`. The librarian panel (Info tab, "Library catalog (OPAC) search link") can override it. If you use a Destiny search address, put `{q}` where the title should go and Scholi will open a search for that book.
- Destiny runs over plain `http`. Scholi only links to it (opens in a new tab), so the Vercel site can stay on `https`. The Destiny server must be reachable from wherever pupils and teachers use Scholi (a school-network-only address will not open from home).
- **Prices are not stored or returned.** Copy records hold barcode, copy, status, date added and note only. `tests/no-prices.test.mjs` fails if a price field reappears in the data file or the embedded API data. When you regenerate the knowledge base from the Accession Record, leave the price column out.
