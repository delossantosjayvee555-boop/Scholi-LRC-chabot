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

## Chat with your document
public/study-chat.js + lib/study-chat.mjs (POST /api/study). Ask questions, follow-ups, and "give me 20 questions". Needs chat sign-in; each request (each batch of 10 questions) counts toward the daily limit. Asks consent before sending selected passages to the AI provider. Tests: tests/study-chat.test.mjs.
public/study-engine.js reads every sentence of every page and writes question sets (up to 500) and answers without AI. AI is used only for sets of 20 or fewer, essay/situational sets (max 50), "use AI" requests, and chat answers. Device-written questions are sentence-based. PDF limit: 3,000 pages, 100 MB.
