# Test report

## 11 Dec 2026 (4.9.0)
`npm test`: 610/610 pass on top of `main` @ b031256 (NVIDIA provider tests included). New tests: scholi-voice (12, fake speech engine), groq-pool (17, fake Groq server), ai-fallback (6). No real device, browser or Groq call was used.

## 11 Dec 2026 (4.8.0)
Command: `npm test` = `node --test "tests/*.test.mjs"` (Node 22). Baseline (`main` @ 9a92ea9) 571/571 pass; final 568/568 pass after merging onto it (14 duplicate files removed from `public/` and `api/`, 51 new tests in 5 files: question-shape, method-library, shape-composer, open-concept, answer-shapes). All mocked/fixture-based; **no live provider or crawler call was made**. Run `npm run verify:refs` and `node scripts/check-providers.mjs` online.

## 7 Dec 2026
Command: `node --test public/*.test.mjs api/*.test.mjs tests/*.test.mjs` (Node 22).

| Run | Tests | Pass | Fail |
|---|---|---|---|
| Original zip (baseline) | 261 | 259 | 2 |
| Previous session | 275 | 273 | 2 |
| This session | 282 | 281 | 1 |

Failing in both baseline and this build, so not caused by these changes: test 51 "visual learning returns a safe SVG" and test 175 "real PDF.js extracts a real PDF text page with local assets". Their causes were not investigated.

New tests (all mocked or pure-function; **no live API calls were made**):
- `tests/research-nexus.test.mjs` (11): registry integrity and honest statuses, DOI normalisation, merge with provenance, preprint kept separate, no invented fields, SSRF guard (10 hostile URLs), similarity (exact, near, unrelated, overlap not double counted, missing corpus = unavailable, boilerplate, quote/reference exclusions, Filipino text).
- `tests/writing-integrity.test.mjs`: analysis, citation checks, highlight segments, daily-quote rotation.

Not tested: live provider requests, UI in a real browser, keyboard and screen-reader behaviour, mobile layout, load (10/50/100 users), dependency audit, secret scan, malware or upload handling. Similarity thresholds are untuned fixtures, not a calibrated benchmark.

## Update (this session)
- Fixed: "visual learning returns a safe SVG" was a stale test. `api/images.mjs` now renders model JSON in its own layout and rejects raw SVG; the test fed raw SVG. It now tests the JSON path, and a second test checks raw SVG is refused.
- Remaining failure: PDF.js test, `Cannot find package 'pdfjs-dist'`. `node_modules` is not installed in this environment (no network). `package.json` and the lockfile pin 5.4.624. Expected to pass after `npm ci`; not verified.
- New tests: `guardedFetch` (bad hosts never reach fetch, every redirect hop re-checked, redirect:error preserved), `similarityReport` (no score when unavailable), `dedupeSources`, DataCite/Zenodo/Unpaywall fixtures.
- Still not tested: live providers, browser rendering of the Writing and Research Hub pages, keyboard/screen-reader, mobile, load, `npm audit`.

## Load simulation (7 Dec 2026, one machine, AI provider mocked with about 1.8 s delay, all students on ONE IP)
Command: `node scripts/load-test.mjs --users N --seconds S --think MS [--legacy-limits]`. Measures this code only; not Vercel, an AI provider or Upstash.

| Students | Pause between questions | Limits | Requests | Success | Status codes |
|---|---|---|---|---|---|
| 20 | about 8 s (realistic) | old | 90 | 100% | 200 only |
| 20 | about 8 s (realistic) | new | 135 in 60 s | 100% | 200 only |
| 20 | about 3 s | old | 114 | 93.0% | 106 x 200, 8 x 429 |
| 20 | about 3 s | new | 114 | 100% | 200 only |
| 20 | about 1 s (stress) | old | 231 | 68.4% | 158 x 200, 73 x 429 |
| 20 | about 1 s (stress) | new | 189 | 100% | 200 only |
| 100 (5x a full lab) | about 2 s | old | 1091 | 38.5% | 420 x 200, 628 x 429, 43 x 503 |
| 100 (5x a full lab) | about 2 s | new | 883 | 79.3% | 700 x 200, 180 x 429, 3 x 503 |

Beyond capacity the app answers "SCHOLI is busy, please wait a moment" (429/503) instead of failing. Memory about 495 MB RSS at 100 students; cold import about 0.35 s, 258 MB RSS.

## Similarity libraries
- RapidFuzz parity: 136 comparisons (ratio, partial_ratio, token_sort_ratio, token_set_ratio, with and without processing) identical to RapidFuzz 3.14.7.
- Datasketch parity: LSH band/row parameters identical for 15 threshold/permutation settings.
- Worst case (60,000-character draft against 15 sources of 60,000 characters): about 1.3 s here, bounded by a pair cap and a 1.5 s budget for the sentence pass.
- Detection example: a sentence-edited copy of a source scored 27.8% total before and 55.6% with the fuzzy pass; unrelated text stayed 0% and an exact copy 100%.
