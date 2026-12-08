# Cloud save and the school shared library

Needs the Microsoft sign-in from `docs/TEAMS-SETUP.md` (steps 1, 2 and the environment variables; cloud sync itself only asks Microsoft for `User.Read`, so it needs no administrator consent) plus a Supabase project.

## 1. Create the tables
Run `docs/supabase/teacher-workspace.sql` once in the Supabase SQL editor. It was run and checked against a real PostgreSQL: it re-runs safely, constraints reject bad rows, RLS is on with **no policies**, and `anon` / `authenticated` cannot read or write anything. Only the server's service-role key can. To remove everything: `teacher-workspace.rollback.sql`.

## 2. Vercel environment variables (names only)
| Variable | Value |
|---|---|
| `TEACHER_WORKSPACE_ENABLED` | `true` (anything else switches the feature off) |
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side only. Never put it in a page or commit it. |
| `TEACHER_ADMIN_UPNS` | Optional, comma-separated school addresses allowed to remove anyone's shared item (the librarian or coordinator). |

## What it does
- **Cloud save.** One private copy per teacher, keyed by the school tenant and the teacher's Microsoft object id taken from the sealed sign-in cookie, never from the request. Saving is guarded by a version number: if the cloud copy changed since this device last synced (another computer), nothing is overwritten and the teacher chooses. Restoring asks first and keeps this device's learner names, seating and drafts.
- **Never leaves the device:** learner names, seating plans, unfinished drafts, export receipts. The page does not send them and the server strips them if sent.
- **Shared library.** Lesson plans, resource lists and question sets that a teacher chooses to share are visible to signed-in colleagues of the same school only. A plan is shared without its class link, reflection, version history or AI-use declaration; copying one always creates a new item owned by the copier, who must add their own AI declaration. Teachers can remove what they shared; admins in `TEACHER_ADMIN_UPNS` can remove any item. Limit: 50 shared items per teacher, about 200 KB each.
- **Erasure.** "Delete my cloud copy and everything I shared" removes the teacher's rows. An audit table records who did what (push, share, remove, erase) with no content.
- **Not built:** real-time co-editing and comments. Sharing is copy-based.

## Check it in your project before announcing it
1. Sign in with one teacher account; save to the cloud; confirm one row appears in `teacher_workspaces` and it has no `names` or `seating` keys.
2. Sign in with a second teacher; confirm they cannot restore the first teacher's copy.
3. Share a plan; confirm the second teacher can see and copy it, and the first can remove it.
4. Save from two browsers; confirm the second save asks before replacing.
5. Delete the cloud copy; confirm the rows are gone.
