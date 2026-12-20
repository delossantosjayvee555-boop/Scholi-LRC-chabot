# Phase 9 integration review

This branch builds on the exact Claude ZIP and the verified Read Studio restoration.
It does not replace the established chatbot or its graphics.

- Free **30** questions per Manila day; Individual Plus 100; Starter 60, Campus 150, Network unlimited. Commercial Plus/Professional paid records map to chatbot Individual Plus; existing commercial AI credit balances and pricing are unchanged.
- The commercial portal is the authoritative subscription and school database. No Redis school registry is created. A personal OTP session stays server-side with the existing opaque chat session; its paid plan and selected school membership are rechecked for protected operations.
- School licensing and renewal use existing schools. The owner can choose full-chatbot features, school-wide active patron seat cap and signed links from School settings. Existing school portal module settings and PIN/staff protections remain intact.
- The signed link wraps a real existing patron code. Both link expiry and current database license/code/membership constraints are checked. Codes can be revoked through the existing portal. A link does not create a school or grant an arbitrary plan.
- The commercial PayMongo webhook continues to fulfill existing orders; the chatbot reads the verified subscription record instead of accepting payment from a redirect.
- SCHOLI_PHASE9_PLATFORM=on activates the bridge and protected route enforcement. Set SCHOLI_PLATFORM_ORIGIN to the approved commercial deployment. Leave off in production until both releases and isolated database migration 015 are validated. Old chat sessions re-sign-in once after activation.
- Set SCHOLI_INVITE_SECRET (32+ random characters) in the **commercial** deployment, which signs/verifies access links. The chat merely forwards it to the verified commercial endpoint. No secret is committed.
- Free-only routing suppresses OpenCheap and direct OpenAI in shared AI helpers when Phase 9 is active, unless explicitly overridden with SCHOLI_FREE_API_ONLY=off. Groq/NVIDIA still have provider-account limits and terms; 30 is an allowance, not a capacity guarantee.
- Legacy SSAM catalog, reservation, and private administrative routes are not exposed to other schools merely by a feature flag. The source remains an SSAM edition: static files, local-only tools, homepage/legacy route data isolation, provider budget enforcement and browser end-to-end school/payment flow must be verified on staging before enabling the commercial full-chatbot rollout. Unknown gateway routes fail closed when enforcement is activated.
- No production database migration, payment activation, provider budget change, or domain reassignment is performed by this branch.
