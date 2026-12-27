# School research access

Use Vercel server variables on the chatbot project only. Configure Preview separately from Production. Never put keys in public assets, client settings, screenshots or diagnostic URLs.

| Variable | Behavior |
| --- | --- |
| OPENALEX_API_KEY | Authenticated OpenAlex searches when provided. Anonymous availability varies. |
| CORE_API_KEY | Enables CORE in extended discovery. |
| SEMANTIC_SCHOLAR_API_KEY | Authenticates Semantic Scholar. Anonymous access may be throttled. |
| NCBI_API_KEY | Applies to both PubMed search and summary. Biomedical queries use this source. |
| GOOGLE_BOOKS_API_KEY | Adds Google Books to book discovery alongside Open Library and Internet Archive. |
| UNPAYWALL_EMAIL | Enables open-copy checks for up to two distinct unresolved DOIs in shared discovery. Teacher Toolkit also accepts its previous SCHOLI_CONTACT_EMAIL setting. |

Check provider terms, quotas and institutional permissions before enabling credentials. Free access alone does not grant redistribution rights. Confirm a license independently before reusing text or images.

## Workflow

1. Keep private work in local document search. Studio external search requires opt-in and sends up to six alphabetic question keywords plus an optional Philippines qualifier. Keywords can contain names. Avoid personal information.
2. Use school catalog search for holdings. Research discovery keeps curated sources available to its existing authorized callers. Studio external search only retrieves public metadata. Book and archive results do not indicate local holdings.
3. Research mode adds subject-specific sources. Set SCHOLI_NEXUS_PROVIDERS to 0 to disable extended federated discovery or 1 to also enable it in routine scholarly answer retrieval. SCHOLI_EXTRA_PROVIDERS enables Zenodo and DataCite with 1 outside Studio and disables them with 0 inside Studio.
4. Confirm titles, author spelling, dates and DOI resolution against the publisher before submission. Studio normalizes DOIs, checks withdrawal flags and ranks citation candidates. Citation formatting does not verify the underlying claims.
5. Follow open-copy links to check actual access. HERDIN, Philippine E-Journals and arXiv are directory links. Review preprints separately from peer-reviewed evidence. AI is unnecessary for citation lookup.

## Verification

Run npm test and npm run build. Run tests/study-studio.smoke.py with Playwright and CHROMIUM_PATH configured. In a signed-in preview check external opt-in, book search, citation export, partial outages and privacy with synthetic topics. Check each authenticated provider independently after provisioning. Roll back by restoring the prior deployment and previous environment settings.
