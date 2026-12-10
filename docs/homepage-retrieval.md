# Unified homepage retrieval
- Ordinary chat, catalog, date-sensitive and synthesis questions retain existing live routing.
- Explicit scholarly lookup checks saved metadata first; /local searches only the local collection; /live bypasses local-first while online.
- No paid AI mode can answer exact reviewed lessons on-device in English. Offline and provider-failure responses use reviewed lessons or clearly labeled metadata discovery, not inferred research findings.
- Explicit save buttons share the existing browser collection (300 records maximum), with harvesting and deletion controls in Research Toolkit.
- Local-only chat turns are not appended to remote conversation history. No new provider integration or dependency.
- Download the offline guide while connected to cache the updated static assets. New research still needs connectivity.
- Benchmark: `node scripts/benchmark-home-retrieval.mjs`. 200 synthetic local queries, 300 records; median 0.059 ms, p95 0.819 ms; 200 ordinary catalog queries caused zero local lookups. No external calls. Direct algorithm simulation, excludes worker and browser overhead.
- Real browser, production latency, and genuine citation verification are not certified by this benchmark.
