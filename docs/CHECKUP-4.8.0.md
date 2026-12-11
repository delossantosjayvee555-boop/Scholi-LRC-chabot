# Scholi 4.8.0 — full check-up report

Date: 11 Dec 2026. Scope: foundation → retrieval → crawling → open-concept search → general knowledge → curated answers (examples, comparison, listing, additional details) → every question form used in questionnaires and interviews → synthesis and supplementary RRL.
Base: `main` at commit 9a92ea9 (PR #15, "nexus-internal-engine" + audit patches), 571 tests, 571 pass. Final: 568 tests, 568 pass (14 duplicate test files removed, 5 new test files added, see §6). My first working copy was older than `main`; the work was merged onto 9a92ea9 and re-tested, so this zip is safe to overlay on current `main`.
**Nothing in this report was verified against live services**: the build environment cannot reach Wikipedia, Crossref, OpenAlex or any provider. Everything was tested with fixtures and mocks. §7 lists the five commands you run from a normal internet connection.

## 1. What the audit found

| # | Area | Finding | Severity | Action |
|---|---|---|---|---|
| 1 | Question understanding | `intent` knew *what service* was wanted but not *what form* the answer should take. Lists, yes/no, true/false, multiple choice, pros-cons, scenarios, timelines, steps, additional details, opinion, "make a questionnaire" and "interview questions" all collapsed into "explanation/factual". "Grade 6 students" inside a questionnaire request forced `depth: simple`. | High | New `lib/pipeline/question-shape.mjs` (25 shapes, English/Filipino/Taglish, 64-case test). |
| 2 | Bug | "Elaborate on X with RRL" was parsed as a bare research request: the topic was empty and Scholi asked "What topic would you like to research?" | High | Lead-verb lists fixed in `research.mjs`, `curated-response.mjs` and the homepage client. |
| 3 | Bug | "Make a questionnaire about library services" could be routed to library-info/catalog because of the word "library". | Medium | Instrument requests are forced out of catalog/library-info before routing. |
| 4 | General knowledge without AI | Only a lead paragraph (intro) was retrieved, so lists, comparisons, timelines and "tell me more" had nothing to work with and ended in "insufficient evidence". | High | Facet expansion + full-article reading + one-hop related pages (open concept crawl) and extractive composers per shape. |
| 5 | Crawling | The only crawlers were paid, optional (Firecrawl/Apify) and used inside /deep-research only. | Medium | Free, keyless, bounded, allowlisted crawler `lib/research/open-concept.mjs`; added to retrieval (structured questions), to the answer fallback chain, and to /deep-research (also in no-AI mode). Kill switch `SCHOLI_OPEN_CRAWL=off`. |
| 6 | Research-method questions | Questionnaire types, interview types, Likert, validity/reliability, sampling, Slovin, qualitative vs quantitative, thematic analysis, RRL writing were answered only by whatever Wikipedia returned, with no references suitable for a thesis. | High | `lib/pipeline/method-library.mjs`: 9 curated cards (own wording) with 20 real references, comparison tables, examples, a "synthesis of the literature" paragraph each. |
| 7 | Instruments | No way to *build* a questionnaire, interview guide, rubric or checklist. | High | Deterministic builders (English + Filipino reading-habits questionnaire; job-interview guide for librarian/teacher/generic applicants; research interview guide). They write questions, not facts. |
| 8 | Supplementary RRL | Only available through the curated-topic path; with other topics "with RRL" gave a flat list of abstracts. | Medium | `composeSynthesis`: literature matrix (Author-year / focus / key abstract sentence), shared concepts across ≥2 studies, qualifications, possible gap, APA references. Appended to any shaped or local answer when RRL/synthesis is requested. |
| 9 | Deployment hygiene (still on `main`) | `api/backup.test.mjs` sat in `api/`, so Vercel would deploy a *test file as a serverless function*. 14 test files were duplicated in `public/` (served to the public). `public/opencheap.test.mjs` had drifted from `tests/opencheap.test.mjs`. | High | Tests moved to `tests/` (the drifted one kept as `opencheap-svg.test.mjs`), `.vercelignore` now excludes tests. |
| 10 | Repo litter | Stray `download*`, `env*.example`, applied `.patch` files, git bundle and empty files were already removed upstream in the audit merge (confirmed). Still present on `main`: `public/placeholder.txt`. | Low | Removed. `scripts/apply-cleanup-4.8.0.sh` (idempotent) does the `git rm` for everything in §1 rows 9–10 that your clone may still hold. |
| 11 | Version | 4.7.0 in three places. | Low | 4.8.0. |

Checked and found sound (no change): admission control and rate limiting, SSRF guard with per-redirect re-validation, citation verification (a quote must be found in its source), retraction handling, 2-tier public cache, price removal (`no-prices` test), and the 11 MB legacy bundle `api/[...path].mjs` (syntax-valid, untouched).

## 2. How a question now flows

1. `prepare()` → intent (service) **and** shape (form) **and** secondary requests (table, examples, RRL, details).
2. Instrument shapes (questionnaire, interview, rubric, checklist) → template builder → answer. No retrieval.
3. Research-method questions → curated card (references + synthesis) → answer.
4. Everything else → retrieval (library, catalog, Wikipedia, scholarly). Structured shapes add up to two *facet* queries ("types", "advantages", "history of"…) and read the full article, not only the lead.
5. With AI: the model gets the shape instruction ("give a numbered list", "Yes/No/It depends first", "table then 2–3 sentences"…) and the same evidence rules as before.
6. Without AI: the shape composer builds the answer from copied, cited passages. If evidence is thin, the open-concept crawl runs once, then the composers retry.
7. "with RRL / supporting studies / synthesize": a literature matrix + synthesis + APA references is appended.

## 3. Shapes and what each returns without AI

| Shape | Output | Honest limits |
|---|---|---|
| list, examples | Numbered items copied from "such as / including / types are…" passages, cited; requested count respected (and says when the sources name fewer) | If no enumerating sentence exists, falls back to older composers |
| comparison | Aspect table (definition, how it works, purpose, examples, limits) with a column per subject, plus "key difference" | Cells say "Not stated in the retrieved sources" instead of guessing; a sentence naming the other subject is not credited to this side |
| pros_cons, opinion | Advantages / disadvantages (or in favor / of concern) sorted by keyword lean, mixed findings, balanced view | Keyword rules, labelled as such; opinion gives no personal verdict |
| timeline | Date-ordered passages with years (≥3 needed) | Dates as stated by each source |
| steps | Passages with order words | Order = source order; says to confirm |
| scenario | General six-step problem-solving frame, library reminders for library situations, plus cited passages | A framework, not advice; serious cases go to policy/counselor |
| yes_no, true_false | Evidence that bears on the statement and evidence that qualifies it | **No automatic verdict without AI** (a wrong verdict is worse than none). With AI: "Yes/No/It depends" first |
| multiple_choice | Table of the passage that ties each option to the stem; "best supported" only when one option is | Not an answer key |
| quantity | Numbers as stated, cited | Check date and definition |
| summary, details | Key points; "details" removes sentences the previous answer already used | Needs ≥3 fresh sentences, otherwise crawl/fallbacks |
| synthesis | Matrix + shared concepts + qualifications + gap prompt | Abstracts only; says to read full texts |
| instrument | Questionnaire / interview guide / rubric / checklist | Templates; must be validated and pilot-tested |

## 4. Questionnaire and interview coverage

The question types that appear in questionnaires (dichotomous, multiple choice, rating/Likert, ranking, checklist, open-ended, true/false, situational) and in interviews (structured, semi-structured, unstructured, probing/"tell me more", situational/behavioral, opinion) each map to a shape. Scholi can (a) **answer** a question of that type, (b) **explain** the type (cards), and (c) **build** an instrument made of them. The questionnaire builder includes profile, Likert dimensions with items, open-ended questions, the 5-point interpretation table (equal 0.80 intervals), expert-validation, pilot-test and ethics reminders, and links to the references behind them.

## 5. Things I need you to review (not decided for you)

1. **The curated references (20) and the 6 in `docs/RRL-SUPPORT.md` were entered from knowledge, not looked up.** Run `npm run verify:refs`. Do not cite any entry that FAILs.
2. The questionnaire item banks (reading, library services, technology use, study habits, online learning, school climate) are my wording; have them validated like any instrument.
3. Job-interview bank for librarians reflects common competencies, not your school's HR criteria.
4. Open-concept crawler and facet queries were written from the MediaWiki API docs and tested against fixtures. Run `node scripts/check-providers.mjs` online.
5. Wikipedia is an encyclopedia: shown with "(abstract)" tags only for scholarly records; Wikipedia passages are cited with revision links as before.

## 6. Tests

| | Before | After |
|---|---|---|
| Files | tests/ + 14 duplicates in public/ + api/ | tests/ only |
| Tests | 571 | 568 (−54 duplicate runs, +51 new) |
| New files | | question-shape (5), method-library (11), shape-composer (15), open-concept (8), answer-shapes (12) |

Safety properties tested: every shown sentence exists in its source; retracted / non-HTTPS / non-open-access records are never used; injection-like text is never copied; crawler only reaches allowlisted HTTPS hosts and re-checks redirects; crawl respects page, hop and time caps; a failing crawl never breaks an answer; curated cards cite only their own references; Slovin and Likert arithmetic checked.

## 7. Commands to run on a computer with internet

```
npm ci && npm test              # 568 pass expected
npm run verify:refs             # checks every DOI against Crossref
node scripts/check-providers.mjs   # DataCite, Zenodo, Unpaywall and the new crawler
npm run check:questions         # offline battery; eyeball routing
```
Then review `git diff`, commit and push yourself.
