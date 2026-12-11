# Scholi Nexus: implementation progress ledger

Spec: SCHOLI-NEXUS-MASTER-IMPLEMENTATION.md (rev 1.0, 7 Dec 2026). Status values: **tested** (automated, mocked or pure-function), **implemented** (code present, not exercised live), **pending**, **blocked** (needs credentials, licence, permission or an architecture decision), **n/a**.
"Tested" never means live-verified: this build environment could not reach provider APIs, so no live provider test was run.

## Phase status
| Phase | Item | Status | Evidence / next action |
|---|---|---|---|
| 4.9 | Read-aloud voices (natural, neutral, child-like), Groq free-tier pool with emergency fallback, allowance admin page | tested (fakes) | `docs/VOICE-AND-GROQ-4.9.0.md`. Not verified: real devices, live Groq limits (`npm run check:groq`). |
| 4.8 | Check-up: answer shapes, curated methods + references, instrument builders, open-concept crawl, supplementary RRL, hygiene | tested (fixtures) | `docs/CHECKUP-4.8.0.md`, `docs/RRL-SUPPORT.md`. Not live-verified: crawler, curated DOIs (`npm run verify:refs`), item banks need expert validation. |
| 0 | Audit and baseline | tested | Baseline: 259 pass / 2 fail (SVG visuals test 51, PDF.js test 175), identical in the original zip. Not a git clone (no .git in the zip), so no branch was created. |
| 1 | Source registry (58 sources, machine-readable) | tested | `lib/research/registry.mjs`, `public/research-registry.json`, `RESEARCH_SOURCE_REGISTRY.md`. Legal terms NOT verified. |
| 1 | Canonical record, DOI normalisation, merge with provenance, preprint/published separation | tested | `lib/research/normalize.mjs`, tests in `tests/research-nexus.test.mjs`. Retrieval now de-duplicates through `dedupeSources` in `lib/references.mjs`: DOI/title duplicates merged, `provenance` (which providers returned it) kept, preprints kept separate, tested. **Not done:** full `canonicalRecord` shape and access badges in Discover. |
| 1 | OpenAlex, Crossref, DOAJ, ERIC, Europe PMC adapters | implemented (pre-existing) | In `lib/references.mjs` / `lib/tools.mjs`. Not re-hardened this session; no live verification. |
| 1 | DataCite, Zenodo, Unpaywall adapters | implemented (fixture-tested only) | `lib/research/adapters.mjs`. Written from public docs; response shapes unverified live. DataCite and Zenodo are opt-in with `SCHOLI_EXTRA_PROVIDERS=1`; Unpaywall needs `UNPAYWALL_EMAIL` and is not yet called from retrieval. |
| 1 | OpenAIRE adapter | pending | Response format not implemented; still `planned`. |
| 2 | ERIC, Europe PMC, OpenAIRE, Zenodo, DOAB; subject routing | pending (ERIC and Europe PMC exist) | Routing, circuit breakers, per-provider status UI not built. |
| 3 | Filipiniana hub with honest access labels | implemented | `public/research-hub.html`. 16 Philippine sources are link-only or planned. No adapter claims live coverage. |
| 3 | Approved CSV/JSON metadata import with preview | pending | Needs a librarian-only route and storage decision. |
| 4 | APA 7, RRL, gap explorer, summarize, matrix, export | pre-existing, not re-audited | Existing tests pass. The spec's APA test matrix (all resource types) was not executed. |
| 4 | Writing and integrity checker, Crossref DOI cross-check, copy buttons | tested (client logic) | Earlier sessions. |
| 5 | Native similarity engine (exact + near, exclusions, unavailable state, merged coverage) | tested | `analyzeSimilarity` in `public/scholi-integrity-core.mjs`, 7 fixtures. Now wired into the Writing page (`public/scholi-writing.mjs`): exclusion toggles, near-match toggle, exact/near/total percentages, unavailable state, downloadable report via `similarityReport`. Layout not checked in a browser. |
| 5 | Document upload parsing (PDF/DOCX), upload limits | pending | |
| 5 | Copyleaks / PlagiarismSearch / Turnitin adapters | blocked | Need tenant-authorized credentials and a privacy review. `.env.example` has placeholders only. No adapter exists, so there is no fake score. |
| 6 | Multi-tenant isolation, roles, RLS, tenant-scoped credentials | blocked | The repo uses a single ADMIN_PIN and Upstash; no tenant model or Supabase. Needs an architecture decision (auth provider, tenant store) before code. |
| 6 | Sanitized generic master (no SSAM data) | pending | SSAM catalogs, reservations and branding remain in the repo. Do not delete without the owner's approval. |
| 7 | SSRF guard | implemented + tested | `lib/security/safe-url.mjs`. Applied through `guardedFetch` (allowlist, per-hop redirect check) to every server fetch in `lib/references.mjs`, `lib/tools.mjs`, `api/metadata.mjs`, `api/academic.mjs`. No existing fetcher takes a user-supplied URL; all hosts are fixed. Not covered: provider calls in `lib/ai*.mjs`, `lib/pipeline/deep-research.mjs`, `api/images.mjs`, `api/requests.mjs`, `api/backup.mjs` (fixed vendor endpoints with secrets). DNS pinning is not possible here. |
| 7 | Secret scan | done (regex, local) | No real secrets found; only fixture strings in `metadata.test.mjs`. Not a replacement for gitleaks/trufflehog on the full git history, which this zip does not contain. |
| 7 | Accessibility | partial (static lint only) | Pages have lang, title, viewport, label targets. Several pages have buttons without `type` (harmless outside forms). No keyboard, screen-reader, contrast or mobile test. |
| 7 | Dependency audit, load tests | pending | `npm audit` needs registry access; not run. Do not claim any capacity figure. |

## Next action (resume here)
1. Run `npm ci && npm test` on a machine with network. Expect the PDF.js test to pass once `pdfjs-dist` is installed (it failed here only because `node_modules` was absent). Then `npm audit`.
2. Preview on a Vercel branch and click through `writing.html` (similarity toggles, report download), `research-hub.html`, and a question with `SCHOLI_EXTRA_PROVIDERS=1` to check DataCite/Zenodo against the live services.
3. Call `unpaywallLookup` from retrieval for DOI records without an open-access link (needs `UNPAYWALL_EMAIL`).
4. Decide tenant/auth architecture: see `docs/DECISION-TENANT-AUTH.md`. No Phase 6 code until decided.
5. Obtain institutional authorisation before any Copyleaks, PlagiarismSearch or Turnitin adapter.
6. Document upload parsing (PDF/DOCX) for the similarity tool, and the librarian-only CSV/JSON import, both need the storage and auth decisions above.


## Update (similarity libraries, capacity, browser check)
| Item | Status | Evidence / next action |
|---|---|---|
| RapidFuzz-style fuzzy matching | tested | `public/scholi-fuzzy.mjs`; 136 score comparisons identical to RapidFuzz 3.14.7 (`tests/similarity-libs.test.mjs`). JavaScript port, not the Python package. |
| Datasketch-style MinHash + LSH | tested | `public/scholi-minhash.mjs`; band/row parameters identical to Datasketch 2.0.0 for 15 settings. Signatures are not byte-identical to Datasketch's (different hash family) but estimate the same Jaccard. Used for candidate search in `public/scholi-sentences.mjs`. An institutional-repository index is possible with `MinHashLSH` but needs a storage decision. |
| Textreuse-style reuse measures | tested | `public/scholi-reuse.mjs`: Jaccard, containment, local alignment. Port of the documented method, not the R package (R cannot run on Vercel). |
| Fuzzy threshold (80) | uncalibrated | Chosen from one measurement, not a labelled data set; adjustable with `fuzzyThreshold`. Calibrate with real, librarian-approved examples. |
| DataCite / Zenodo live check | pending (needs normal internet) | `npm run check-providers`. Could not be run from the build sandbox (network restricted). |
| Writing and Research Hub pages in a browser | checked (desktop and phone width, headless Chromium, API mocked) | Both render; similarity review and writing checker run; no horizontal overflow. Known: Google Fonts stylesheet is blocked by the writing page's CSP (falls back to a serif); on phones the floating tool dock covers the edge of the hub banner text. |
| Capacity | simulated only | `npm run load-test`. Not verified on Vercel, with a real AI provider, or with Upstash. Do not quote a capacity figure until you have run it against a preview. |
