# Scholi tenant/auth decision — updated implementation status

## Repository audit

The active `Scholi-LRC-chabot` repository has a single shared `ADMIN_PIN`, anonymous learner-facing pages, static SSAM catalog/configuration, and shared Upstash-backed settings/logs/requests. There is one Supabase migration for a research metadata table; it is not an application tenant schema, and Supabase is not the current main storage path. No billing checkout/provider integration, subscription enforcement, domain-to-institution routing or owner console existed in the application.

Related repositories were also inspected at a high level. `Scholi-Research-Assistant` contains a separate single-admin PIN check and shared Netlify Blobs/Upstash store. The other related repositories include starter/ZIP artifacts; available code-search results are capped and may be incomplete. No evidence found establishes production multi-tenant isolation or subscription billing. This is a repository inspection, not a full audit of deployed provider settings, Vercel, Netlify, DNS accounts or database consoles.

## Foundation added in this branch

- A Supabase schema foundation for tenants, verified domain mappings, memberships, roles and subscription state.
- RLS is enabled. Domain and billing metadata are server-only. Clients receive no write policies.
- A fail-closed `/api/tenant/context` resolver authenticates a Supabase access token, resolves only a verified hostname, checks active membership and active/trial subscription, and returns minimal context.
- No seeded SSAM tenant, imported SSAM records, billing provider, DNS configuration or provider secrets are added.
- Existing SSAM routes remain as-is and are **not yet tenant-scoped**. The new context endpoint does not itself protect legacy API/storage routes. Do not direct multiple institutions to this deployment or onboard client data until those routes are migrated and tested.

## Operational requirements still outstanding

1. Configure Supabase Auth, anon/service keys and run migrations in a dedicated staging project; test two isolated tenants.
2. Implement invitation and administrator provisioning, session UI, verified-domain lifecycle, audit events and tenant-scoped storage access for every legacy endpoint.
3. Decide database-per-institution vs shared RLS storage; conduct privacy review and migration plan with SSAM before touching its data.
4. Choose and integrate one payment provider only after company, merchant account, tax/invoicing and legal requirements are known. Subscription rows currently have no checkout or webhook writer.
5. Configure DNS/deployment domains and TLS with the hosting provider; repository files alone cannot create DNS or Vercel/Netlify projects.
6. Perform independent security review, load tests, backups/restore, monitoring and incident response before production client use.

## Safety note

The access resolver is a foundation, not certification or proof of tenant separation. Existing legacy APIs still rely on the current deployment configuration and shared admin mechanisms. Keep this tenant feature disabled in production until the database migration and all tenant-aware route/storage integrations are deployed and verified.
