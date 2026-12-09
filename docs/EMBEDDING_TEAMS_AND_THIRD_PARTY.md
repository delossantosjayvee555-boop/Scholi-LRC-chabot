# Embedding SCHOLI in Microsoft Teams and in another website

Status: **configured and unit-tested; not yet tested inside a real Teams tenant or on your partner site.** Everything below marked "you must" needs your accounts.

## What the code now does
- Public pages send `Content-Security-Policy: frame-ancestors 'self' <Microsoft Teams / Microsoft 365 / Outlook hosts> [your extra origins]`. The Microsoft host list comes from Microsoft's Teams tab requirements (`*.cloud.microsoft`, `teams.microsoft.com`, `*.teams.microsoft.com`, `*.microsoft365.com`, `*.office.com`, Outlook hosts) plus `*.skype.com` kept for older clients.
- **Not embeddable by outsiders:** `/requests-admin`, `/visual-admin` (`frame-ancestors 'self'`), `/writing.html` (its own strict CSP), and every `/api/*` response (`frame-ancestors 'none'`). This stops a compromised partner site from clickjacking an admin page.
- `public/scholi-embed.js` (loaded by every page) does nothing on a normal visit. Inside a frame it tags `<html class="scholi-embedded">` and, because Microsoft requires `app.initialize()` or Teams will not display a tab, loads the vendored TeamsJS 2.60.0 (`public/vendor/teams-js/`, MIT) and initializes it. If the parent is not Teams the call times out after 4 s and is ignored. It also follows the Teams theme (`data-teams-theme`).

## Add your other website (one command)
```
node scripts/set-embed-origins.mjs https://your-school-site.example.edu
git add vercel.json && git commit -m "Allow embedding from your-school-site" && git push
```
Only `https://host` or `https://*.host` is accepted: no `http`, no bare `*`, no IP addresses, no paths. Run with no arguments to reset to Microsoft-only. Then on that site:
```html
<iframe src="https://scholi-nexus.vercel.app/arcade.html" title="SCHOLI Arcade"
        allow="fullscreen; clipboard-write" loading="lazy"
        style="width:100%;height:100vh;border:0"></iframe>
```
`allow="fullscreen; clipboard-write"` is needed: SCHOLI's Permissions-Policy limits those features to itself, and the embedding page must delegate them to the frame.

## Teams tab (you must)
1. In the Teams Developer Portal create an app; add a **personal tab** (and/or channel tab) with content URL e.g. `https://scholi-nexus.vercel.app/arcade.html`.
2. Put `scholi-nexus.vercel.app` in the manifest `validDomains`.
3. Sideload to a test team and open each tab. Check the console for CSP `frame-ancestors` errors.

## Known limits (important)
- **Microsoft sign-in inside an iframe will not work.** Microsoft's login pages refuse to render in frames (a clickjacking protection), and the Teams/Graph features in the teacher toolkit use a `SameSite=Lax` cookie that browsers do not send from inside a cross-site frame. I deliberately did **not** weaken that cookie: `SameSite=None` would need CSRF review. Games, arcade, catalog, research and other features that don't need Microsoft login work embedded. A proper fix (popup sign-in plus a postMessage handoff, or Teams SSO via TeamsJS) is a separate task.
- Browsers that block third-party storage (Safari, some privacy modes) may block `localStorage` for embedded pages; the arcade already wraps storage in `try/catch`, so progress may simply not persist there.
- Vercel's handling of the negative-lookahead header rule (`/((?!api/|requests-admin|visual-admin|writing).*)`) was checked against my own regex reading, not on a live deployment. After deploying, run: `curl -sI https://scholi-nexus.vercel.app/arcade.html | grep -i content-security-policy` and the same for `/requests-admin.html` and `/api/backup`.
