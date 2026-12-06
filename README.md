# Scholi — Grade School Library Assistant (v4.3.0)

Library chatbot, catalog, research tools and article-request service for the St. Scholastica's Academy of Marikina Learning Resource Center. Deployed on Vercel.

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


## 4.3.0 — learning and research phase

- Source-based instructional notes for ten additional topics in mathematics, science, English, computer science, information literacy and Araling Panlipunan; two additional built-in diagrams.
- Practice quizzes for sixteen topics, with question feedback, scoring and retry of missed questions. Scores live only in the active page, not in school records. Not an official grade or DepEd competency mapping.
- Ask the chatbot to find research articles on a topic or to help with an RRL. It ranks and de-duplicates DOI-indexed records, supports year ranges, labels abstract/metadata evidence and limits synthesis to claims with matching abstract passages. Research discovery functions without a text model. No claim of full-text access, peer review, or comprehensiveness.
- The academic RRL workspace uses the same evidence checks. Existing library services and generated diagrams are preserved.

### Optional OpenAI alternative

This project uses server-side environment variables. Keep your existing OpenCheap values. To enable OpenAI fallback, set `OPENAI_API_KEY` to a key you own, `OPENAI_MODEL` to a Responses API model available to your key, and `SCHOLI_AI_FALLBACK=on`. Default primary is OpenCheap; optionally set `SCHOLI_AI_PRIMARY=openai` to prefer OpenAI. If OpenAI is the only configured text provider, no fallback opt-in is necessary. Requests use a bounded timeout and output token limit, and `store:false` for OpenAI responses. Provider/API billing and school privacy review are separate from ChatGPT subscriptions. Never commit credentials or share them in a chat. Text API fallback applies to the curriculum chat, research synthesis, academic assistant, references, metadata tools and structured diagrams. The legacy institutional bundle remains unchanged. Raster generation is optional; keep `SCHOLI_IMAGE_PROVIDER=diagram` for the existing structured diagram feature.

GET /api/ask reports provider-order configuration only (never credentials). Configuration is not proof that an upstream key works. Test a non-curated educational request after redeploying. The provider fallback is exercised by mocked provider tests.
