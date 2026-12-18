# Stories shelf ("Stories to read next")

Homepage shelf of manga, manhwa, manhua and webtoon titles. Cards open the official reading site in a new tab.
Nothing in READ, Study Studio, Videos or Feature Tools was changed. If the shelf fails to load, the homepage looks exactly as before.

## Files
- `public/stories.json` the catalog (approved titles only are shown)
- `public/scholi-stories-core.mjs` validation and progress logic (tested)
- `public/scholi-stories.js` / `.css` the shelf; loaded by a 5-line addition in `public/scholi-home.js`
- `supabase/migrations/202612160001_story_catalog.sql` optional DB version of the catalog; `select scholi_stories.catalog_json();` exports `stories.json`
- `docs/stories-reader-progress.sql` per-account progress, for the separate individual-accounts project only

## Adding a title
Add an object to `public/stories.json`: `id` (lowercase-with-dashes), `title`, `author`, `formats` (manga/manhwa/manhua/webtoon), `platform`, `url` (https, official series page), `approved: true`.
Optional: `minAge`/`ageRating` (shown on the card as information only), `chapters` + `chaptersAsOf` (date), `chapterUrlTemplate` (https URL containing `{n}` so Continue opens the next chapter).
Optional `pitch` (one sentence, up to 180 characters): the "Why read it" recommendation shown beside the selected story on the shelf.

## Covers
Put your image in `public/covers/<id>.webp` (jpg, png, avif also work), then set `"cover": "/covers/<id>.webp"` and `"coverApproved": true`.
Without an approved cover, or if the image fails to load, the card shows a coloured title tile instead.

## Browse all stories
Opens a panel inside Scholinexus with search, Manga / Manhwa / Manhua / Webtoon filters, a cover on every title, and a detail view (author, status, chapters, synopsis, your reading progress).
Data and covers come live from AniList's public API (graphql.anilist.co); adult-flagged and Ecchi/Hentai titles are never listed, and titles without a cover are skipped.
"Read on ..." buttons appear only for official publisher/platform sites (VIZ, WEBTOON, MANGA Plus, Tappytoon, Tapas, Comikey, Lezhin, K Manga, Azuki, BOOK WALKER) and open in a new tab, because those sites cannot be shown inside another page.
"Copy entry for the school shelf" copies a ready stories.json entry; set `approved: true` and `coverApproved: true` to put it on the shelf.
There is no role or school mode: every reader sees the whole shelf and the panel. If the database is unreachable the panel shows a message and the curated shelf is unaffected.
The homepage has no Content-Security-Policy connect/img limits today; if you add one, allow `https://graphql.anilist.co` and `https://s4.anilist.co`.

## Reading progress
Chapters read and Saved are kept in the browser (localStorage) on that device. Scholi cannot see what is read on the publisher's site, so the reader taps + after finishing a chapter.

## Collection Hall sync
SCHOLI READ's Collection Hall loads the same AniList data (manga, manhwa, manhua, page 1, popular first) as read-only catalogue records through `lib/read/anilist-stories.mjs`. Nothing is written to `stories.json`. Records stay hidden in School mode (no checked age rating).
