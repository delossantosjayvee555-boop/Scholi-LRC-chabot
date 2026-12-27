# SCHOLI Study Studio: what is built (v5)
Pages: public/study-studio.html, .css, .js, .svg. Homepage button now opens it. documents.html is untouched.
Built: PDF/DOCX/PPTX/TXT/MD reading in the tab (pdf.js, JSZip from cdnjs); three modes; BM25 passage retrieval with page/slide/paragraph citations; summary, key terms, mind map, flashcards, quiz, RRL matrix, comparison, audio review, notes, SM-2 review, mastery counts, APA 7 / BibTeX / RIS from verified metadata; Europe PMC, Crossref, DOAJ with DOI dedupe; keyword-only external search behind an opt-in tick; AI only through "Explain with AI" (one passage, asks first); session wipe on button, tab close, 20 idle minutes.
Not built: Web Workers, OCR, Mermaid/Cytoscape maps, personal (saved) workspace and encryption, study planner, oral exam, contradiction detector, similarity adapter, research quality evaluator, theory finder, admin statistics, OpenAlex/ERIC/arXiv/CORE/HERDIN (not validated), export to PDF/DOCX proper.
Privacy: files never leave the tab. Third-party scripts (pdf.js, JSZip on cdnjs, fonts on Google) load from the internet.
Tests: tests/study-studio.smoke.py (Playwright, mocked services). Not run on real PDFs, PPTX or scans.

## v5 additions
Opt-in OCR (Tesseract.js, pages marked OCR); outline; study plan; similarity review (3-word Jaccard); contradiction candidates; named theories; quality checklist; framework diagram (SVG); export to Word, Markdown, text, JSON; ERIC, Zenodo and DataCite sources; link-outs to HERDIN, Philippine E-Journals and PhilJOL.
Checked: OpenAlex now requires an API key, so it is excluded. ERIC, Zenodo and DataCite are keyless per their docs, but browser access (CORS) was not verified; a source that fails is skipped with a notice.
Still not built: custom Web Worker (pdf.js already parses in its own worker), interactive drag-and-drop graphs, saved personal workspace with encryption, oral exam simulator, admin statistics, arXiv/CORE/HERDIN search APIs.
Untested: OCR on real scans, PDF and PPTX reading, the three new sources against live services.

## Integrated Study Chat v2

Open Study Studio, add a source and try “Make 10 multiple choice questions from pages 2–5” or “Gumawa ng 5 tanong”. Expand the answer key, ask “Explain question 1”, copy or download the set. “Without answers” omits the key from the display and export. Questions are practice material and require review. Sets stop at 500 items and may be shorter when the source lacks usable facts. Local situational prompts use the engine's WH fallback.

The PDF reader processes up to 3,000 pages and accepts PDFs up to 100 MB. Other uploads retain the 15 MB cap. Large sets use a local worker. Device memory, extraction quality and OCR still limit practical size. Check source text before studying.

Local practice is the default. The AI answers checkbox opts in. Small sets may use AI. Larger sets use the device unless essay, situational or explicitly AI-assisted. AI generation is limited to five batches of ten through the existing authenticated /api/study gateway. Each call counts toward usage. Numbered passages omit filenames in the request. Question text and excerpts may still contain identifying details. Never use confidential sources with AI. Existing indexed chat, map, clear, encrypted workspace, OCR and external research remain available.

Run npm run build and npm test. Use Python Playwright, ReportLab and Chromium for tests/study-chat.browser.py. Browser tests intercept service calls. No live provider billing is required.
