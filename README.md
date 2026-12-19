# Scholi — a school academic intelligence and digital learning ecosystem. (v4.6.0)

An integrated digital learning, research, and library ecosystem designed to make knowledge more accessible, interactive, discoverable, and useful across different levels of education.. Deployed on Vercel.

## Repository layout

```
api/
  [...path].mjs     main chatbot, catalog search, librarian panel (prebuilt bundle; do not rename)
  gateway.mjs       restores two-part /api addresses (see vercel.json)
  academic.mjs      Study & Research API (DDC, subject help, search, RRL, APA, follow-up)
  tools.mjs         discovery, research and cataloging tools (discover.html, toolkit.html)
  references.mjs    APA 7 references for General knowledge answers
  requests.mjs      article requests (learner submit; librarian list/update/delete)
  metadata.mjs, images.mjs, browse.mjs, backup.mjs
lib/                AI provider, follow-up and library-record helpers
public/
  index.html        homepage and chatbot
  academic.html     Study & Research workspace (research basket, request form)
  scholi-basket.js  research basket logic
  requests-admin.html   librarian request inbox (PIN protected, not linked)
  library-studio.html, catalog.html, reading-list.html, reservation*.html
  arcade.html       Information Literacy Arcade games (leaderboards and live rooms use Firebase; test at /arcade.html#fbtest)
  scholi-layout.css  one-screen homepage layout (single ask/catalog bar, tabbed features)
  knowledge_base.json   catalog and library information (no prices)
tests/              run with `npm test`
```

## Deploy

1. Upload the contents of this folder to the root of the GitHub repository.
2. In Vercel, import the repository (Root Directory `./`, Framework Preset `Other`, output directory `public`).
3. Add the environment variables from `.env.example` in Vercel → Project Settings → Environment Variables.
4. Deploy, then test `https://YOUR-DOMAIN/api/health`.

## Environment variables

See `.env.example`. Never put keys in `public/`, frontend code or GitHub.

| Variable | Purpose |
|---|---|
| `ADMIN_PIN` | Librarian panel, backups and the request inbox |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared storage (settings, logs, article requests) |
| `OPENCHEAP_API_KEY`, `OPENCHEAP_MODEL` or `OPENAI_API_KEY`, `OPENAI_MODEL` | AI answers |
| `OPENALEX_API_KEY` | Optional: free OpenAlex key for a larger daily search allowance |
| `RESEND_API_KEY`, `LIBRARIAN_EMAIL` | Optional email alert for new article requests |
| `REQUEST_EMAIL_DOMAINS` | Optional: only accept these learner email domains |

## Article requests

Learners use **Study & Research → Request Articles**. Requests are kept for 90 days. The librarian opens `/requests-admin.html`, enters the PIN, and uses **Reply by email**. Share open-access links or items your licences allow; do not forward paywalled full text unless your subscription terms permit it.

## Notes

- `api/[...path].mjs` is a prebuilt bundle. Keep the original source safe; it is not in this repository.
- This bundle does not connect Supabase.


## 4.3.1 — learning and research phase

- Source-based instructional notes for ten additional topics in mathematics, science, English, computer science, information literacy and Araling Panlipunan; two additional built-in diagrams.
- Practice quizzes for sixteen topics, with question feedback, scoring and retry of missed questions. Scores live only in the active page, not in school records. Not an official grade or DepEd competency mapping.
- Ask the chatbot to find research articles on a topic or to help with an RRL. It ranks and de-duplicates DOI-indexed records, supports year ranges, labels abstract/metadata evidence and limits synthesis to claims with matching abstract passages. Research discovery functions without a text model. No claim of full-text access, peer review, or comprehensiveness.
- The academic RRL workspace uses the same evidence checks. Existing library services and generated diagrams are preserved.

### Optional OpenAI alternative

This project uses server-side environment variables. Keep your existing OpenCheap values. To enable OpenAI fallback, set `OPENAI_API_KEY` to a key you own, `OPENAI_MODEL` to a Responses API model available to your key, and `SCHOLI_AI_FALLBACK=on`. Default primary is OpenCheap; optionally set `SCHOLI_AI_PRIMARY=openai` to prefer OpenAI. If OpenAI is the only configured text provider, no fallback opt-in is necessary. Requests use a bounded timeout and output token limit, and `store:false` for OpenAI responses. Provider/API billing and school privacy review are separate from ChatGPT subscriptions. Never commit credentials or share them in a chat. Text API fallback applies to the curriculum chat, research synthesis, academic assistant, references, metadata tools and structured diagrams. The legacy institutional bundle remains unchanged. Raster generation is optional; keep `SCHOLI_IMAGE_PROVIDER=diagram` for the existing structured diagram feature.

GET /api/ask reports provider-order configuration only (never credentials). Configuration is not proof that an upstream key works. Test a non-curated educational request after redeploying. The provider fallback is exercised by mocked provider tests.


## 4.4–4.6 — adaptive tutoring, private documents, and evidence workspace
- Lesson level controls use standard, primary (Grades 1–3), intermediate (Grades 4–6), and challenge presentation. They are not assessed grade records or formal DepEd alignment.
- Filipino/Taglish introductory lesson variants for 16 familiar topics; other AI answers use the selected preference with existing citation checks. Practice question text remains English. Some bilingual terminology is intentionally retained.
- Original categories, visuals, reference links, library services, and practice retries remain. Eight topics offer an optional two-question challenge.
- Private document study runs locally at /documents.html. PDF, DOCX body text, TXT, Markdown and pasted text are supported. Each file is limited to 20 MiB, 300 PDF pages and 1,000,000 extracted characters. English OCR is optional for pages with little selectable text. Check OCR against the original. Office parsing reads paragraph text without executing links or macros and limits expanded XML to 24 MiB.
- Study Studio at /study-studio.html accepts up to eight files and also reads PPTX slide text. Ranked retrieval uses BM25, phrase boosts and a small synonym vocabulary. Notes, comparisons, relationship labels, quizzes and adaptive practice are extractive. They can miss context or conflicting evidence.
- Private mode searches local files. External mode uses only user-entered keywords with permission. Combined mode labels both sets separately. AI explanations in combined mode require confirmation of the displayed passage. Changing modes clears pending questions and results. Removing a file clears practice results but retains saved notes. Deleting the session, leaving or 20 idle minutes clears temporary data. Optional encrypted storage is shared by this browser profile. Saved notes may contain excerpts. Document text and review cards require an additional opt-in. Erase saved work separately on shared devices.

- Research candidate cards include an editable literature matrix with formula-safe CSV export; the reader supplies findings, methods and limitations. Local text-to-speech requires a matching installed offline voice.
- Run `npm ci && npm run build && npm test`. Vercel runs the explicit build command and packages the PDF.js license and assets. No database migrations.
- Set a fresh OpenAI key in Vercel's Production environment only; never paste it in chat. Configure `OPENAI_MODEL` with an accessible model and `SCHOLI_AI_FALLBACK=on`. Default OpenCheap is preserved. Verify credentials separately; the status route reports configuration, not a live authentication check.

## Deep research and framework canvas (v4.7.0)

- In the chat, type `/deep-research <topic>` for a multi-source brief or `/framework <topic>` for a research framework, or use the two new cards under "Learning and research tools".
- `POST /api/deep-research` is routed through `api/gateway.mjs` (no extra Vercel function). `GET` reports which optional providers are configured, never the keys.
- Optional providers: `PERPLEXITY_API_KEY`, `FIRECRAWL_API_KEY`, `APIFY_TOKEN` (Vercel Environment Variables only). Without them the library sources are still used.
- The framework canvas is `public/framework.html`.

## 4.8.0 — answer shapes, open-concept crawl, research-methods library
Scholi now detects the *form* of a question (list, comparison, pros/cons, yes/no, scenario, timeline, steps, additional details, questionnaire/interview requests...) and answers in that form, with or without AI. Research-method questions use a curated library with published references; questionnaires, interview guides, rubrics and checklists can be drafted on request. Broad questions are widened with facet queries and a bounded open-reference crawl (`SCHOLI_OPEN_CRAWL=off` to disable). Read `docs/CHECKUP-4.8.0.md` first, and `docs/RRL-SUPPORT.md` for the literature behind the design. Run `npm run verify:refs` before citing any curated reference.

## 4.9.0: read aloud and Groq
Read-aloud now offers natural, neutral and child-like voices on phones, tablets and desktops. Add `GROQ_API_KEYS` in Vercel to use the Groq free tier as the first AI layer, with separate allowances per key and model, reserve, cooldowns and emergency fallback; watch it at `/ai-usage.html`. Read `docs/VOICE-AND-GROQ-4.9.0.md`.
