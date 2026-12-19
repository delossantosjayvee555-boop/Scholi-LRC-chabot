# Changelog



## Direct official chapters (2026-12-19)
- Every comic story (manga, manhwa, manhua, webtoon) can now open the **exact chapter** on the publisher's own site instead of the series page: homepage "Stories to read next" button, the **Browse all stories** story page (button plus "All chapters" picker), Collection Hall panel (button plus "All chapters" picker) and the SCHOLI READ reading tracker ("Read chapter N" / "Continue: chapter N").
- New route `GET /api/read/chapters` (`lib/read/official-chapters.mjs`): finds the story on MangaDex (AniList id, or exact title plus a matching author) and returns only chapters MangaDex lists with an external publisher URL, on an allow-list of publisher hosts (MANGA Plus, WEBTOON, VIZ, Comikey, Kodansha, Tappytoon, ...). Fan-uploaded chapters, unknown hosts, http links and unmatched stories are never returned. Safe and suggestive ratings only. Nothing is hosted or copied.
- Browser helper `public/scholi-chapters.mjs` caches results on the device for 12 hours; if anything fails, the old title-page link stays.
- `vercel.json` rewrite added for `/api/read/chapters`. Tests: `tests/read-official-chapters.test.mjs` (7).

## Collection Hall: AniList stories sync (2026-12-19)
- The SCHOLI READ Collection Hall now syncs "Browse all stories" from AniList: page 1 of popular manga, manhwa and manhua, through the same request, adult/Ecchi/Hentai filter, cover requirement and official-link rules as the homepage panel (`lib/read/anilist-stories.mjs`, reusing `public/scholi-stories-discover-core.mjs`).
- Each story is a SCHOLI READ record (`anilist:<id>`, access `official-link` or `metadata-only`, rights `copyrighted`, no in-app reading) with the Schema, JSON, SQL and English tabs, "Read on <publisher>" buttons, and one-tap save/export to the SCHOLI Nexus collection.
- New **Stories · AniList** chip beside the manga, manhwa and manhua chips; a sync line with "Sync again"; cached 6 hours on this device; a failed format is skipped and the cache is used if AniList is down.
- School mode: AniList titles are `unrated`, so they stay hidden while School mode is on (the hall says so). Turning School mode off shows them. The librarian PIN prompt for School mode is removed from SCHOLI READ.
- AniList covers are allowed for AniList records only (credit "Cover: AniList"); the permission-only cover rule for every other manga/manhwa/manhua record is unchanged.
- Tests: `tests/read-anilist-stories.test.mjs` (6).

## Unreleased: SCHOLI READ Collection Hall
- New: a 3D, animated Collection Hall is the first thing on the SCHOLI READ home page. A rotating ring of catalogue records (drag, swipe, arrow keys or the buttons), with light sweeps, drifting gold dust and animated floor rings. Honors Pause motion and "reduce motion".
- Each book has a side panel: Schema (field to SQL column), JSON, SQL and English. Records in other languages are translated to English automatically (on-device, then library server, then public fallback; same order as the reader).
- New: SCHOLI Nexus collection. "Add to SCHOLI Nexus collection" saves the record (with its English translation) in this browser, in place, with no new tab. Export one record or the whole collection as JSON, CSV, SQL or a Nexus file; import a Nexus file on another computer. Nexus pages read it through `public/scholi-nexus-collection.js` (`ScholiNexusCollection.list()`), plus the `scholi-nexus-collection` event.
- Removed: the homepage Reading Shelf with its Recommended, Most read and Bookmarked tabs (`public/scholi-shelf.js`, `public/scholi-shelf.css`), and the Featured reading panel and Popular manga/manhwa/manhua rails in the SCHOLI READ studio. The `/api/shelf` server route and `shelf-picks.json` are left in place but nothing on the site calls them now. In-reader page bookmarks and resume are unchanged.
- Homepage "Stories to read next" now uses the same 3D shelf (rotating covers, light sweep, gold dust, floor rings). Everything it did before still works: category chips, Browse all stories, chapter -/+, Save, Start/Continue link to the official site, and the progress kept on this device. The selected story's controls sit beside the shelf. The shelf grew from 3 to 10 titles (added Dr. STONE, My Hero Academia, Haikyu!!, Naruto, Blue Box on VIZ; Eleceed and unOrdinary on WEBTOON; all linked to their official series pages), each with a one-sentence "Why read it" recommendation (`pitch` in `public/stories.json`). Age ratings for the new titles are left blank for the librarian to set. Cover photos now show on the shelf, loaded from AniList (the same source as Browse all stories) by matching each title exactly, cached on the device for 14 days, with the lettered art as the fallback when no cover is found or AniList is unreachable. Files: `public/scholi-stories.js`, `public/scholi-stories.css`.
- Device fit: checked at 14 screen sizes (320px phones to 2560px monitors, portrait and landscape) for sideways overflow, clipped controls and overlaps. The stories shelf follows the width of its own card (stacks the story panel under the shelf when narrow), lets the centre card scroll on short or narrow laptop screens instead of squeezing, keeps the arrow buttons in their own strip, and tucks the sitewide Videos and SCHOLI READ floating buttons away while the shelf is on screen on small screens. The Collection Hall panel grows to fit its content, with the schema table scrolling inside a limit.
- Files: `read-studio/src/hall.js`, `read-studio/src/hall.css`, `lib/read/nexus-collection.mjs`, `public/scholi-nexus-collection.js`, `tests/read-nexus-collection.test.mjs`. Rebuild with `npm run build:read`.

## Unreleased: Scholi Video Library (Grades 1-6)
- New curated library on top of the existing "Videos" button. Learners see only videos a librarian approved; each card shows thumbnail, duration, grade range, subject, language, channel (verified-channel mark), description, curriculum note and an "Open on YouTube" link.
- Chat: under each answer, up to two suggested videos (stored metadata only, no YouTube request until the learner presses play). Grade comes from the question ("grade 4") or the learner's saved choice (kept on the device).
- Privacy: playback uses youtube-nocookie.com and starts only after a press; nothing is sent to YouTube when the panel opens, except thumbnails.
- Librarian page `/video-admin.html` (PIN): add by link or in bulk, edit grade/subject/language/keywords/curriculum, approve, hide, remove, refresh. Each add is checked with YouTube oEmbed (must exist and allow embedding); titles with flagged words are held for review.
- API: `GET /api/videolib/recommend`, `GET /api/videolib/channels`, `POST /api/videolib/admin`, `GET /api/videolib/cron` (weekly recheck; YouTube data older than 30 days is refreshed).
- API use: learners cause no YouTube API calls. The old unreviewed YouTube search is now behind an explicit "Look beyond the library" button.
- Files: `lib/videolib/*`, `public/video-admin.{html,js}`, `tests/videolib.test.mjs`; `public/scholi-videos.js` extended (same exports plus `words`, `STOP`, `gradeOf`).
- Faculty and role support: videos have an audience (learners, teachers, both). Faculty subjects: Lesson Planning, Differentiated Instruction, Classroom Management, Assessment, Inclusive Education, Professional Development, Teaching Strategies. Learners never receive teacher-only videos.
- Intent and classification: the question's intent (lesson planning, story, song, Dewey, Scratch, Filipino grammar...) gently boosts matching videos; new videos get suggested subject, grades, type, language and keywords that the librarian confirms. New fields: learning objectives, curriculum tags.
- Starter pack of the first 20 resources in the librarian page: 8 direct links are added for review; 12 searches are resolved to real video ids with a librarian-chosen pick (needs YOUTUBE_API_KEY; one search = 100 quota units, run by hand).
- New `GET /api/videolib/browse` and `/video-library.html` (search by topic, grade, subject, language, type, role). Playback never autoplays.
- Launch library: one video approved by the librarian before launch (Math Antics, "What Are Fractions?", Grades 3-5). It loads the first time the library is saved; after that, hiding or removing it sticks. The other 19 starter resources wait for review in the librarian page.
- Librarian shortcuts: "Add and approve" for the curated direct links (one click) and for any search result; flagged text or disabled embedding still holds a video for review.
- Not verified live: YouTube oEmbed/Data API calls and embedded playback (the build sandbox cannot reach YouTube). The library starts empty: no video is pre-approved.

## 4.9.0: read-aloud voices and the Groq free-tier pool
- New `public/scholi-voice.js`: one cross-device read-aloud engine (natural, neutral, child-like voices; speed; pause/resume; sentence-by-sentence; markdown/citation clean-up; Filipino support; privacy-first voice choice). Used by the homepage, the brand pages and Study Studio.
- New `lib/groq-pool.mjs`: Groq free-tier pool with per-key, per-model daily allowances, spreading, reserve for students, minute guards, cooldowns, circuit breakers, cache, optional Redis-shared counters. `aiText()` order: Groq, NVIDIA, OpenCheap, OpenAI (fallback rules unchanged), then local answers. No change when Groq is not configured.
- New `/ai-usage.html` + `/api/ai-usage` (PIN) for the librarian; `scripts/check-groq.mjs`; new variables in `.env.example`.
- Cleanup: dotfiles that were uploaded as `download`, `download (1)`, `env.example`; twelve duplicate files in `lib/search/`; test files in `api/` and `public/`. See `docs/VOICE-AND-GROQ-4.9.0.md` section 3.
- Not verified live: Groq limits/models, real-device voices.

## 4.8.0 — full check-up: answer shapes, open-concept crawl, research-methods library, supplementary RRL
- New `lib/pipeline/question-shape.mjs`: detects the form of a question (list, examples, comparison, pros/cons, scenario, timeline, steps, yes/no, true/false, multiple choice, quantity, summary, additional details, opinion, synthesis, instrument, WH forms; English/Filipino/Taglish) plus secondary requests (table, examples, RRL, details). `prepare()` now returns `shape`; `/api/ask` returns `shape`.
- New `lib/pipeline/shape-composer.mjs`: extractive, cited composition per shape without AI (every sentence copied from a source; no automatic yes/no verdict). `composeSynthesis` builds a literature matrix, shared concepts, qualifications and APA references from open-access abstracts.
- New `lib/pipeline/method-library.mjs`: 9 curated research-methods cards (questionnaire types, interview types, Likert, validity/reliability, questionnaire design, sampling, Slovin, qualitative vs quantitative, thematic analysis, RRL writing) with 20 published references; deterministic builders for questionnaires (English + Filipino), interview guides (research and job interviews), rubrics and checklists. References are NOT live-verified: run `npm run verify:refs`.
- New `lib/research/open-concept.mjs`: facet query expansion and a bounded, allowlisted crawler (full Wikipedia articles, one hop of related pages, Wikibooks, Wikiversity). Wired into retrieval (structured questions), the answer fallback chain and /deep-research (also in no-AI mode). `SCHOLI_OPEN_CRAWL=off` disables it. `PUBLIC_API_HOSTS` gains wikibooks.org and wikiversity.org.
- Model prompts (answer and general knowledge) now carry a shape instruction.
- Fixed: "Elaborate on X with RRL" was treated as a bare research request; instrument requests mentioning "library" were routed to library info; "Grade 6 students" forced simple depth; follow-up "tell me more" had no fresh-sentence filter.
- Hygiene: removed test files from `api/` (they would have deployed as functions) and 14 duplicates from `public/`; merged three drifting env examples into `.env.example`; removed stray `download*`, `env*.example`, applied patches, git bundle, empty files; `.vercelignore` excludes tests.
- Docs: `docs/CHECKUP-4.8.0.md`, `docs/RRL-SUPPORT.md`. New scripts: `verify:refs`, `check:questions`; `check-providers` also tests the crawler.
- Not live-verified: all provider and crawler behaviour (build sandbox had no access to them).

## Unreleased — Nexus skills inside the internal engine (branch `feature/nexus-internal-engine`)
- The Nexus search skills now live in the engine the app already uses; no new page and no new chat. Source: `lib/search/` (query understanding, hybrid ranking, federated providers, passage safety, budgets), plus one facade, `lib/search/engine.mjs`.
- Homepage chatbot, Study Studio and Deep Research (`lib/pipeline/answer.mjs`): Filipino/Taglish words, abbreviations (RRL, SHS, DepEd...) and misspellings become English index terms; instruction-like sentences in retrieved text are dropped before the model sees them and the model is told sources are untrusted; long chat history is trimmed to a token budget; `/api/ask` replies gain a `nexus` classification field.
- Library tools (`lib/tools.mjs`): the OPAC and Recommend tools widen catalog searches with translations and synonyms (a search for "guro" also reaches "teacher" titles). Exact matches still rank first.
- Research Toolkit (`lib/research/filipiniana.mjs`): a Filipino or abbreviated query is searched as English; the reply says `searchedAs` / `typedAs`.
- Opt-in `SCHOLI_NEXUS_PROVIDERS=1` adds Semantic Scholar, PubMed and CORE (key) to normal retrieval. Written from public docs, **not verified against the live services**. `GET /api/ask?nexus=1` shows engine capabilities.
- SSRF allowlist gains `api.semanticscholar.org`, `eutils.ncbi.nlm.nih.gov`, `wikidata.org`, `api.core.ac.uk`.
- Deliberately not added from the zip: `nexus-search.html` + `scholi-nsearch.*` (separate page), the SSE route `/api/search/stream`, tenant JWT code (the repo already has `lib/tenant/`), the Supabase search migration, Dockerfile and `serve.mjs`. The zip's older copies of files the repo had since changed were not applied.
- Tests: `tests/nexus-core.test.mjs` (40, ported) and `tests/nexus-integration.test.mjs` (10). Suite 486/486.

## Unreleased — Research Toolkit and Filipiniana Repository (not live-verified)
- New page `public/research-toolkit.html`: Filipiniana repository (OpenAlex, DOAJ, Wikimedia Commons, Internet Archive; PH open access only), knowledge-gap meter, per-study synthesis, chapter-by-chapter guide, outline builder, RRL basket with synthesis matrix, and quick references. Shares the RRL basket with Study & Research.
- New routes `/api/research/filipiniana|synthesis|outline` (gateway, admission control, `guardedFetch`). `PUBLIC_API_HOSTS` gains wikimedia.org and archive.org.
- AI synthesis fields are kept only when the quoted passage is found in the abstract; otherwise "Not stated in the abstract." Without AI, labelled extractive/template fallbacks are used.
- `?diagnostics=1` on the filipiniana route checks each source live. Live source behaviour was not testable in the build sandbox.
- Optional env: `ALLOW_SHARE_ALIKE`, `OPENALEX_MAILTO`, `OPENALEX_API_KEY`.
- Homepage and chatbot bundle untouched.

## Unreleased — embedding + arcade touch/motion (branch `feature/commercial-edition-demo-hardened`)
- Merged `feature/commercial-edition-demo` (tenant foundation, commercial demo site) onto the hardening work; fixed its failing test (`Institutional data flow` casing, look preserved with CSS).
- Embedding: `frame-ancestors` allowlist for Microsoft Teams / Microsoft 365 / Outlook hosts plus `scripts/set-embed-origins.mjs` for your own site; admin pages and API stay non-embeddable; `public/scholi-embed.js` + vendored TeamsJS 2.60.0 initialize Teams tabs. Replaces the blanket `X-Frame-Options`.
- Arcade: new additive `public/arcade-fx.css` / `arcade-fx.js` (no game code changed; `arcade.html` gained 3 lines in `<head>`): compositor-only motion, staggered card entrance, press ripple, answer sparks and haptics on touch devices, hold-to-repeat on the Block Stacker D-pad, ambient background paused while a canvas game runs, finger-sized targets on coarse pointers, scroll-gesture opt-out for swipe/flap games, one-row mobile nav, fix for a 10px horizontal overflow in the word-board lobby, full `prefers-reduced-motion` / data-saver support.
- Tests: `tests/embedding.test.mjs`, `tests/arcade-fx.test.mjs`. Suite 390/390.

## Unreleased — commercial security hardening, phase 1–2 (branch `feature/commercial-security-hardening`)
- Fix: `busyResponse()` no longer returns HTTP 200 for a denied admission without a status; it fails closed to 429 (fixes 2 failing baseline tests).
- Security: new `lib/security/admin-gate.mjs`. Wrong-PIN lockout for `/api/backup`, `/api/requests` and `/api/visual-admin` is now shared across serverless instances through Redis (per-client and global caps), with a local fallback that never fails open. Prefers the platform-set `x-vercel-forwarded-for` over caller-controlled `x-forwarded-for`.
- Security: `vercel.json` adds HSTS, `X-Frame-Options: SAMEORIGIN`, a restrictive `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and `Cache-Control: no-store` on `/api/*`. No global CSP yet (inline scripts must be removed first).
- Tests: `tests/admin-gate.test.mjs` (10), `tests/security-headers.test.mjs` (4). Full suite 378/378.
- Docs: `docs/REPOSITORY_SECURITY_ASSESSMENT.md`. Tenancy, patron sessions, licensing, AI credits, edition split and load testing are NOT implemented.

## Unreleased: similarity engine, capacity, test coverage
- Similarity: added RapidFuzz-style fuzzy scoring (`public/scholi-fuzzy.mjs`), Datasketch-style MinHash + LSH (`public/scholi-minhash.mjs`) and Textreuse-style Jaccard, containment and local alignment (`public/scholi-reuse.mjs`), combined in `public/scholi-sentences.mjs` and wired into `analyzeSimilarity` (lightly edited sentences are now reported as near matches; per-source Jaccard/containment and the longest aligned passage are added). Ports of the documented algorithms in JavaScript, not the Python/R packages. Parity with real RapidFuzz 3.14.7 (136 score comparisons) and Datasketch 2.0.0 (15 LSH parameter sets) is tested from fixtures in `tests/fixtures/`.
- Capacity: raised shared-IP defaults (see DEPLOYMENT.md); added `scripts/load-test.mjs`.
- `scripts/check-providers.mjs` checks DataCite, Zenodo and Unpaywall against the live services.
- `npm test` now also runs the tests in `public/` and `api/`.

# Changelog

## Unreleased — research nexus follow-up (not live-verified)
- Writing page: similarity review now uses the native exact + near-match engine with quote/reference exclusion toggles, separate exact/near/total percentages, an explicit "scan unavailable" state, and a downloadable report.
- Server fetches go through `guardedFetch` (HTTPS, host allowlist, redirect re-validation).
- Retrieval de-duplicates by normalised DOI/title, records which providers returned each source, and never merges a preprint with its published version.
- New fixture-tested adapters: DataCite, Zenodo (opt-in with `SCHOLI_EXTRA_PROVIDERS=1`), Unpaywall (`UNPAYWALL_EMAIL`). Registry flags them implemented, still not verified against live services.
- Fix: stale SVG test in `public/opencheap.test.mjs`. `.gitignore` no longer ignores `.env.example`.

## 4.7.0 — general knowledge, deep research and framework canvas
- Questions that cannot be verified against retrieved sources now get a clearly labelled **General knowledge** answer (no invented citations, links or quotes; sensitive topics excluded) instead of "insufficient evidence". Verified, source-linked answers are unchanged and still take priority.
- New `/deep-research <topic>` chat command and `POST /api/deep-research`: library retrieval plus optional Perplexity, Firecrawl and Apify sources, synthesized into a cited brief. Web items are labelled unverified.
- New `/framework <topic>` command and `public/framework.html` canvas: variable/concept map with drag, link, rename, keyboard moves, PNG/SVG/JSON export and local draft saving.
- Faster retrieval: slow providers are dropped after a soft deadline (default 5.5 s) and reported, instead of delaying the whole answer.
- Brand owl now wears glasses and holds a pointer; it greets every answer. Navy-and-brass polish (`scholi-pro.css`) across the tools pages, unified tool cards, calmer tabs and forms, reduced-motion support.
- Fix: the librarian panel's "Effective date" field reused the id `rd` (book dialog), so the date was never saved.
- New tests: `tests/general-deep.test.mjs`.

## 4.6.0 — evidence and accessibility workspace
- Private literature matrix and CSV export on discovery results, with human-entered findings only.
- Local/offline-voice reading controls, retained navy/gold response cards, source labels and institutional routing.

## 4.5.0 — document intelligence
- Same-origin pinned PDF.js text extraction, local text/Markdown inputs, bounded keyword retrieval, page/paragraph excerpts and evidence-note CSV.
- Documents and notes stay in the browser; scanned PDFs and full AI document analysis are not supported.

## 4.4.0 — adaptive learning
- Optional level and language preferences, introductory Filipino variants with bilingual terminology, curated explanations and optional challenge quizzes.
- Restored categorized learning and research responses using the established answer renderer.

## 4.3.1 — live validation refinements

- Flag likely affiliation-as-author metadata; leave DOI records visible but withhold automatically formatted citations and synthesis for these records.
- Require single-study abstract observations to avoid unsupported multi-study comparisons.

## 4.3.0 — curriculum, self-check practice and research discovery
- Add ten sourced introductory topics, original fraction and food-chain diagrams, and sixteen local three-question practice activities with explanatory feedback.
- Add DOI-indexed research discovery, date/relevance filtering, duplicate handling, and abstract-only evidence-checked RRL synthesis without fabricated findings.
- Route the editable AI tools through a bounded, opt-in OpenAI fallback while retaining OpenCheap as the default and existing visual generation.
- Preserve institutional library routes, previous diagrams and source validation.

## 4.2.1 — live generation and follow-up correction
- Use validated AI-suggested diagram data rendered by Scholi rather than arbitrary model-generated SVG markup.
- Provide genuinely shorter source-based explanations on simple-language follow-ups.

## 4.2.0 — classroom visual and citation quality
- Original labelled introductory diagrams for photosynthesis, water cycle, solar system, plant cells and Dewey; filter advanced imagery for learners.
- Source-based classroom notes and direct source links; stronger evidence relevance and claim checks, with encyclopedia/abstract evidence labels.
- AI illustration readiness checks, shared-quota enforcement, static SVG validation and bounded request time.
- Regression tests for classroom diagrams, citations and generation safeguards.

## 4.1.2 — conversation context correction
- Keep explicitly named curriculum topics independent of earlier institutional questions, including when asking for a diagram.

## 4.1.1 — live validation corrections
- Route natural-language opening and closing time questions to institutional library services.
- Prioritize the curated ten-class Dewey overview even when an AI provider is configured, with OCLC further reading.
- Stop the text model from claiming that the separate working visual pipeline cannot display pictures.

## 4.1.0 — pilot learning pipeline
- Route curriculum chat through editable answer pipeline while preserving local catalog and institution routes.
- Curated starter lessons and verified-source ID/quotation checks; no invented references.
- Apply original 4.0 visual patch, with conservative license handling, atomic shared daily generation guard and provider-aware cache.
- Consolidate new routes into existing gateway to avoid extra Vercel functions.
- New tests cover curriculum, history, license and gateway.


## 4.0.0 - Unified learning pipeline, step 1 (visual learning)
- **Intent and follow-up layer** (`lib/pipeline/intent.mjs`): question type, follow-up resolution ("explain that further", "show me a diagram" use the earlier topic), adaptive answer depth, and a visual-need planner. Library hours, catalog and citation questions never get pictures.
- **Open-access image retrieval** (`lib/images/*`, `api/visuals.mjs`): Wikimedia Commons, Openverse and NASA by default; Smithsonian and Europeana switch on when `SMITHSONIAN_API_KEY` / `EUROPEANA_API_KEY` are set. Every image must pass license verification (CC0, public domain, CC BY, CC BY-SA, NASA; NC and ND are excluded unless `IMAGE_ALLOW_NC=on`), an HTTPS host allow-list, de-duplication, a school-safety word filter and a relevance score. Attribution, creator, license and source link are always shown.
- **Original AI diagrams are labelled and optional**: when no verified image fits (or for library-science topics such as Dewey), the learner is offered "Draw a labelled diagram (AI)". The librarian can switch generation off, cap it per day, or enable automatic drawing.
- **Librarian controls** (`public/visual-admin.html`, `api/visual-admin.mjs`, PIN checked on the server): repositories on/off, limits, reported-image review (keep/remove), usage. Learners can report an image; reports hide it at the threshold.
- `api/images.mjs` now honours the librarian switch and daily limit.
- Search metadata is cached for 7 days (image files are never stored). If any provider fails, the text answer is unaffected.
- `public/scholi-visuals.js` places the figure after the answer's opening block, not at the bottom.
- The prebuilt chat bundle `api/[...path].mjs` is untouched.
- Tests: 103 -> 123 (`tests/pipeline.test.mjs`, `tests/images-pipeline.test.mjs`, `tests/visual-api.test.mjs`). Provider tests use fixtures built from each API's documented response shape, not live recordings.

## 3.9.0
- Tagline is now **Your Intelligent Library and Research Companion**; lively learning and research tool cards and animated page headers.
- New **Smart Discovery & Research** page: AI-powered OPAC, book recommendations, literature review matrix, research quality evaluator.
- New **Librarian Toolkit**: abstracting, indexing, metadata harvester, DDC classifier, Cutter numbers, MARC 21 (.mrc, MARCXML, .mrk), authority control, metadata quality checker.
- Chat replies link to the matching tool.

## 3.8.0
- Renamed to **St. Scholastica's Academy of Marikina - LEARNING RESOURCE CENTER, An Intelligent Bot-Nexus**.
- Times New Roman across the site and Word/HTML exports.
- Animated network background with a pause button (`public/scholi-theme.css`, `public/scholi-motion.js`).

## 3.7.0
- **APA 7th references on General knowledge answers.** Each answer now gets in-text citations, a reference list, supporting sentences, and copy/export buttons (Word, PDF, TXT, Markdown, HTML, RIS, BibTeX). Sources come from Wikipedia, OpenAlex and Crossref; a citation is kept only when the supporting sentence is found in the retrieved text. Only statements with a matching source show a citation.
- New: `api/references.mjs`, `lib/references.mjs`, `public/scholi-references.js`, `tests/references.test.mjs`. Changed: `public/index.html`, `public/scholi-export.js` (hanging-indent references, readable tables).

## 3.6.0
- **Article requests.** New "Request Articles" tab in `public/academic.html`: a learner sends their name, school email, grade/section, what they need and (optionally) their basket sources. `api/requests.mjs` validates it (consent box, email format, optional school-domain limit, hidden-field spam trap, 5 requests per hour per network), stores it in Upstash Redis for 90 days and can email the librarian through Resend. Nothing is sent to learners automatically; the librarian replies by hand.
- New librarian inbox `public/requests-admin.html` (PIN protected, not linked from the site): filter, notes, status, "Reply by email" with the sources prefilled, delete.
- **Source evaluation checklist** in the basket (Currency, Relevance, Authority, Accuracy, Purpose), shown as a score and included in annotated exports.
- **Reading-level buttons** under Subject Help answers (Grade 4, Junior High, College).
- Fixed the knowledge base to match 3.4.0: removed the price from all 49,623 copy records in `public/knowledge_base.json` and set the Destiny catalog link. (These were in the changelog but missing from the repository, so `tests/no-prices.test.mjs` failed.)
- Tests: added `tests/requests.test.mjs`; extended `tests/basket.test.mjs`.

## 3.5.0
- Redesigned `public/academic.html` (Study & Research): sticky header, grouped sidebar navigation (Learn / Discover / Write / My work), research-process steps, loading spinners, example-search chips, Enter-to-search, toast messages, print styles, and accessible tabs (arrow keys, `#tab` links such as `/academic.html#rrl`).
- New **Research Basket**: "Save to basket" on every search, open-access and RRL result (plus "Save all"), and on formatted APA references. In the basket: alphabetical APA bibliography, your own annotations, and export to Word (.docx), TXT, Markdown, BibTeX, RIS, CSV or print/PDF. Stored only in the visitor's browser (`public/scholi-basket.js`).
- Tests: added `tests/basket.test.mjs`.

## 3.4.0
- Removed book prices from `public/knowledge_base.json` (49,623 copy records) and from the data embedded in `api/[...path].mjs`. Added `tests/no-prices.test.mjs`.
- Set the Follett Destiny catalog link (`config.catalog_url`) to `http://121.58.237.99:8080/`; the "Check live status in Destiny" chip now appears on book results.
- Added `.env.example`; refreshed README; removed leftover files (`docs/docs`, `public/placeholder.txt`).

## 3.3.0
- Professional reading list page (`public/reading-list.html`, `public/reading-list.json`): 127 titles grouped by subject area, with search, sorting, download and print.
- Reading list added to the homepage and the "For teachers" menu.

## 3.2.0
- Catalog browsing by title, author and call number (`public/catalog.html`, `api/browse.mjs`), with letter and Dewey class filters.
- "Check live status in Destiny" link appears when the librarian panel has a catalog search link containing {q}.

## 3.1.0
- Fixed catalog search, book details, live chat and librarian panel addresses on Vercel (`api/gateway.mjs`, rewrite in `vercel.json`).
- Added the faculty reservation page and QR card, linked from the homepage and the "For teachers" menu.
- Removed the misplaced `api/backup.test.mjs`.

## 3.0.0
- Homepage grouped into Library catalog (search box), Library services, and Learning and research tools.
- Live Philippine time in the header.
- Librarian panel: download and restore a backup of the shared database (`api/backup.mjs`).
- Higher request limits because school devices usually share one internet address.
- Admin health now reports Upstash storage correctly.

## 2.9.0
- Follow-up conversation with suggested questions under Subject help, RRL, Indexing and Visual learning (`action: followup`), grounded in learner-safe library records (`lib/library-records.mjs`).
- Main chat: understands follow-ups, ends with a follow-up offer, and may give short answers labelled "General knowledge:" for school topics.

## 2.8.0
- Answers are shown as colour-coded sections with bullets and tables (`public/scholi-render.js`).
- RRL adds a sources-by-year chart and source table; indexing adds keyword chips and a Dewey class map.
- Prompts ask for structured, shorter answers; diagrams use an infographic layout.

## 2.7.0
- Restored `api/[...path].mjs` (main chatbot and embedded library knowledge), emptied by a rename on 2026-12-03.
- OpenCheap support (`lib/ai.mjs`) for chat, subject help, RRL, DDC tutor and indexing/abstracting.
- Visual learning draws SVG diagrams through OpenCheap when no OpenAI image key is set.
- Fixed `scholi-export.js` under ES modules.
- Tests: added tests/opencheap.test.mjs.

## 2.6.1
- APA tab: now accepts plain-text citations (one per blank-line-separated entry) as well as JSON. Detects authors ("A and B", "Smith, J., & Cruz, M."), year, title, journal, volume, issue, pages and DOI/URL, shows what it detected, and flags fields it could not find. Works without any AI key or credits.
- APA output: journal name and volume are italicised (*Journal, 15*(2)) and page ranges use an en dash, per APA 7. The reference is copied as rich text where the browser allows.
- Clear message when pasted text starts with [ or { but is not valid JSON, instead of "Unexpected token".
- Tests: added tests/citation.test.mjs (29 tests total).

## 2.6.0
- Integrated Scholi 2.0/2.1.1 extensions: Study & Research, Library Studio, metadata, images, export toolkit, Supabase migration, tests.
- Homepage: added "Study & Research" and "Visual Learning & Library Studio" cards.
- Fix: `scholi-export.js` now attaches to `globalThis` when loaded as an ES module (repo uses `"type": "module"`); export tests load it accordingly.
- Chatbot: added copy/availability words (copy, copies, available, availability, avail, stock) to the title-term stopword set in `api/[...path].mjs` so catalog title lookups work for phrasings like "how many copies of X". The bundle is prebuilt/minified; this is a one-token-list change.
- Added `npm test`.

## Scholi Nexus (Dec 2026)
- Added scholi-nexus.js/.css: per-page animated backgrounds, parallax, particles, glass panels, day/night, ambient sound, knowledge constellation, owl reactions.
- Added film.html: 45-second "SCHOLI NEXUS: Beyond the Pages" film.
- Existing layout, background and bot are unchanged: scholi-motion.js untouched; Nexus adds a subtle particle layer, cursor parallax and owl reactions. Scenic mode (scenes, glass, day/night) is opt-in via the dock.
- Writing & Academic Integrity: new Writing & integrity checker (citations, unquoted passages, uncited claims, readability, passive voice, repetition), highlighted similarity view with bands, downloadable/printable reports, and a layout matched to the site theme with the animated Scholi background.
- Nexus dock moved to the top-right as a vertical bar; added an explicit Original / Nexus scenic background choice (Original is the default).
- Scenic backgrounds on every learning and research tool page; a 🖼 button cycles all 10 scenes and remembers the choice per page.
- Writing & integrity checker: open-metadata cross-check (Crossref DOIs checked against your reference entries) with Copy APA / BibTeX / DOI link; typography matched to the chatbot.
- Copy buttons (DOI, DOI link, details) on metadata results in Discover, Toolkit and Study & Research (scholi-copy.js).
- Homepage "Quote of the day" with live motion, author name and a once-per-day rotation (scholi-quote.js/.css).
- Master-spec pass (Dec 2026): source registry (58 sources, honest adapter states), Research Hub page, canonical record/merge, SSRF guard, native similarity engine with exclusions and "unavailable" state, and handoff docs (IMPLEMENTATION_PROGRESS.md, TEST_REPORT.md, SECURITY_AND_PRIVACY.md, API_DOCUMENTATION.md, DEPLOYMENT.md). Items still pending or blocked are listed in IMPLEMENTATION_PROGRESS.md.
