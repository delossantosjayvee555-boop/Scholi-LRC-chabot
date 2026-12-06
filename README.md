# Scholi — Grade School Library Assistant (v3.6.0)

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
