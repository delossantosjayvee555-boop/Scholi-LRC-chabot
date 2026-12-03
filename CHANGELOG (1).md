# Changelog

## 2.6.0
- Integrated Scholi 2.0/2.1.1 extensions: Study & Research, Library Studio, metadata, images, export toolkit, Supabase migration, tests.
- Homepage: added "Study & Research" and "Visual Learning & Library Studio" cards.
- Fix: `scholi-export.js` now attaches to `globalThis` when loaded as an ES module (repo uses `"type": "module"`); export tests load it accordingly.
- Chatbot: added copy/availability words (copy, copies, available, availability, avail, stock) to the title-term stopword set in `api/[...path].mjs` so catalog title lookups work for phrasings like "how many copies of X". The bundle is prebuilt/minified; this is a one-token-list change.
- Added `npm test`.
