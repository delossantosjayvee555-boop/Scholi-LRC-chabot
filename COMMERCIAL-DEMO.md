# Commercial website and SSAM separation concept

The promotional concept page is `/commercial-demo.html`. The repository already contains an SSAM-specific site; this page is an additional marketing/concept site, not a replacement for the SSAM homepage. Future domain examples shown on the page are not configured.

The page includes an illustrative tenant architecture, a non-persistent institution-branding/module configurator, a sample-only local comparison, the six-phase roadmap, and proposed subscription packages. It does not create tenant separation, change SSAM data, persist institution settings, call production AI/similarity services, accept subscriptions or provision tenants.

The current similarity worker integrates RapidFuzz, Datasketch MinHash/LSH and Textreuse. The web demo does not call it. Similarity is a human-review signal, not a misconduct verdict.

Pricing proposals are in `commercial/PROPOSED-PRICING.md`; they are not validated or offered for sale. Confirm vendor comparables from primary sources, measure delivery costs and interview customers before publishing final rates.
