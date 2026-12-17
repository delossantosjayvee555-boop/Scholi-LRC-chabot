# SCHOLI READ — SCHOLI Nexus

A page-by-page reading studio inside Scholi Nexus: `/scholi-read.html` (built from `read-studio/`).

## What it does
- Reads public-domain / open-license books (Project Gutenberg via `/api/read/text`), an original demo webcomic, and the user's own CBZ / EPUB / PDF / TXT / image files (rights declaration required).
- Paged and vertical-strip (webtoon) modes, slide/fade/flip transitions, HD (natural-size) indicator, zoom, swipe, RTL option.
- Light / sepia / dim / night themes, brightness dimmer, warm overlay, dyslexia-friendly font option; respects `prefers-reduced-motion`.
- Auto-translate: on-device Translator (Chrome) → `/api/read/translate` (your `aiText`) → MyMemory. OCR via Tesseract.js loaded on demand for images without a text layer.
- Resume exactly where you left off (chapter, page), bookmarks, shelf, JSON backup/restore. Stored in localStorage `scholi-read:v1:*`.

## Catalogue: custom JSON + SQL schema (replaces MARC 21)
- `lib/read/schema.mjs`: work record v1, 14-slug category taxonomy, JSON/CSV/SQL exporters, call number, APA reference, ISBN check.
- `supabase/migrations/001_scholi_read.sql`, `002_reader_user_data.sql`: schema `scholi_read`, RLS, `works_school` view, per-user progress/bookmarks/shelf.
- Rule enforced in code and by SQL CHECK: `access = 'read-here'` only for rights `public-domain`, `open-license`, `user-upload`, `institutional`.
- Metadata connectors (`lib/read/sources.mjs`): MangaDex, AniList, MyAnimeList (Jikan), Open Library, Gutendex. Commercial titles are metadata + link-out only. School mode keeps `rating = general` only.

## Added sources (second pass)
- Wikimedia Commons (API): open-licence files are catalogued as link-outs with the licence recorded; files with no stated licence are dropped.
- Internet Archive comics (Comic Book Plus / Digital Comic Museum collections): link-out only, since public-domain status is per issue. The collection identifiers in the query are unconfirmed.
- Pepper&Carrot: one curated CC BY 4.0 entry linking to the site.
- Creator feed format `scholi-creator-feed/1`: rejected unless it names who authorised it, the date and the scope.
- Portals with no public API (Digital Comic Museum, Comic Book Plus, Standard Ebooks, Taddy) are search links, never scraped. Taddy needs an agreement and key.
- School mode hides unrated titles, so Commons and Internet Archive results appear only with School mode off.

## Modern titles (manhwa, manga, manhua, webtoon, webcomic, graphic novel)
- Metadata, covers and official links only. AniList `externalLinks` of type STREAMING supply the official platform (Webtoon, Tapas, Tappytoon, publisher sites).
- One click opens the official title page. Sites do not let us jump to a chapter, so SCHOLI READ keeps your chapter count: status, chapters read, progress, "Mark chapter N as read", and "Continue: chapter N+1 on <site>". Saved on the device, included in the JSON backup.
- Harvest hundreds of titles: `node scripts/harvest-read-catalog.mjs --pages 6 --candidates review.csv --sql harvest.sql`. It pulls popular titles by country (JP/KR/CN) from AniList, plus MangaDex and MyAnimeList.
- School mode shows only titles rated `general`. Sources rarely give age ratings, so the librarian approves titles: fill the `approve` column in review.csv, convert approved ids into `public/read-reviewed.json` (`{"anilist:105398":"general"}`) and rerun the harvest. A review can never lower a `mature` rating.

## Policies / what was deliberately NOT built
- No scrapers for Asura Scans, ManhuaTop, or similar aggregators, and Webtoon-Downloader is not pointed at webtoons.com: they host chapters without the rightsholders' permission. Use the official platform links the catalogue provides.
- comic-translate informed the OCR → translate → overlay design; scancore and Webtoon-Downloader were reviewed, not integrated.
- Check each API's terms (MangaDex, AniList, Jikan, Open Library) before the commercial edition.

## Setup
1. Run both SQL files in Supabase (SQL editor).
2. `npm run build:read` (esbuild is a devDependency; run from the repo root) (writes `public/scholi-read.html`; already built in this package).
3. Optional: `node scripts/harvest-read-catalog.mjs` writes `public/read-catalog.json` (+ SQL) for an offline fallback shelf.
4. Gateway: `/api/read/{translate,text,catalog}` are wired in `api/gateway.mjs` and `vercel.json`.
5. Optional launcher: `public/scholi-read-launcher.js` (already included in `public/index.html` by this patch; remove that one `<script>` line to opt out).

## Verified vs not verified
Verified: schema + SQL on real Postgres (pglite), connectors and API routes against mocked payloads, hardened ZIP/EPUB handling, headless-Chromium end-to-end (31 checks), repo suite incl. brand and embed checks.
NOT verified (sandbox has no network): live responses from any external API, Chrome on-device Translator, Tesseract OCR, PDF reading, real `aiText` keys, `harvest-read-catalog.mjs`, Gutenberg IDs in the seed list (chosen from memory; Filipiniana titles resolve by search), AniList/Jikan age ratings (heuristic).
