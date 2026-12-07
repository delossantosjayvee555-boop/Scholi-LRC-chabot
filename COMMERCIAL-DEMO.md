# Commercial edition and isolated demo

A public, sample-only commercial preview is available at:

- `/commercial-demo.html`

The demo is intentionally independent of SSAM and uses fictional text in the browser. It does not connect to the institutional database, librarian records, student data or the Upstash-backed school deployment.

## Deployment modes

- **SSAM institutional deployment:** existing school settings, catalog and shared storage.
- **Commercial demo:** static `/commercial-demo.html`, with no server-side school data.
- **Client deployment:** create a separate repository/project, tenant configuration and database credentials for each institution.

Do not reuse `ADMIN_PIN`, provider keys or Upstash credentials from an institution in a public demo. Commercial deployments require authenticated tenant administration and legally reviewed retention/privacy policies.

## Similarity engines

The existing server worker integrates:

- RapidFuzz for passage-level fuzzy matching.
- Datasketch MinHash/LSH for candidate retrieval.
- textreuse in R for Jaccard comparison.

Similarity results are evidence for human review and are not plagiarism verdicts.
