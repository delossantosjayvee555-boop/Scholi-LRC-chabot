# SCHOLI Writing & Academic Integrity / capacity controls

## New workspace
Open /writing.html from the homepage or Study & Research. Similarity is a local, deterministic six-word phrase-coverage review against pasted text and optional abstracts retrieved from Crossref/OpenAlex. It is not a plagiarism judgment, complete web search or Turnitin report. The draft is not sent in the similarity workflow. Paraphrasing and summarization require affirmative consent before sending the text to the school's configured AI provider. There is no application-side storage for those texts in the new route. Provider retention depends on the school's provider agreement. Research gap explorer identifies explicit limitation/future-work wording in retrieved abstracts; it cannot establish novelty, and metadata-only records have no limitation evidence.

## Licensed Turnitin
Turnitin Core API requires the institution's own compatible product/tenant and authorized API credentials. No API integration, report or fake AI detection score is provided. See https://developers.turnitin.com/turnitin-core-api/information-for-ithenticate-integrators . Implement an authenticated submission workflow, consent/EULA handling, asynchronous webhook verification and report-viewer authorization after a school confirms entitlement. Do not put keys in client-side JavaScript, sample code or GitHub.

## Capacity and security
For /api/ask (except legacy library catalog/info), /api/deep-research and /api/research/writing:
- Bounded streaming JSON, same-origin browser requests, no-store responses, generic provider failures.
- Shared atomic minute counters if UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are configured. IP keys are hashed; per-minute counters expire and local fallback is bounded.
- Defaults: 60 requests/min per IP (shared school NAT), 180 requests/min across the deployment, 24 concurrent requests per function instance. Set SCHOLI_IP_RATE_PER_MIN, SCHOLI_GLOBAL_RATE_PER_MIN, SCHOLI_INSTANCE_CONCURRENCY based on real quota and usage tests. Concurrent request control is local per instance, not a distributed semaphore; rate quotas only are distributed. Redis errors fall back to local controls for 15 seconds, not a global quota.
- 429 / 503 responses include Retry-After; no unbounded in-request queue.
- Added nosniff and referrer policy globally, and restrictive CSP for the new workspace; existing pages are preserved.
- This is not authentication, a WAF or protection against every attack. Obtain a school-owned production plan, configure Vercel Firewall/rate limiting for all API routes (including direct legacy endpoints), individual school access controls, private school-specific credentials, budget alerts, audit monitoring and rotation. Review school privacy and consent policies. Load-test in staging with the school's actual provider quota, Redis, network and Vercel plan before inviting a full school population. Do not run uncontrolled traffic tests against live pupils.
- The synthetic tests simulate local admissions and mocked atomic counter responses. They are not a live 100-student benchmark or provider performance guarantee.
