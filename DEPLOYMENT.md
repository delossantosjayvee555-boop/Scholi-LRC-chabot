# Deployment notes
1. Extract over your clone, review `git diff`, then push a **branch** and test the Vercel preview. Do not push to `main` until you have checked it.
2. No new required environment variables. Optional placeholders are appended to `.env.example`; leave them empty unless you configure that provider.
3. No database migrations were added. Rollback: revert the commit (all changes are additive files plus script/link tags in the HTML pages and one early-return-free `scholi-nexus.js`).
4. Regenerate the registry after editing `lib/research/registry.mjs`: `node scripts/export-registry.mjs`.
5. Before any multi-school commercial use, confirm Vercel plan commercial terms, provider licences (CORE, Semantic Scholar, Copyleaks, Turnitin), and AI-provider costs. Free tiers are not assumed suitable.


## Preview checklist (branch `research-nexus`)
1. In Vercel > Project > Settings > Environment Variables, add each variable below with **Preview** ticked (and Production only when you are ready). Preview needs its own copy of: your AI provider keys, `ADMIN_PIN`, and the Upstash variables. If you reuse the production Upstash database, test article requests land in the real request list, so use a separate database or do not submit test requests.
2. `SCHOLI_EXTRA_PROVIDERS=1` (Preview only) switches on DataCite and Zenodo. Before that, run `npm run check-providers` on a computer with normal internet access. It makes real requests and prints PASS, FAIL or NET (could not reach the service). Only enable the variable after PASS.
3. Check Vercel > Settings > Deployment Protection so the preview is not open to the whole internet.
4. Click through: `writing.html` (similarity review with the near-match toggle, report download, the writing checker), `research-hub.html`, and one question in the chat.

## Capacity: about 3,000 students, 10-20 computers at once
All computers in a lab normally share **one public IP address**, so every per-IP limit is really a limit for the whole lab. Defaults were raised for that:

| Setting | Old default | New default | Where |
|---|---|---|---|
| `SCHOLI_IP_RATE_PER_MIN` (AI answers, writing tools) | 60 | 400 | Vercel env var |
| `SCHOLI_GLOBAL_RATE_PER_MIN` (whole site) | 180 | 1500 | Vercel env var |
| `SCHOLI_INSTANCE_CONCURRENCY` (in flight per server instance) | 24 | 48 | Vercel env var |
| `TOOLS_RATE_PER_MIN` / `REFERENCES_RATE_PER_MIN` / `METADATA_RATE_PER_MIN` / `ACADEMIC_RATE_PER_MIN` | 90 / 60 / 100 / 150 | 300 / 200 / 300 / 400 | Vercel env var |
| `IMAGE_RATE_PER_MIN` (new AI pictures) | 12 | 12 (unchanged on purpose: it controls cost) | Vercel env var |

**Set these in Vercel yourself (they decide AI spending, so they were not changed in code):**
- `DAILY_LIMIT` (chat answers per day for the whole site) defaults to **5000**. 3,000 students asking about three questions each is about 9,000, so the site would stop answering part-way through the day. Suggested: `20000`, or whatever your AI budget allows.
- `RATE_PER_HOUR` defaults to 6000 per IP, which is enough for one lab; raise it if several labs share one IP.
- Use Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) so limits are shared between server instances. Without it each instance counts separately. Each admitted AI request costs one Redis command, so check your Upstash plan's monthly allowance.

What limits capacity in practice is your **AI provider's own rate limit and cost**, not this code. Almost every chat answer, including catalog questions, calls the AI provider when one is configured. Check your provider's requests-per-minute allowance.

Similarity checks run in the student's browser, so they add no server load however many students use them.

### Measuring
`npm run load-test` simulates a lab (all students on one IP) with the AI provider mocked. `node scripts/load-test.mjs --url https://YOUR-PREVIEW.vercel.app --users 20 --seconds 60 --think 8000` runs the same test against a real deployment from a lab computer. It makes real AI calls (capped at 150 requests by default). Measured results from the simulation are in `TEST_REPORT.md`. They describe this code on one machine, not Vercel, your AI provider or Upstash.

## Optional server similarity comparison

The Writing page includes a separate, opt-in Python and R comparison service. Follow [the worker setup and verification steps](native-similarity/README.md) to enable it for your school.

## Supabase metadata repository

Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SCHOLI_METADATA_ADMIN_TOKEN` in the Vercel production environment. For a new database, review and apply `supabase/migrations/202612070001_library_resources.sql` in the Supabase SQL editor. Existing tables should be checked for schema compatibility before migration. After redeploying, GET `/api/supabase/health` reports whether the metadata table is reachable with the configured server credentials. It returns no rows or credentials. Metadata saves require the librarian admin token. The similarity worker is independent of this database; drafts are processed in memory.
