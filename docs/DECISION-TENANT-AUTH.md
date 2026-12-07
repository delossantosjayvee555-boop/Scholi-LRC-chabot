# Decision needed: tenants, sign-in and school data

Status: **undecided, no code written.** Today the repo has one `ADMIN_PIN` and Upstash storage; student use is anonymous.

## What must be decided first
1. Who signs in? (a) librarians only, students stay anonymous; (b) librarians and teachers; (c) everyone, via school Google or Microsoft accounts.
2. Is this one school (SSAM) or several schools sharing one deployment? Multi-tenant work is only needed for the second.
3. Where does school data live? Today: static catalog JSON plus Upstash. Per-user data (saved lists, credits, reports) needs a real database.
4. Does student writing ever leave the browser? Today it does not for similarity checks. Any upload or third-party checker (Copyleaks, PlagiarismSearch, Turnitin) changes the privacy review and may need parental/school consent under the Data Privacy Act of 2012.

## Options
| Option | Fits | Cost / risk |
|---|---|---|
| A. Keep single school, replace the PIN with librarian accounts (Supabase Auth or similar) | SSAM only | Smallest change; no isolation needed |
| B. Single deployment, many schools, row-level security keyed by `tenant_id` | Several schools | Needs schema, migration, tests that one tenant cannot read another's rows |
| C. One deployment per school | Several schools, few of them | Simple isolation; more upkeep per school |

I have not chosen. Option A is the smallest step that removes the shared PIN; B and C only matter if other schools will use it.

## Blocked until the above is answered
Roles and permissions, row-level security, school-funded credits, librarian-only metadata import, document upload for similarity, institution-authorised checker adapters.
