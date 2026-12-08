# Teacher's Toolkit (SSAM edition, second release)

Page: `/teacher.html`. Server routes, all served by the existing `api/gateway.mjs` (no new Vercel function):

| Route | Purpose |
|---|---|
| `POST /api/teacher/polish` | Grammar/wording help on text the teacher already wrote (unchanged). |
| `GET/POST /api/teacher/resources` | Resource finder: registry (GET) and metadata search (POST). |
| `GET/POST /api/teacher/workspace` | Cloud save (conflict-safe) and the school shared library. See `docs/WORKSPACE-SETUP.md`. |
| `GET/POST /api/teacher/microsoft` | Microsoft Teams export: status, sign-in (Entra, PKCE), teams/channels/classes, upload. See `docs/TEAMS-SETUP.md`. |

## Built and tested in this release
- **Today**: classes, tasks, week view (classes + task deadlines).
- **Budget of Work**: term / week / code / page per competency; filter by term, status, keyword; pacing check against the week the teacher enters; **curriculum packs** (import/export JSON with named source, revision, reviewer, SHA-256 fingerprint; unreviewed packs are labelled; the previous list is kept as a restorable version). Scholi still ships **no** competency text of its own.
- **ILAW plan**: unchanged (autosave, versions, AI-use declaration, wording help only after all four parts are written).
- **Resource Finder**: Crossref, OpenAlex, ERIC, Europe PMC, Internet Archive, Wikimedia Commons (images with a ready credit line), Library of Congress and DOAJ adapters (the last two off by default), a type filter (articles / books / images), Unpaywall license enrichment, and a built-in directory of open collections (DepEd LR Portal, OpenStax, OER Commons, Project Gutenberg, ERIC, DOAJ) behind a registry (endpoint, access, terms URL, limits, storage, key requirement). Bounded fan-out (max 4 sources, 8 results each, 6.5 s timeout, no redirects, fixed hosts only), DOI/title de-duplication, "found in 2+ sources" check, retraction flag, per-record license classification (public domain / attribution / ShareAlike / NoDerivatives / NonCommercial / unknown), APA 7 citation, "why this matched", teacher lists with notes and grade tags, export with references + rights/provenance manifest + ZIP.
- **Materials**: PowerPoint (.pptx) export for slides and flashcards, Markdown, HTML and text export, formatted copy.
- **Test Maker**: key-check warnings (duplicate questions/options, answer streaks, giveaway length), personal **question bank** (competency + cognitive level tags, search, add to test), **rubric editor** with weighted criteria, totals and a score adder.
- **Classroom Tools**: seating plan (tap-to-swap, projector can show seat numbers instead of names), exit tickets (printable slips + projector), teacher-controlled team quiz game from your own questions.
- **Reflect & Recover**: record observations, MPS and least-learned items (can be sent straight from Check & Analyze), choose follow-up, set a date (adds a task), export.
- **Cloud & Sharing** (new tab): sign in with the school account, save/restore a private cloud copy (learner names, seating and drafts never leave the device), share and copy plans, resource lists and question sets within the school, delete everything on request.
- **Notes**: entry kinds (reflection, LAC, training, meeting, PPST evidence), filter, export. Only the teacher's own words are stored.
- **Export bar** on every document: copy text, copy formatted, Word, PowerPoint (slides), print/PDF, Markdown, HTML, text, CSV, copy citations, ZIP package, and **Export to Teams** (channel Files folder or a draft assignment; never publishes; answer keys guarded).

## Server settings (names only)
| Variable | Needed for |
|---|---|
| `OPENALEX_API_KEY` | OpenAlex search. OpenAlex has required a (free) API key since 13 Feb 2026; without it the source is shown as "not set up". |
| `SCHOLI_CONTACT_EMAIL` | Optional. Crossref polite pool, and turns on Unpaywall license enrichment. |
| `MS_*` (6 names) | Teams export and school sign-in. See `docs/TEAMS-SETUP.md`. |
| `TEACHER_WORKSPACE_ENABLED`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TEACHER_ADMIN_UPNS` | Cloud save and shared library. See `docs/WORKSPACE-SETUP.md`. |
| `TEACHER_RESOURCE_PROVIDERS` | Optional comma list (`crossref,openalex,eric,europepmc,internetarchive,commons,loc,doaj`) to override the default sources (Library of Congress and DOAJ are off by default). |

## Not built (needs decisions or infrastructure this archive does not have)
- **Real-time co-editing and comments** on shared plans. Sharing is copy-based.
- **Built-in DepEd curriculum database.** Deliberately not shipped: it must come from verified official documents and be reviewed by the school. Use curriculum packs.
- **Provider checks.** Against current public documentation: ERIC and Europe PMC request/response shapes were confirmed, Crossref's core `select` fields were confirmed (the unverified `updated-by` field was removed from the request), OpenAlex's key requirement was confirmed, and Microsoft Graph endpoints and permissions were confirmed. Wikimedia Commons, Internet Archive, Library of Congress, DOAJ, Unpaywall and the OpenAlex field list still follow their documented shapes without a live call. No live provider call was possible while building, so **do one live search per source after deploying**, and have the librarian review each provider's terms (linked in the registry; the page says terms are not verified in this build).
- **Load.** `node tests/load/inprocess.mjs 300 20` drives the real handlers with 300 (and 600) simulated teachers against fake providers/Microsoft/Supabase with realistic delays: 6,000 requests, no errors, p95 under 1.4 s on every route, peak memory about 200 MB (mostly the fake database). It measures our code only, with admission control stubbed open. It says nothing about Vercel, real providers or Supabase. `tests/load/k6-teacher.js` is the staging scenario and has **not** been run. Soak, security and Data Privacy Act reviews have not been done. Do not claim capacity for 300 teachers until k6 passes on staging.
- **OrangeApps integration, native class records, licensed e-resource adapters (Britannica, EBSCO, etc.), queued background exports and a usage ledger.**

## Not yet proven live
- **Teams export** was built from Microsoft's published Graph documentation and tested against a simulated Microsoft. Run the 5-step acceptance test in `docs/TEAMS-SETUP.md` in your own tenant before announcing it.
- **Cloud save and sharing** were tested against a simulated Supabase API and the schema against a real PostgreSQL. Run the 5 checks in `docs/WORKSPACE-SETUP.md` against your project.

## Routing note
The gateway only sees two-part paths through the existing rewrite. The new routes are `teacher/resources`, `teacher/microsoft` and `teacher/workspace` (all two parts). If `vercel.json` lists `teacher/polish` explicitly rather than by pattern, add the new paths the same way. The sign-in redirect URI is the `teacher/microsoft` path.

## Before school-wide use
Have the principal or academic coordinator confirm the ILAW wording and AI declaration against the official DO 016, s. 2026, review provider terms, and pilot with a few teachers.

## Rollback
Revert the commit. Browser data from the first release is read unchanged; new keys are added alongside it. To remove the cloud tables, run `docs/supabase/teacher-workspace.rollback.sql` (deletes all cloud copies and shared items). Switching `TEACHER_WORKSPACE_ENABLED`, `MS_TEAMS_EXPORT_ENABLED` to anything but `true` turns each feature off immediately.

## Tests
`node --test tests/` (needs the repo's own `lib/admission.mjs` and `public/scholi-export.js`). 68 tests (resource finder, Teams export with a simulated Microsoft, cloud workspace with a simulated Supabase, curriculum, rubric, exports); the SQL schema was checked separately on a real PostgreSQL; plus browser passes and PPTX/DOCX opened in python-pptx / python-docx / LibreOffice during development.
