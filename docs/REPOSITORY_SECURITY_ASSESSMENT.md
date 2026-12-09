# SCHOLI Nexus — Repository Security Assessment (Phase 1)

Branch: `feature/commercial-security-hardening` (from `main` @ `9221b3a`)
Scope of this document: **Phase 1 (baseline) and the first Phase 2 fixes only.** Phases 3–7 of the master directive (tenancy, patron sessions, licensing, credits, edition split, load testing, ASVS matrix) are **not implemented yet**. Nothing here claims compliance, certification, or penetration-test status.

How to read the evidence column: **Ran** = I executed it in this session. **Read** = I read the source but did not execute or attack it. **Not checked** = out of reach from this environment.

## 1. Baseline

| Item | Result | Evidence |
|---|---|---|
| Test suite on `main` | 362 pass / **2 fail** | Ran `npm test` (Node 22). |
| Cause of the 2 failures | `busyResponse()` returned **HTTP 200** when an admission denial carried no `status`. A denied request must never look successful. | Ran; failing tests `teacher-teams` #301, `teacher-workspace` #311. |
| Fix | `busyResponse` now fails closed to 429 (503 only when explicitly given). | `lib/admission.mjs`; suite 364/364. |
| `npm audit --omit=dev` | 0 known vulnerabilities (only dependency: `pdfjs-dist`). | Ran. Does not cover the 11.6 MB prebuilt bundle's inlined code. |
| Secret patterns in git history | No matches for OpenAI/JWT/AWS/GitHub-token patterns. | Ran a pattern scan over all branches. **Not exhaustive**: run `gitleaks`/GitHub secret scanning for a real answer. |
| `.env` handling | `.gitignore` excludes `.env*`; only `*.example` files are tracked. | Read. |

## 2. Capability classification (security-relevant subset)

| Capability | Status | Priority | Notes |
|---|---|---|---|
| Shared `ADMIN_PIN` for backup / requests / visual-admin | **Partially hardened** (this branch) | High | Was per-instance lockout only. Now Redis-shared (see §4). Still a single shared secret; replacement by institution accounts is Phase 3 and needs your decision recorded in `docs/DECISION-TENANT-AUTH.md`. |
| `api/backup.mjs` export/import | **Vulnerable surface, partly mitigated** | High | PIN-only. Import `MSET`s arbitrary `scholi:(settings\|repository\|audit\|synclogs\|logs\|suggestions\|feedback):*` keys, so a PIN compromise allows overwriting settings and **audit logs**. No same-origin check, no admission control. Not yet changed beyond the new lockout. |
| Direct `/api/*.mjs` files vs gateway | **Partially implemented** | High | `academic`, `metadata`, `references`, `tools`, `browse` have per-instance `Map` limiters or none, and do not use the shared `admit()` Redis admission. On Vercel a file in `/api` is directly addressable and the filesystem route wins over the rewrite, so the gateway's controls cannot be assumed to apply (**Read**; routing precedence **not verified** against the live deployment). |
| Rate limiting | **Partially implemented** | High | `lib/admission.mjs` is Redis-atomic with a documented local fallback (good). Other limiters are instance-local. |
| SSRF guard (`lib/security/safe-url.mjs`) | **Partially implemented** | Medium | HTTPS-only, host allowlist, manual redirect re-validation, private-range checks. **No DNS-resolution / rebinding check** (the file says so). Allowlist limits exposure; IPv6 literal coverage is a prefix heuristic. |
| Security headers | **Improved** (this branch) | Medium | Added HSTS, `X-Frame-Options`, `Permissions-Policy`, COOP, API `no-store`. **No global CSP**: `index.html` and others rely on inline script, so a strict CSP needs refactoring first. Only `/writing.html` has one. |
| `public/knowledge_base.json` (12.6 MB) | **Data exposure** | High | Publicly downloadable; per `docs/GAP-REPORT.md` it holds ~49.6k copy records incl. accession numbers and apparent prices. Blocks the commercial edition outright. |
| `api/[...path].mjs` (11.6 MB bundle) | **Maintainability blocker** | High | Prebuilt and minified, with the SSAM knowledge base embedded; source is not in the repo (`docs/GAP-REPORT.md`). Cannot be audited line-by-line, and cannot be refactored safely until source is recovered from you or an older build. |
| Browser-held admin PIN | **Vulnerable by design** | Medium | `index.html` keeps the PIN in a JS variable seeded from `scholi_pin` in browser storage and sends it as `x-admin-pin`. XSS or a shared lab computer exposes it. Replaced only by real sessions (Phase 3). |
| Multi-tenancy / institution accounts / patron codes / licensing / AI-credit ledger | **Missing** | Critical for commercial launch | No tenant column anywhere. Only migration (`202612070001_library_resources.sql`) has 1 table, RLS enabled, **0 policies**, no tenant key. The teacher workspace uses the Supabase service key from the server and scopes rows in application code (`owner_oid`), not RLS. |
| Existing feature set (chatbot, deep research, teacher toolkit, writing integrity, etc.) | **Implemented and covered by the 378 tests** | — | Tests are mostly unit/mocked; **not** a live-provider or browser verification. |
| 300-user capacity | **Unverified** | — | Prior report simulated 20 and 100 users only. Nothing here changes that claim. |
| OWASP ASVS L2 / DPA 2012 readiness | **Not assessed** | — | Matrix not started. |

## 3. Things I could not verify from here
- Live behaviour of `https://scholi-nexus.vercel.app/` (no probing of the deployment; routing precedence, headers actually served, Vercel/Supabase/Upstash plan limits).
- Whether any credential was ever committed outside the patterns scanned, or exists in Vercel env settings.
- Provider (OpenAI etc.) behaviour under load; Supabase RLS behaviour (no database available).

## 4. Changes made on this branch

| Commit scope | Change | Verification |
|---|---|---|
| `lib/admission.mjs` | Fail closed on denial without status. | Suite 364/364 (was 362/364). |
| `lib/security/admin-gate.mjs` (new) + `api/backup.mjs`, `api/requests.mjs`, `lib/pilot/visual-admin.mjs` | Wrong-PIN counters now live in Redis (per-client and global), so lockout holds across serverless instances; falls back to local counting if Redis is absent or fails (never to "allow"); platform-set `x-vercel-forwarded-for` preferred over caller-controlled `x-forwarded-for`; PIN and raw IP never sent to Redis; non-HTTPS/credentialed Redis URLs ignored. | `tests/admin-gate.test.mjs` (10 tests). **Mutation-checked**: removing the Redis lookup makes 3 of them fail. |
| `vercel.json` | HSTS, restrictive `Permissions-Policy` (kept `clipboard-write` and `fullscreen` because the app uses them), COOP, `no-store` on `/api/*`. | `tests/security-headers.test.mjs` (4 tests). Headers are **config-verified only**, not observed on a deployed response. |

Full suite after changes: **378 / 378 passing** (Node 22.23.5).

## 5. Behaviour changes you should know about
1. **Lockout can now affect a legitimate librarian** who mistypes the PIN 5 times (8 for visual-admin) from the same address; it is shared across instances for 10 minutes. A global cap (200 wrong PINs/10 min across all clients) can lock everyone out during a guessing attack. That is a deliberate availability-for-security trade-off.
2. **Framing** was first blocked with `X-Frame-Options: SAMEORIGIN`; you then asked to embed in Teams and another site, so it is now a per-route `frame-ancestors` allowlist (see `docs/EMBEDDING_TEAMS_AND_THIRD_PARTY.md`). Admin pages and the API remain non-embeddable.
3. **HSTS** is set without `preload`. Browsers will insist on HTTPS for `scholi-nexus.vercel.app` for a year once seen.

## 6. Recommended immediate owner actions (not code)
- Set `ADMIN_PIN` to a long passphrase (12+ characters). The code does not enforce length because that could lock you out of your current deployment.
- Confirm `UPSTASH_REDIS_REST_URL` / `_TOKEN` are set in the production environment; without them the lockout is per-instance only.
- Decide whether `public/knowledge_base.json` should stay public for SSAM.
- Provide the source for `api/[...path].mjs` (or the build script/commit that generated it).
- Enable GitHub secret scanning, Dependabot, and branch protection on `main`.

## 7. Not started (honest status of the master directive)
Phases 3–7: tenant schema + RLS and cross-tenant tests, institution admin accounts + MFA, patron access codes and sessions, subscription/entitlement enforcement, AI-credit ledger, SSAM/commercial edition split, isolated demo, load tests at 10–500 users, 13 further documents, ASVS matrix, CI security gates. These need decisions listed in the hand-off message and, for several, access I do not have (Supabase project, Vercel, a staging environment with cost limits).
