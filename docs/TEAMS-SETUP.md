# Turning on "Export to Microsoft Teams"

Do this once, with your school's Microsoft 365 administrator. Until it is done the button explains the manual route and nothing else happens.

## 1. Register the app (Entra admin center → App registrations → New registration)
- Name: `Scholi Teacher's Toolkit`
- Supported account types: **Accounts in this organizational directory only** (single tenant)
- Redirect URI, platform **Web**: `https://<your-site>/api/teacher/microsoft` (exactly this path)

## 2. Create a client secret
Certificates & secrets → New client secret. Copy the **value** once. Put it in Vercel only.

## 3. Add delegated Microsoft Graph permissions (not application permissions)
| Permission | Used for |
|---|---|
| `User.Read` | Show whose account is connected |
| `Team.ReadBasic.All` | List your teams |
| `Channel.ReadBasic.All` | List a team's channels |
| `Files.ReadWrite.All` | Upload into the channel's Files folder or an assignment's folder |
| `EduRoster.ReadBasic` | List your classes (draft assignments) |
| `EduAssignments.ReadWrite` | Create a **draft** assignment and attach files |

`Files.ReadWrite.All` and the Education permissions normally need **admin consent** ("Grant admin consent for <school>"). Draft assignments need a Microsoft 365 Education tenant where the teacher is a teacher in the class.

## 4. Vercel environment variables (names only; never commit values)
| Variable | Value |
|---|---|
| `MS_TEAMS_EXPORT_ENABLED` | `true` (set anything else to switch the feature off instantly) |
| `MS_ENTRA_TENANT_ID` | The school's tenant GUID (not `common`) |
| `MS_ENTRA_CLIENT_ID` | Application (client) ID |
| `MS_ENTRA_CLIENT_SECRET` | The secret value from step 2 |
| `MS_ENTRA_REDIRECT_URI` | Same URL as step 1 |
| `MS_SESSION_SECRET` | 32+ random characters; changing it signs everyone out |
| `MS_ALLOWED_EMAIL_DOMAIN` | Optional, e.g. `ssam.edu.ph`: only these addresses may connect |

## How it behaves
- Sign-in is Microsoft's own page (authorization code + PKCE). The account's tenant, the app ID and a one-time nonce are checked before anything is saved. Other schools' accounts are refused.
- The refresh token is kept only in an encrypted, HttpOnly, Secure cookie that lasts 8 hours. No database. "Disconnect" removes it. Rotating `MS_SESSION_SECRET` invalidates all sessions.
- **Channel files:** files go into the channel's Files folder. By default an existing file with the same name is never overwritten (choices: keep both, or replace). Nothing is posted to the channel.
- **Draft assignment:** a draft is created, its files folder is set up, files are uploaded and attached. It is **never published**: the teacher opens Teams → Assignments → Drafts, reviews, and publishes. If a run stops halfway, pressing Upload again resumes on the same draft rather than creating another.
- **Answer keys** are blocked from assignments entirely, and a channel upload needs a "teachers only" confirmation.
- Limits: up to 6 files and 3 MB per export (Vercel's request limit). Bigger files: download and upload in Teams. Microsoft throttling (429/503) is retried up to twice, honoring Retry-After.
- Each successful export is recorded in the teacher's own browser (date, destination, file names, link).

## Test it in your tenant before telling teachers
This was built against Microsoft's published Graph documentation and a simulated Microsoft in tests; it has **not** been run against a real tenant. Acceptance test, with one teacher account:
1. Connect for channel files → pick a team and channel → upload a Word file → open the returned link.
2. Upload the same file again with "Do not overwrite" → expect "already exists", nothing changed.
3. Connect for draft assignments → export a worksheet → confirm it appears under Drafts, unpublished, with the files attached.
4. Try exporting an answer key to an assignment → expect it to be refused.
5. Sign in with an account from another tenant → expect refusal.
