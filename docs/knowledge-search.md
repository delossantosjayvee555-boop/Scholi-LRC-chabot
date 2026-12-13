# Curated search

The bot matches related subject headings against its existing reviewed institutional pages. It retains the original direct matches, fetch budget, passage checks and reference formatting.

## Optional vector retrieval

The module uses the uploaded Dublin Core schema and best-chunk query. Deployment does not run migrations or ingest content. For a new dedicated PostgreSQL database with pgvector, review and apply knowledge-schema.sql as an administrator. Load only public material cleared for this bot. Store lowercase subjects and embed the chunks with OpenAI text-embedding-3-small (1536 dimensions). Approve records explicitly after review.

Use a restricted read-only database role with SELECT and row-level policies allowing approved records and their chunks only. The schema enables row security and grants no access by default. Keep the database dedicated to one public collection. Records have no tenant column.

Enable only where school policy permits sending search terms to OpenAI for paid embedding. Set both server variables and redeploy.

- SCHOLI_KNOWLEDGE_DATABASE_URL holds the reader connection string with verified TLS.
- SCHOLI_KNOWLEDGE_OPENAI_KEY holds a dedicated embedding key.

With both set, general retrieval bypasses shared and in-memory topic caches so approval changes take effect on the next search. Scholarship results require an article and DOI and still pass through the existing research checks. Open-access-only searches continue using the existing providers. Removing either setting and redeploying disables vector retrieval.
