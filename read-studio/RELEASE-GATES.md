# READ Studio release gates

Do not merge into main or expose the homepage launcher until these gates pass.

- [ ] Restore reproducible build with pinned esbuild and lockfile; generate public/scholi-read.html.
- [ ] Run node --test tests/read-publisher-validation.test.mjs and existing test suite.
- [ ] Restore and review reader API routing; disable unapproved automated sources.
- [ ] Enforce school suitability server-side; do not rely on client toggle.
- [ ] Validate Stage 2/3 SQL on isolated staging database; verify grants, RLS and two-user isolation.
- [ ] Connect authenticated personal reading API; test bookmarks, chapter completion, deletion and cross-device sync.
- [ ] Populate catalog only with documented metadata and cover permissions; verify official URLs and expiry.
- [ ] Ensure public catalog generation uses publisher validator; reject manually asserted approval flags.
- [ ] Test homepage and READ Studio on desktop/mobile, keyboard, reduced motion and offline/error states.
- [ ] Test chatbot, Top Borrowers, library tools and institutional data isolation for regressions.
- [ ] Preview deployment and load test 300 concurrent users; inspect errors and performance.
- [ ] Obtain release approval, record rollback commit and only then enable launcher and deploy.

Current state: development only. No publisher permissions, database execution, browser tests or production release verified.
