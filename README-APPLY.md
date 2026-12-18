# SCHOLI READ + homepage Stories: Collection Hall update

Updated 2026-12-19 (AniList stories sync in the Collection Hall; School mode PIN removed). Originally prepared 2026-12-18 for `delossantosjayvee555-boop/Scholi-LRC-chabot` (branch `main`).
Prepared by Claude for Mr. Jeyvs Delos Santos, LPT, SSAM GS LRC.

## What changed
- **Removed:** the homepage Reading Shelf (Recommended / Most read / Bookmarked tabs), the Featured reading panel and the Popular manga / manhwa / manhua rails in SCHOLI READ.
- **New, highlighted on the SCHOLI READ home page:** the **Collection Hall**, a 3D animated library shelf with motion graphics (light sweeps, gold dust, floor rings, kinetic title). Drag, swipe, arrow keys or buttons turn it.
- Each book has a panel with **Schema**, **JSON**, **SQL** and **English** tabs. Records in other languages are translated to English automatically.
- **SCHOLI Nexus collection:** "Add to SCHOLI Nexus collection" saves the record in place (no new tab). Export one record or all as JSON, CSV, SQL or a Nexus file; import a Nexus file elsewhere. Nexus pages read it with `ScholiNexusCollection.list()` (`public/scholi-nexus-collection.js`).

- **Homepage "Stories to read next"** (`public/scholi-stories.js` / `.css`) now has the same 3D animated shelf. All its functions are kept: category chips (For you, Manga, Manhwa, Manhua, Webtoon), Browse all stories, chapter -/+ tracking, Save, Start/Continue link to the official site, and progress stored on this device. Cover photos load from AniList (same as Browse all stories), cached 14 days, with lettered art as fallback.
  The shelf now has 10 titles (7 new, official series pages only) with a "Why read it" line each. Edit `public/stories.json` to add more; ages for the new titles are blank until the librarian sets `minAge` / `ageRating`.

- **Device fit:** tested at 14 sizes (320x568 to 2560x1440, portrait and landscape): no sideways scrolling, no clipped or overlapping controls. On screens 1180px wide or narrower the Videos and SCHOLI READ floating buttons hide while the shelf is in view and return when you scroll away.

## Two ways to apply (pick one)
**A. Copy files:** copy everything inside `files/` over the repo (same folder paths), then delete the files listed in `DELETE-THESE-FILES.txt`.
**B. Git patch:** from the repo root, `git apply --index scholi-read-collection-hall.patch` (it is a plain diff, not a `git am` mailbox).

`public/scholi-read.html` is already rebuilt. To rebuild after editing `read-studio/src/*`: `npm i` then `npm run build:read`.

## Tests
`npm test`: 940 pass, 3 fail. The same 3 fail on the untouched repo (`read-account-sync`, `read-school-unlock` import `lib/read/account.mjs` and `lib/read/school-unlock.mjs`, which are not in `lib/read/`; and `api-startup` "shared gateway answers the Read Studio account and School-mode routes", same cause). New tests: `tests/read-nexus-collection.test.mjs` (8 pass). One existing assertion in `tests/read-cover-regression.test.mjs` now checks for `createHall` instead of the removed `featuredRead`.

## Notes
- Kept on purpose: in-reader page bookmarks and "continue where you left off", My shelf, and the server route `/api/shelf` + `public/shelf-picks.json` (nothing on the site calls them now; remove later if you like).
- The Nexus collection lives in this browser (localStorage key `scholi-nexus:collection:v1`), shared by all Nexus pages on the same site address. It is not synced between computers; use the Nexus file export/import for that.
- The 3D background scenes still load three.js from cdnjs; the Collection Hall itself is plain CSS 3D and needs no library.

## 2026-12-19 additions
**1. AniList stories in the Collection Hall**
- New `lib/read/anilist-stories.mjs`: loads page 1 of popular manga, manhwa and manhua from AniList with the same request and filters as the homepage "Browse all stories" (adult and Ecchi/Hentai dropped, cover required, official publisher links only) and turns each title into a SCHOLI READ record (`anilist:<id>`).
- Hall (`read-studio/src/hall.js`): new **Stories · AniList** chip, a sync line with "Sync again", "Read on <publisher>" buttons, Schema / JSON / SQL / English tabs, Nexus save/export. Cached 6 hours; if AniList is down the cache is used.
- `read-studio/src/app.js`: AniList records may show their AniList cover (other manga/manhwa/manhua still need a recorded cover permission).
- AniList titles are `unrated`, so they are hidden while School mode is on (the hall says so) and appear when it is off. To show them in School mode too, set `rating: 'general'` in `storyToWork`.

**2. School mode PIN removed**
- The School mode button and the Settings checkbox now switch School mode on and off directly: no PIN prompt, no unlock token, and the boot-time reset to School mode is gone (`read-studio/src/app.js`).
- Not touched: the server route `/api/read/school-unlock` and `lib/school-unlock.mjs`. Live provider results (MangaDex, MAL) fetched through `/api/read/catalog` are still filtered for school by the server unless it receives a valid unlock token, so with School mode off those server results stay school-filtered. Remove that check in `lib/api.mjs` (line with `verifyUnlock`) if you want them unfiltered too.

Tests: `npm test` 946 pass, the same 3 pre-existing failures. New: `tests/read-anilist-stories.test.mjs` (6).
Apply: copy `files/` over the repo, then delete the files in `DELETE-THESE-FILES.txt`; or `git apply --index` the patch against current `main`. `public/scholi-read.html` is already rebuilt.
