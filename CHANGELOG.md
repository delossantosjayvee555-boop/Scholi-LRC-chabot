# Changelog

## 3.4.0
- Removed book prices from `public/knowledge_base.json` (49,623 copy records) and from the data embedded in `api/[...path].mjs`. Added `tests/no-prices.test.mjs`.
- Set the Follett Destiny catalog link (`config.catalog_url`) to `http://121.58.237.99:8080/`; the "Check live status in Destiny" chip now appears on book results.
- Added `.env.example`; refreshed README; removed leftover files (`docs/docs`, `public/placeholder.txt`).

## 3.3.0
- Professional reading list page (`public/reading-list.html`, `public/reading-list.json`): 127 titles grouped by subject area, with search, sorting, download and print.
- Reading list added to the homepage and the "For teachers" menu.

## 3.2.0
- Catalog browsing by title, author and call number (`public/catalog.html`, `api/browse.mjs`), with letter and Dewey class filters.
- "Check live status in Destiny" link appears when the librarian panel has a catalog search link containing {q}.

## 3.1.0
- Fixed catalog search, book details, live chat and librarian panel addresses on Vercel (`api/gateway.mjs`, rewrite in `vercel.json`).
- Added the faculty reservation page and QR card, linked from the homepage and the "For teachers" menu.
- Removed the misplaced `api/backup.test.mjs`.

## 3.0.0
- Homepage grouped into Library catalog (search box), Library services, and Learning and research tools.
- Live Philippine time in the header.
- Librarian panel: download and restore a backup of the shared database (`api/backup.mjs`).
- Higher request limits because school devices usually share one internet address.
- Admin health now reports Upstash storage correctly.

## 2.9.0
- Follow-up conversation with suggested questions under Subject help, RRL, Indexing and Visual learning (`action: followup`), grounded in learner-safe library records (`lib/library-records.mjs`).
- Main chat: understands follow-ups, ends with a follow-up offer, and may give short answers labelled "General knowledge:" for school topics.

## 2.8.0
- Answers are shown as colour-coded sections with bullets and tables (`public/scholi-render.js`).
- RRL adds a sources-by-year chart and source table; indexing adds keyword chips and a Dewey class map.
- Prompts ask for structured, shorter answers; diagrams use an infographic layout.

## 2.7.0
- Restored `api/[...path].mjs` (main chatbot and embedded library knowledge), emptied by a rename on 2026-12-03.
- OpenCheap support (`lib/ai.mjs`) for chat, subject help, RRL, DDC tutor and indexing/abstracting.
- Visual learning draws SVG diagrams through OpenCheap when no OpenAI image key is set.
- Fixed `scholi-export.js` under ES modules.
- Tests: added tests/opencheap.test.mjs.

## 2.6.1
- APA tab: now accepts plain-text citations (one per blank-line-separated entry) as well as JSON. Detects authors ("A and B", "Smith, J., & Cruz, M."), year, title, journal, volume, issue, pages and DOI/URL, shows what it detected, and flags fields it could not find. Works without any AI key or credits.
- APA output: journal name and volume are italicised (*Journal, 15*(2)) and page ranges use an en dash, per APA 7. The reference is copied as rich text where the browser allows.
- Clear message when pasted text starts with [ or { but is not valid JSON, instead of "Unexpected token".
- Tests: added tests/citation.test.mjs (29 tests total).

## 2.6.0
- Integrated Scholi 2.0/2.1.1 extensions: Study & Research, Library Studio, metadata, images, export toolkit, Supabase migration, tests.
- Homepage: added "Study & Research" and "Visual Learning & Library Studio" cards.
- Fix: `scholi-export.js` now attaches to `globalThis` when loaded as an ES module (repo uses `"type": "module"`); export tests load it accordingly.
- Chatbot: added copy/availability words (copy, copies, available, availability, avail, stock) to the title-term stopword set in `api/[...path].mjs` so catalog title lookups work for phrasings like "how many copies of X". The bundle is prebuilt/minified; this is a one-token-list change.
- Added `npm test`.
