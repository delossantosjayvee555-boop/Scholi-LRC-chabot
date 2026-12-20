# Plans, feature gating and access links

One site, two audiences. Plans live in `lib/entitlements.mjs` (edit limits and features there).

| Plan | Audience | Daily questions | Notes |
| --- | --- | --- | --- |
| free | individual | 10 | Default for every new sign-in |
| individual | individual | 100 | Paid personal plan |
| starter / campus / network | school | 60 / 150 / unlimited | Unlocks teacher and librarian features |

## Setup
1. Add `SCHOLI_INVITE_SECRET` (32+ random characters) in Vercel > Settings > Environment Variables.
2. Create a link: `node scripts/make-invite.mjs campus ssam 800 60` (plan, school slug, seat cap, days valid).
3. Send the link. The user signs in with their email code; the plan is attached to their account.
   Individuals can just use the plain site URL and start on **free**.
4. To upgrade a paying person, use the owner `manage` action with `plan` (and optional `planUntil` in ms).
   `planUntil` passes -> the account falls back to free automatically.

## Guarding a feature in any API route
```js
import {requireFeature} from '../lib/chat-access.mjs';
const blocked = await requireFeature(req, 'deep_research');
if (blocked) return blocked;   // 403 with {upgrade:true, upgradeTo:'individual'}
```
In the browser: `window.scholiAccess.can('study_studio')` and the `scholi-access` event.

## Not built yet
Online payment (PayMongo/Stripe webhooks that set `plan` and `planUntil`), and calling `requireFeature` from each existing route.
