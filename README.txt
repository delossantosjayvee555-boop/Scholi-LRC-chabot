Direct official chapters for SCHOLI READ, Browse all stories and the homepage shelf
Copy files/ over the repo (it builds on the Collection Hall + AniList zip and the homepage showcase fix, so apply those first).
public/scholi-read.html is already rebuilt. Needs no new environment variables.

What it does
- Story button opens the exact chapter on the publisher's own site: "Read chapter 1 · MANGA Plus", then "Continue · ch N" as the reader's chapter counter moves.
- Browse all stories: open any story and the reading button becomes "Read chapter 1 · <publisher>" / "Continue · ch N" with an "All chapters" picker beside it.
- Collection Hall panel: the same button plus an "All chapters" picker. SCHOLI READ tracker: same.
- Chapters come from MangaDex's listing of publisher (external) chapters, matched to the story by AniList id or by exact title + author. Only https links on an allow-list of publisher hosts. Fan uploads are never used. Nothing is hosted or copied.
- If a story has no official chapters or cannot be matched confidently, nothing changes: its button still opens the publisher title page.
- New server route /api/read/chapters (vercel.json rewrite included). 12-hour cache in the browser, 1 hour at the edge.

Check on the live site after deploying (could not be tested against live MangaDex from here)
- Open Browse all stories and pick any popular title, or the homepage shelf, select One Piece or Tower of God: the button should change to "Read chapter 1 · <publisher>" within a second or two.
- Not every series has publisher chapters listed on MangaDex. Those keep the title-page link.
To add a publisher host, edit PUBLISHERS in lib/read/official-chapters.mjs.
Tests: npm test = 953 pass, same 3 older failures as before.
