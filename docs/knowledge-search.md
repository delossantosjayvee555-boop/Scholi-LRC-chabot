# Local semantic lesson search

Production uses the existing reviewed classroom and curriculum notes. Direct matches take precedence. For short English definition and explanation requests without a direct match, the server computes a 64-dimensional embedding locally. Supabase receives a numeric vector only. Treat vectors as potentially sensitive. No query logging or storage is added. The embedding model and lesson path make no OpenAI calls. Unmatched requests retain the existing bot's provider policy.

The private scholi_lessons schema holds lesson IDs and vectors. Only the two best IDs and cosine scores are returned through the anonymous RPC. A match requires a score of 0.67 and a lead of 0.09. The server resolves IDs against its own reviewed list and returns the lesson with its source. Missing settings, unknown IDs, ambiguous results and outages fall back to normal routing.

Set SCHOLI_LESSON_URL to the Supabase project URL and SCHOLI_LESSON_KEY to its publishable key in Vercel production. No database password or service key is needed. Remove either setting and redeploy to disable. The migration 202612130001_semantic_lessons.sql seeds 15 lessons. When reviewed lessons change, run `node scripts/lesson-vectors.mjs` and apply its output as a new data migration. Remove retired IDs from the table as part of that migration.

## Model provenance

[MinishLab potion-base-2M](https://huggingface.co/minishlab/potion-base-2M/tree/389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da) is MIT licensed. See lib/knowledge/MODEL-LICENSE. The bundled potion.safetensors is the original model.safetensors (SHA-256 f95ffde02ad06f63ae38eb9d400038cd5ccaf8411ec3cb650c6025113f96cbb8). vocab.json contains tokenizer.json's model.vocab. The server uses a simplified English WordPiece tokenizer and normalized mean pooling for both indexing and retrieval.

## Separate Dublin Core integration (disabled)

The bot matches related subject headings against its existing reviewed institutional pages. It retains the original direct matches, fetch budget, passage checks and reference formatting.

### Optional OpenAI vector retrieval

The module uses the uploaded Dublin Core schema and best-chunk query. Deployment does not run migrations or ingest content. For a new dedicated PostgreSQL database with pgvector, review and apply knowledge-schema.sql as an administrator. Load only public material cleared for this bot. Store lowercase subjects and embed the chunks with OpenAI text-embedding-3-small (1536 dimensions). Approve records explicitly after review.

Use a restricted read-only database role with SELECT and row-level policies allowing approved records and their chunks only. The schema enables row security and grants no access by default. Keep the database dedicated to one public collection. Records have no tenant column.

Enable only where school policy permits sending search terms to OpenAI for paid embedding. Set both server variables and redeploy.

- SCHOLI_KNOWLEDGE_DATABASE_URL holds the reader connection string with verified TLS.
- SCHOLI_KNOWLEDGE_OPENAI_KEY holds a dedicated embedding key.

With both set, general retrieval bypasses shared and in-memory topic caches so approval changes take effect on the next search. Scholarship results require an article and DOI and still pass through the existing research checks. Open-access-only searches continue using the existing providers. Removing either setting and redeploying disables vector retrieval.
