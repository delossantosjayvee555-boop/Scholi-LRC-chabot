# Security and privacy notes (current state, not a certification)
**Done:** an SSRF guard (`lib/security/safe-url.mjs`, HTTPS only, allowlist, blocks private/loopback/link-local/metadata hosts and credentials in URLs); the writing page keeps a strict CSP; the default Writing checker, browser similarity engine and highlight run locally. DOI verification sends DOIs to `/api/tools`.
**Gaps (be explicit with schools):**
- The guard is not yet applied to existing server fetchers, and it checks hostnames only; resolve DNS and pin the IP at fetch time before relying on it.
- Authentication is a single shared admin PIN. There are no per-user accounts, roles, tenants or revocation. Tenant isolation (spec section 9/10) is **not implemented** and needs an auth and storage decision first; a shared token is not a substitute.
- No row-level security (the repo does not use Supabase). No audit logs or retention policy beyond what existed.
- Student manuscripts must not be sent to external similarity services without school authorization, notice and a data-processing agreement; Copyleaks, PlagiarismSearch and Turnitin are not integrated.
- Philippine Data Privacy Act review with counsel is still required, especially for minors' data.
- Dependency audit, secret scan and penetration testing were not run.

## Update: outbound fetch guard
`guardedFetch` (`lib/security/safe-url.mjs`) wraps the scholarly and public-reference fetchers: HTTPS only, host allowlist (`PUBLIC_API_HOSTS`), no credentials, no private/loopback/link-local/metadata hosts, manual redirects with the check repeated on each hop (max 3). It validates host names only; it does not resolve DNS, so a hostname on the allowlist that resolves to a private address is not caught. Fixed vendor endpoints that carry secrets (AI providers, Upstash, Resend, Supabase) are not wrapped.
The browser similarity review runs locally. Abstract searches send the topic only. The separate server comparison button explicitly submits the draft and comparison texts through the gateway to the configured worker. The worker holds its index in memory for that request. Operators must configure hosting logs and monitoring to avoid collecting bodies.
