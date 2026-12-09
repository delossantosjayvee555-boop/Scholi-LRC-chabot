# SCHOLINEXUS update v6: manifest, deployment, limits

## Files
New: public/study-studio.{html,css,js,svg}, study-worker.js, scholi-brand.{js,css}, scholi-tools.css, teacher-toolkit.html, scholi-lesson.js, curriculum-import.html, scholi-import.js, curriculum.json (empty: do not overwrite yours), librarian-catalog.html, scholi-marc.js, privacy.html, api/lookup.mjs, loadtest.mjs, tests/*, docs/*.
Changed: public/index.html (brand script, Study Studio button), scholi-nexus-home.js (daily tip), scholi-layout.css, scholi-nexus-home.css, favicon.svg, manifest.webmanifest.
Also add this line at the end of public/scholi-nexus.js: document.head.appendChild(Object.assign(document.createElement('script'),{src:'/scholi-brand.js'}));

## Deploy
1. New git branch; copy these files in; commit "Study Studio v6, toolkits, brand layer".
2. Open the Vercel preview. Test on a phone and a computer. Run the checks listed below.
3. Merge to main. No database migration. api/ now has 12 files: the Hobby plan limit.
Commit summary: add SCHOLI Study Studio (local document study, three research modes, study and research tools), teacher and librarian toolkits, ISBN lookup, privacy notice, brand and motion layer.

## Software used (all loaded from public CDNs, check each licence before selling)
pdf.js 3.11.174 (Apache-2.0), JSZip 3.10.1 (MIT or GPL-3.0, choose MIT), Tesseract.js 5.1.1 (Apache-2.0, optional), Manrope and Source Sans 3 fonts (SIL OFL). Self-host them to make the page fully private.

## Privacy design
Files are read in the tab and kept in memory only. Cleared by the Delete button, tab close, or 20 idle minutes. Optional personal workspace: AES-GCM with a PBKDF2 key from your passphrase, stored in IndexedDB. The server receives nothing from Study Studio unless a person clicks "Explain with AI" (one passage, after a prompt).

## Not built or not proven
- Admin usage statistics: needs your admin login and a server counter. Studio sends no usage data, so none exists yet.
- arXiv (no browser access), HERDIN, Philippine E-Journals and PhilJOL search (link-outs only).
- Not tested: OCR on real scans, real PDF and PPTX files, live scholarly services (ERIC, Zenodo, DataCite, Semantic Scholar, Internet Archive, OpenAlex, CORE), screen readers, low-end computers, heavy traffic.
- Keyword-based tools (summary, contradictions, theories, quality check) are rough aids and say so on screen.
- Benchmarks: none recorded. Run tests/study-studio.tools.py and loadtest.mjs on the preview and record the results.
