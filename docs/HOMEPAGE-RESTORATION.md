# Homepage compatibility audit

This additive restoration compares the early `/api/chat` workflow, the 4.x unified answer pipeline, and the current local metadata-first homepage.

| Regression | Restoration |
| --- | --- |
| Role-specific onboarding questions about reservations, reading lists, borrowing, donations and policies took the academic route | Narrow legacy-intent rules delegate to the original institution-scoped handler. |
| Advanced Boolean/fielded search and accession lookups were bypassed | Explicit syntax is routed to the original search engine. Academic Boolean explanations and scholarly searches remain in the unified pipeline. |
| Filipino/Taglish searches and reading recommendations were not routed to the catalog | Explicit reading requests use the original catalog handler. |
| No paid AI blocked deep research, research frameworks and companion links | No-AI deep research uses the existing scholarly retrieval and digest, disabling paid web adapters; frameworks use the deterministic builder. Toolkit links work independently. |
| Export controls depended on legacy post-hoc references | Existing local exporters now act on the current response's actual answer, sources and presentation data. |
| Unnecessary visual/reference requests for institutional answers | School responses do not initiate unrelated enrichment. |

The old bundled chat handler is intentionally not modified. When paid providers are configured and a user explicitly checks No paid AI, ordinary institutional queries use its existing deterministic search index rather than its model-backed natural-language route. Exact legacy search commands keep their original path. Results are labeled as institutional search, not invented answers. No access-policy or tenant settings are changed.

Regression tests cover the original handler, user-role starter queries, academic intent separation, the no-paid-AI framework and deep-research routes, and local exports. The deployment and live remote provider availability require separate verification.
