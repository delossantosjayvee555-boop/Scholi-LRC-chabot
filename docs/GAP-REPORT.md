# Scholi repository gap report (2026-12-04)

## Fixed in 2.7.0
| Problem | Cause |
|---|---|
| Main chatbot code and embedded knowledge lost | `api/[...path].mjs` became a 2-byte file in commit 594151d (rename, 2026-12-03). Restored from the commit before it. |
| Subject help, RRL, visual learning, indexing/abstracting not working | They only accepted OpenAI variables. |
| One test file failing | `public/scholi-export.js` lacked the fix described in the changelog. |

## Still open
| Priority | Gap | What to do |
|---|---|---|
| High | `public/knowledge_base.json` is publicly downloadable and holds 49,623 copy records, including accession numbers and what appear to be prices. The repository is public too. | Decide whether this may be public. Removing prices needs changes to this file and to the data embedded in the API file. |
| High | Without Upstash Redis, librarian panel edits, logs, suggestions and feedback are kept in memory and can disappear. | Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. |
| High | The API file is a prebuilt bundle; its editable source is not in the repository. | Upload the original source if you have it. |
| Medium | README mentions `supabase/migrations/202612020001_library_resources.sql`, which was never committed. "Save to repository" cannot be set up without it. | Upload it or have it rewritten. |
| Medium | Catalog fields missing: author 7,478 titles, year 2,689, call number 1,014 (of 37,641). | Clean up in the accession masterfile. |
| Medium | Some acquisition dates look wrong (e.g. 1882). | Check the masterfile. |
| Low | Knowledge base config has no phone number, PDA link, announcements or notices. | Add in the librarian panel if wanted. |
| Low | Leftover files: `docs/docs`, `public/placeholder.txt`, `docs/SCHOLI-2.1-IMPLEMENTATION-NOTES (1).md` (rename). | Delete or rename on GitHub. |
| Low | RRL drafts use source titles and metadata only, not abstracts or full text. | Verify every source before citing. |
