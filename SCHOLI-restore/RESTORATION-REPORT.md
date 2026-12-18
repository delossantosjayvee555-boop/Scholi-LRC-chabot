# SCHOLI Nexus restoration report (18 December 2026)

Base: `main` at `285bd26`. Local backup ref: `backup/pre-restoration-285bd26`.
**Nothing was pushed or deployed, and no database was touched.**

## How to apply
Option A (keeps history): `git am 0001-*.patch`, then push.
Option B (GitHub web upload): open the repository root, then drag the `lib`, `public` and `tests`
folders from `files/` onto it. Drag the **folders**, not the files inside them; flat uploads caused
the defects below. With option B the old `lib/account.mjs` and `lib/school-unlock.mjs` stay behind,
which is harmless.
One commit or one upload means one Vercel build.

## Defects and root causes
| # | Defect | Root cause | Fix |
|---|---|---|---|
| 1 | Live API returns 500 FUNCTION_INVOCATION_FAILED | Production runs `f7a5115`; the crash fix `285bd26` was never deployed | Fix confirmed present; needs deployment |
| 2 | Read Studio email sign-in and sync unreachable | `account.mjs` uploaded to `lib/` instead of `lib/read/`, and the newer `api.mjs` went to `lib/api.mjs` (`80f83b5`), then was overwritten (`a86dfb2`) | Modules moved; newer `api.mjs` restored from `80f83b5` |
| 3 | Librarian School-mode unlock missing, and `?schoolMode=false` alone switched the filter off | Same misplaced upload | Restored: a valid librarian token is now required |
| 4 | Opening the video panel with no library match searched YouTube automatically and showed unreviewed videos | Line added in `f7a5115` on 17 Dec | Line removed; the "Look beyond the library" button still works |

## Files changed
- `lib/account.mjs` -> `lib/read/account.mjs` (moved, unchanged)
- `lib/school-unlock.mjs` -> `lib/read/school-unlock.mjs` (moved, unchanged)
- `lib/read/api.mjs` (restored routes: school-unlock, account/start, account/verify, sync)
- `public/scholi-videos.js` (one line removed)
- `tests/api-startup.test.mjs` (new regression tests)

No HTML, CSS, `vercel.json`, dependency or data file was changed.

## Tests (Node 22)
- Before: 911 tests, 909 passed, 2 failed (the two misplaced modules).
- After: 918 tests, 918 passed.
- `npm run build` succeeds. All API entry points import; the 111 modules they reach have no missing paths.
- The older baseline's PDF extraction failure did not reproduce with dependencies installed.

## Local endpoint smoke test (no Redis, Supabase or API keys)
| Route | Result |
|---|---|
| /api/health, /api/config | 200 |
| /api/videolib/browse, recommend?q=fractions | 200, real items from the built-in list |
| /api/videos?q=fractions | 200, `configured:false` (no local key) |
| /api/top/board | 200, empty board |
| /api/catalog/search?q=dinosaur | 200, 112 results |
| /api/shelf | 503 "Counting storage is not set up" (expected without Redis) |

## Production
`/api/videolib/browse` returned 500 on 18 Dec. Other routes were not fetched.
Latest READY production deployment of `scholi-lrc-chabot`: `f7a5115`.
The domain-to-project mapping is taken from your handoff; the alias lookup was not completed.

## The "about 60 videos"
The repository holds **25** built-in videos and a 20-item starter list (8 direct links, 12 searches).
No version of the seed file I checked had more than 25. A larger collection would be in Redis under
`scholi:videos:library`. After deployment, open the video admin page and read the count **before**
saving, importing or removing anything. If it is missing, check Upstash backups.

## Feature status
- **Restored and verified by tests, not yet live:** account sync, School-mode unlock, click-only outside video search.
- **Preserved, covered by automated tests, not tested live:** chat, research and RRL tools, document study,
  Lens and visuals, teacher and librarian tools, catalog, Top board, Read Studio, reading shelf, exports.
- **Not individually verified:** the 13 games, multiplayer, certificates, PWA install, mobile layout, YouTube playback.
- **Blocked:** production acceptance testing (needs deployment).

## Remaining items (not changed)
- Account sync needs `SUPABASE_URL`, `SUPABASE_ANON_KEY`, migrations 001-003 and the `scholi_read`
  schema exposed in Supabase. School unlock needs `ADMIN_PIN`. None of this was checked in your accounts.
- `/api/library/discover` is hard-coded to return 503.
- `/api/videos` has no rate limit, so repeated clicks can use YouTube quota.
- The 17 Dec `ai-text.mjs` change lets a configured OpenCheap (paid) provider act as emergency fallback
  by default. Set `SCHOLI_PAID_EMERGENCY=off` if you do not want charges.
- Many duplicate files from flat uploads remain (top level of `lib/`, repository root). The live app does
  not import them; they were left in place.

## After deployment, check
health, config, videolib/browse, videolib/recommend?q=fractions, videos?q=fractions, shelf, top/board,
catalog/search?q=dinosaur (all under /api/). Then play one video, sign in to Read Studio once, and try
the School-mode unlock. If `shelf` fails, check the Upstash variables.
