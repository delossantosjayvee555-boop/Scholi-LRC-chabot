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

## Schedule circulation updates on a trusted library computer

Use Node 22 or newer with this checkout. Configure Destiny or the school's reporting service to export the complete reporting period each day, one row per checkout, as UTF-8 CSV with exactly these columns (any order).

```csv
name,grade,section,title
"Example, Ana",6,A,The Secret Garden
```

Use approved display names or stable aliases. Matching names in the same grade and section are grouped together. Use distinct aliases for namesakes. Keep reports outside the repository. Write the finished file atomically. Limit each snapshot to 19,998 loans. The report sets the date range. Keep the period label in the dashboard aligned with it.

Set these variables in the restricted task account environment. Never put secrets in the repository, URLs or scheduled command.

- REPORT_URL points to the school's direct HTTPS CSV report, not the catalog homepage. REPORT_TOKEN supplies its Bearer credential.
- DESTINY_CSV is the absolute path to the scheduled fallback export. The job rejects files older than 36 hours. Use the same date range and update time as the online report. For CSV alone, omit REPORT_URL and pass the file path as the first argument.
- SCHOLI_ADMIN_PIN is the existing librarian PIN. Restrict access to the job account. The website needs persistent Upstash Redis or KV storage.

Run `node scripts/sync-circulation.mjs` to validate the HTTPS report without sending data. For CSV alone run `node scripts/sync-circulation.mjs "C:\Library\loans.csv"`. Append `--sync` to update the site. For automatic operation use Windows Task Scheduler with a daily trigger after export, program node.exe and arguments `"C:\Scholi-LRC-chabot\scripts\sync-circulation.mjs" --sync` (adjust checkout path). On Linux an equivalent crontab entry with the variables supplied securely is

```
30 18 * * * /usr/bin/node /opt/Scholi-LRC-chabot/scripts/sync-circulation.mjs --sync
```

The job uses one source per run. An unavailable or invalid HTTPS report triggers the local fallback. Failed validation of both leaves the board unchanged. Check the job exit code and last successful timestamp. Only masked top ten borrowers per grade and ten title totals are sent. Each update replaces both lists. Matching titles retain cover and catalog details. A new board starts hidden. Review display settings at /top-admin.html and save and publish. Existing published boards update automatically on the next successful sync and homepage reload. Disable the scheduled task before editing rankings by hand.
