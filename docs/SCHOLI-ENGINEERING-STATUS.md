# SCHOLI Nexus — Engineering Status

Branch: `dev/stabilize-build-2026-12-17` (from `main` @ 70246b5). Production branch `main` untouched.

## Verified baseline → now
- Before: `npm test` 893 tests, 883 pass, 10 fail. After: 903 tests, 903 pass, 0 fail. `npm run build` exits 0.

## Completed (this session)
1. **Read Studio source→production build restored.** Source had been flattened to `read-studio/*`, but `build.mjs` and `app.js` imports expect `read-studio/src/*`. Moved sources back to `src/`; `build.mjs` is now cwd-independent and deterministic (byte-identical across cwd); `npm run build` now runs `read-studio/build.mjs` first (`build:read` also available). `esbuild` and `@electric-sql/pglite` added as devDependencies (both were imported but undeclared).
2. Production `public/scholi-read.html` had hand-patched CSS (cover quality, featured-read) missing from source; folded into `src/app.css`.
3. SQL imports pointed at non-existent `supabase/scholi_read/`; corrected to `supabase/migrations/` (app.js, test, docs).
4. **AI provider routing** (`lib/ai-text.mjs`): restored Groq → NVIDIA → paid emergency fallback (OpenCheap; OpenAI only with `SCHOLI_AI_FALLBACK=on`), `SCHOLI_AI_ORDER`, `SCHOLI_PAID_EMERGENCY=off`, primary-first handling.
5. Broken assets: PWA/apple-touch icons referenced `/icons/*` (files live at site root) → fixed in manifest, install prompt and 19 pages; dead `<script>` tags for never-merged Reading Studio/Digital Library widgets removed from `index.html` (feature branches are superseded by Read Studio); `read-cover-admin.html` gained favicon, logo and embed helper.
6. Stale test `read-gutenberg-import` rewritten for the current `importRows/parseCSV` API (same intent; asserts dedupe, non-text skipped, unrated, official-link).

7. **School-mode enforcement (security finding fixed).** School mode was a client-only toggle behind a `confirm()`; the catalog API trusted `?schoolMode=false`, so any student could list teen/mature/unrated provider results. Now the server ignores `schoolMode=false` unless the request carries an 8-hour HMAC unlock token issued by `POST /api/read/school-unlock` after the librarian `ADMIN_PIN` (rate-limited through the shared admin gate). Unlocked responses are `private, no-store`. Read Studio asks for the PIN to turn School mode off; devices that previously had it off revert to on. Files: `lib/read/school-unlock.mjs`, `lib/read/api.mjs`, `read-studio/src/app.js`, `tests/read-school-unlock.test.mjs`.
   Residual: client-side filtering of the public static catalogue JSON is UX-level only (the JSON is public); not a server secret.

8. **Security review (item 10) completed offline:** tenant resolver (`lib/tenant/context.mjs`) is fail-closed (verified host, active membership, active subscription); admin endpoints (requests, backup, top, cover) all use the shared PIN gate; Read Studio's `innerHTML` uses are static strings only; outbound fetches use `redirect:'error'` or an allow-list. Legacy handlers remain single-institution by design (see `docs/DECISION-TENANT-AUTH.md`) — not multi-tenant.
9. **Account sync (item 8).** Email one-time-code sign-in (`/api/read/account/start|verify`) and `/api/read/sync` (GET/PUT). The server relays with the reader's own Supabase token so RLS decides access (no service-role key). New migration `003_reader_user_state.sql`. Settings → "Account sync" in Read Studio: merge cloud→device (newest progress wins, bookmarks union) then upload. Prefs incl. School mode are never synced. Verified: 3 tests (mock Supabase + real Postgres via pglite) and a headless-browser load with no JS errors.
   **Needs owner action to go live (untested against real Supabase):** set `SUPABASE_URL` + `SUPABASE_ANON_KEY` in Vercel; run migrations 001–003 on the individual-accounts project; add `scholi_read` to Supabase Settings → API → Exposed schemas; enable the Email OTP template to send a numeric code. Known limit: deletions do not propagate between devices; token lasts one tab session (~1 h).

10. **Read Studio usability + browser regression (items 9, 11).** Screenshot review at 1366px and 390px: navy/gold library design already strong; fixed the phone header (nav and tools wrapped to 4 rows, ~110 px lost) into two swipeable single rows with 44 px touch targets, shorter mobile search placeholder, global gold `:focus-visible` ring. New `scripts/browser-check/read-studio.mjs` (Playwright, run from repo root; exits 2 if Playwright is absent): 18 checks on desktop+phone, all PASS — load time (460 ms / 202 ms local), no overflow, School mode PIN prompt, settings, offline search, accessible button names, no page errors. Separately scanned every `public/*.html` at 390 px: 0 JS errors, 0 horizontal overflow. Not measured: real-network performance (sandbox blocks external hosts), 3D backdrops (three.js CDN blocked, graphic fallback tested only).

## Not yet done (no evidence yet — do not treat as complete)
Items 3–12 of the priority list: collection expansion, authorized artwork, MangaDex/Jikan connectivity (sandbox network is allow-listed; must be probed from Vercel or owner machine), volume/chapter records, account sync, UI modernisation, school-safe/security audit, browser/perf tests, release.

## Provider availability (probed 2026-12-17 from the sandbox)
MangaDex, Jikan, AniList, Wikidata: all unreachable (proxy 403 — sandbox network allows package registries only). This says nothing about the providers themselves. `scripts/probe-read-providers.mjs` now verifies payload identity (not just HTTP 200) and reports the failure cause; run it from Vercel/owner machine for real results.

## Blockers
- Sandbox has no GitHub push credentials (`gh` token rejected); push via GitHub MCP only. Vercel/Supabase/Redis access not available here; daily Vercel deploy limit status unverified.
- The "master engineering handoff" was not attached (only the instruction file).

## Next exact action
Run `node scripts/probe-read-providers.mjs` from a machine with open internet and share the output; fix per `docs/READ-PROVIDER-RECOVERY.md`. Offline next: items 3/7 data work that needs no network (curate additional modern titles from existing `public/read-modern-*.json` sources, validate volume-link records with `scripts/check-modern-publisher-links.mjs` once network is available). Needs owner: push access, provider probe output, Vercel limit status.
