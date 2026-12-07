# API notes (routes inspected in this repo; see source for full contracts)
All routes are POST JSON via the gateway unless stated. Authentication and rate limits are as implemented in the route files; verify before exposing publicly.
- `/api/tools` `{action:'doi', doi}`: Crossref DOI lookup. Returns `{record:{title, authors[], year, journal, ...}}`; errors 4xx/5xx with `error` text.
- `/api/metadata` `{action:'search'|'harvest'|'save'|'abstract-index', query, limit}`: query-based public-API harvesting; `save` is librarian-only.
- `/api/research/writing`: literature/evidence endpoint used by the Writing tool (`lib/writing.mjs`).
Static: `/research-registry.json` (source registry, `verifiedLive:false`).
Not documented here: routes I did not inspect. No new server routes were added in this build.
