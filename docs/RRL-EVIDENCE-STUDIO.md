# RRL Evidence Studio — development foundation

**Branch:** feature/rrl-evidence-studio. This is not a production release.

## Workflow
1. Open Study & Research → RRL Assistant → RRL Evidence Studio (or Research Hub).
2. Search a topic. The existing Crossref/OpenAlex discovery engine returns DOI/author/year/title and bibliographic references. OpenAlex may return an open PDF URL and licensing metadata.
3. The browser automatically attempts up to two eligible open PDFs through a fixed public host allowlist, permissive licence metadata (CC BY/CC0/public domain), credentials omitted, no redirects, bounded 5 MB and 15-second download. CORS, access, file size or provider policy can prevent this. No server proxy, arbitrary URL fetching, access bypass or crawling.
4. Open the publication and download an authorized copy if automatic scan fails; upload it into the corresponding source card. Add manually sourced local or Filipiniana papers through the manual source form. Metadata supplied by a user is unverified.
5. PDF.js processes text locally (up to 120 pages/500,000 characters). The ranked excerpt is a contiguous, whitespace-normalized substring (max 25 words). Physical PDF page and PDF document page label are preserved. The user must verify the quotation and printed page against the paper; they are not silently equated. Scanned/complex-layout PDFs may require OCR or reading-order correction, not included.
6. Select one passage per source, add personal analysis, verify the source identity and printed page, and export notes. Optionally consent to share only the excerpts, notes, and topic with the configured AI provider; no whole PDF is uploaded. The AI returns paragraph text with evidence IDs; unknown IDs, unexpected quotations/URLs, and malformed output are rejected. Citations and references come from the selected metadata, not the model. Evidence ID validation cannot establish semantic support; user review is mandatory.

## Limitations and further work
- OpenAlex/Crossref search and browser PDF download use existing provider configuration and public metadata. This branch does not certify actual access rights, existence of all PDFs, or coverage of all repositories. No live provider calls or production browser tests ran during implementation.
- Exact quotes are whitespace-normalized extracted text, not OCR, not guaranteed to preserve layout/hyphenation. The PDF physical page is recorded independent of the publisher's pagination.
- Search ranking is lexical (query words), not semantic embedding retrieval. No claim of exhaustive literature review. The user must check relevance, source quality, retractions, methodology and actual quote context.
- Current local repository directory is retained. Automated retrieval of local sources needs authorized repository APIs/OAI-PMH, terms verification, and tested host allowlists; a link alone is not a full-text index.
- No copyrighted full-text redistribution, no paid access bypass, no storing source PDFs; narrow quotations and original links, verify license/rights. Do not assume public availability grants unrestricted reuse.
- Next improvement: DOI lookup and identity verification against PDF metadata; PDF page-range controls; verified OCR; optional locally computed embeddings; robust passage context and multi-source thematic synthesis; download Word/PDF report with italicized APA references; official repository agreements; citation/entailment evaluation with annotated benchmark; real world CORS and provider tests. Preserve student authorship and institutional AI-use rules.
- Commercial edition migration requires tenant/session/entitlement and AI credit enforcement using the commercial foundation (the pilot uses existing same-origin/admission controls). Do not deploy to public/main until review and staging tests succeed.

## Validation
Run `node --test tests/rrl-evidence.test.mjs`; full repo `npm test` and `npm run build` after merging latest base. Check PDF.js worker/assets in deployment, PDF with labels/printed page offsets, scanned PDF, malformed/oversized PDF, no provider credentials, rate limit, CORS rejection, consent, source identity and secure rendering. No 300-user guarantee is made by this feature.
