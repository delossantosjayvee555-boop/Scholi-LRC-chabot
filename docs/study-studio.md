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

## v6 additions (answers, tools, sources)
Answers: every question now returns four labelled parts: Short answer (up to three sentences taken from your files), Evidence in your sources (query words highlighted), How sure is this? (strong, partial or weak match, and how many files), and Go further (related-term questions, Quiz me, Copy answer). Retrieval uses stems, English and Filipino synonym groups, a phrase bonus and cues for the question type (what, why, how, when, who, compare, findings). A very short follow-up such as "What about vocabulary?" reuses the previous question.
Tools: Study guide, Question bank (six thinking levels), Readability (Flesch), Timeline (years in the text), Citation check (in-text citations against the reference list). Quiz now locks after the right answer, shows the source sentence and gives a first-try score.
External search: results are ranked (title match, DOI, authors, recency, Philippine match), merged by DOI or title, capped at 12 and labelled "DOI listed" or "no DOI, verify".
Research Hub: sections by region with a short description, access filter, sort, highlighted matches, "not verified live" label, filter state kept in the address, "/" to search.
Research Toolkit, Quick References: Likert mean meaning, Cochran sample size with finite correction, Cohen's d.
Still not built: real-PDF and real-scan tests, live checks of ERIC/Zenodo/DataCite browser access, arXiv/CORE/HERDIN search APIs, AI-written answers (answers remain extractive by design: no paid AI).
Tested: tests/study-studio.smoke.py plus a headless run on a small text file (answers, six new tools, quiz, hub filters, calculators). Not tested on real PDFs, scans, phones or live scholarly services.

## v6 chatbot answers (same layout as Study Studio)
Knowledge answers now carry a `confidence` field (strong, partial, general knowledge or limited, in English or Filipino) and show a "How sure is this?" card under the answer. Plain multi-paragraph replies are grouped into named sections (How it works, Example, Why it matters, Limits and caveats, Key details) by cue words. Only existing text is moved and labelled; no facts are added, and replies that already have headings, tables or lists are left alone. Catalog, library, practice and chat replies are untouched. Tests: tests/answer-layout.test.mjs.
