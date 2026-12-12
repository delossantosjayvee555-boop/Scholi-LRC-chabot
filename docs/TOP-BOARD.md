# Top borrowers and Top 10 books

Replaces the homepage "Institutional Announcement" and "Research Tip" cards. The gold announcement banner is unchanged.

## What readers see
- **Top borrowers**: tabs per grade level, names with section, ranked (ties share a rank). Names are masked on the server ("Maria Dela C."); the librarian can choose initial, first name only, or full name.
- **Top 10 books**: a 3D featured book plus a rail. Each book opens its own landing post (`#top-book=<id>`, shareable) with animated backdrop, drag-to-rotate 3D book, count-up, prev/next, "Find it in the catalog", "Copy link".
- No external API: the 3D is CSS transforms, the effects are CSS and a small canvas. Only transform/opacity are animated, animation pauses off-screen, and `prefers-reduced-motion` is honoured.

## Librarian page: `/top-admin.html`
PIN-protected (`ADMIN_PIN`, same as the other admin pages). Paste or upload CSV / Excel-copied rows (name, grade, section, books, optional title), edit the table, and fill up to 10 book slots. Drop a cover photo: it is resized in the browser, the title is read on the device with the bundled OCR (tesseract.js, no API), and matched against the catalog. Always check the title before saving; unclear covers show "Did you mean" choices or can be searched or typed.

## Storage
Upstash Redis via the existing `UPSTASH_REDIS_REST_URL/TOKEN` (or `KV_REST_API_*`). Without Redis the data lives in server memory and disappears on a cold start; the admin page warns about this. A failed Redis write is reported, never silently kept in memory.

## Files
`public/top-core.mjs`, `public/top-title.mjs`, `public/scholi-top.{css,js}`, `public/top-admin.{html,js}`, `public/vendor/tesseract/*`, `lib/top/{store,handler}.mjs`, `tests/top-board.test.mjs`.
Edits to existing files: `public/index.html`, `api/gateway.mjs`, `vercel.json` (see `top-board.patch`).
