# Browser check
Needs Chromium, Playwright and `axe-core`, so it is not part of `npm test`. Setup is in the docstring of `check.py`.

| Script | What it checks |
|---|---|
| `check.py` | phone + desktop: chat round-trips, sideways overflow, touch targets under 24px, axe WCAG 2.x scan |
| `themes.py` | the same axe scan in all three real themes (lite, scenic day, scenic night) with replies on screen |
| `dialogs.py` | Tab stays inside open modals, Escape closes, focus returns to the opener (exit code 1 on failure) |

Run `node server.mjs &` first (it serves `public/` and answers `/api/ask` with the real pipeline and a fake AI).

Theme note: the app switches themes with `nx-scenic` plus exactly one of `nx-day` / `nx-night`. When testing night mode, set both
classes the way the app does; adding `nx-night` while `nx-day` is still present produces a state the app never uses and false contrast failures.

It does NOT replace a screen-reader pass (NVDA, VoiceOver, TalkBack) or a test on real phones and Safari.
