# Retrieval benchmark — Stage 7

Run `npm run benchmark:retrieval` (no external requests, credentials or AI). Output is JSON. All records are synthetic and all concurrent cache requests use a fake Redis implementation. This is not a browser, production, institutional load or scholarly accuracy certification.

Measured in Node v24.22.3 on linux undefined (9 logical CPUs). Timings fluctuate with the host and GC; p95 for three samples is the maximum. Heap is a process snapshot, not isolated peak usage.

## Local metadata

| Records | Initial index ms | Incremental p95 ms | Exact p95 ms | Semantic p95 ms |
|---:|---:|---:|---:|---:|
| 16 | 2.167 | 0.15 | 0.014 | 0.061 |
| 100 | 3.215 | 0.11 | 0.049 | 0.068 |
| 300 | 4.154 | 0.726 | 0.049 | 0.07 |

The browser collection is still capped at 300. These are direct algorithm calls, excluding worker messaging, storage reads, rendering and browser main-thread timing.

## Synthetic candidate stress

| Algorithm | Candidates | Baseline median ms | Optimized median ms |
|---|---:|---:|---:|
| bm25 | 1000 | 10.224 | 2.864 |
| bm25 | 10000 | 59.024 | 43.088 |
| bm25 | 100000 | 390.19 | 183.027 |
| evidenceSelection | 40 | 0.346 | 0.369 |
| evidenceSelection | 1000 | 6.616 | 6.324 |
| evidenceSelection | 10000 | 81.479 | 68.303 |

BM25 stores frequencies only for query terms, preserving document lengths and score formula. Evidence selection stops collecting after seven preferred sources because only those seven were used before. The 100,000-record test is raw BM25, not the live capacity of the application.

## Simultaneous same-topic requests

| Simulated users | Instances | Provider loads | p95 ms |
|---:|---:|---:|---:|
| 50 | 10 | 1 | 258.476 |
| 100 | 10 | 1 | 254.66 |
| 250 | 10 | 1 | 256.89 |
| 500 | 10 | 1 | 258.772 |

All requests completed; one simulated provider retrieval per scenario (25 ms artificial latency). Shared cache timing includes the existing 250 ms polling interval. This does not measure distinct-topic traffic, Vercel limits, real Redis capacity or live provider latencies.

## Fixture quality and recovery

Six queries / 24 relevant synthetic records: precision and recall 1.0 for this deliberately separable fixture only. Outage breaker blocked a fourth failed-provider attempt, recovered after simulated cooldown, and detected a deadline timeout. Regression tests cover offline allowlists, worker fallback, metadata persistence and evidence eligibility.

## Outstanding production validation

- Browser long tasks, worker overhead, offline reload and low-end device checks.
- Authorized preview deployment load test with distributed users, mixed queries, quotas, actual network latency and cost accounting.
- Independent relevance judgments over real scholarly results; DOI resolution, retraction freshness and citation support.
- Memory/CPU profiling under sustained realistic traffic. No claim of production 500-user capacity.
