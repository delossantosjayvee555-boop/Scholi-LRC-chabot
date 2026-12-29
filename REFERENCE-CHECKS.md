# Post-answer references

Base commit a29bb689ff673e280788473ecba97278b6763bdd. The generator, prompt, model settings, streaming and conversation state are unchanged. The browser requests up to three sentence claims after an eligible online general answer. For short follow-ups the reference request includes the most recent explicit topic. Offline, private, device and scholarly modes keep their existing boundaries. The Adam Smith quick fact's preselected books and pages appear as further reading.

## Local measurements

| Measure | Base | Branch |
|---|---:|---:|
| Top result in PostgreSQL, supported cases | 25/25 | 25/25 |
| Median PostgreSQL lookup | 2.50 ms | 6.60 ms |
| Expected source displayed | 19/25 | 25/25 |
| Correct displayed citations | 19/19 | 25/25 |
| Cases without evidence that displayed no false citation | 5/5 | 5/5 |
| Median time through answer step | 1.23 ms | 1.16 ms |
| Median through reference rendering in harness | 1.55 ms | 1.57 ms |

The database and rendering experiments are separate. Neither includes live model or network latency. The small timing differences in the answer step are run-to-run noise. The browser harness uses the real answer pipeline, a stub tutor and checker, a title-based fixture index and a DOM stub. It counts one existing OpenStax classroom source in both runs. The other source URLs are synthetic. The benchmark compares hashes of the question, serialized tutor calls and answer for each case. All 30 matched. Tests do not establish real-world citation accuracy, entailment or live school access. Exact quote checks and matching numbers reduce errors but do not prove a claim.

Run node --test tests/*.test.mjs. Copy tests/reference-benchmark.mjs and tests/reference-cases.txt to a worktree of the base commit and run node tests/reference-benchmark.mjs /tmp/before.json there. Run node tests/reference-benchmark.mjs /tmp/after.json /tmp/before.json on this branch. For the independent SQL test install @electric-sql/pglite@0.6.4 and @electric-sql/pglite-pgvector@0.2.0 in a disposable checkout and run node tests/reference-postgres.mjs. It uses deterministic term vectors for both searches, includes scope, shared record and draft checks and needs no database credentials.

## Rollout

The SQL is unapplied. Test sql/reference-reader.sql on a staging copy of the existing dc_records and dc_chunks database with pgvector. Enabling RLS can block existing readers without policies. Review those policies and existing role grants before applying. Use a dedicated restricted database login with membership in scholi_reference_reader, no bypass rights, and no direct table grants. Set SCHOLI_REFERENCE_DATABASE_URL server-side for that login. Ensure vector is in the connection search path. The existing SCHOLI_KNOWLEDGE_OPENAI_KEY enables semantic retrieval. Full-text search works alone.

Populate scholi_reference.visibility with approved record IDs and server-side school slugs. Only deliberately shared records should have audience '*'. Remove mappings when retiring records. No mapping means no access. Server session scope and citation_export are required through SCHOLI_PHASE9_PLATFORM=on. When the bridge is off, the legacy account check permits only active signed-in accounts to request public post-answer evidence and skips the private database. An absent or unavailable database skips private retrieval. Reviewed institutional pages, OpenAlex and Crossref remain available. Only public provider records are cached for this mode.

Before merging, exercise signed-in accounts in two schools, verify revocation and disabled plans, inspect actual abstracts and time the answer and reference requests separately. Production migration is separate from deploying the public source checks.
