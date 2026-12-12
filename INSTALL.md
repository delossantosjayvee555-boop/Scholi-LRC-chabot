# Top borrowers + Top 10 books: install

From the root of Scholi-LRC-chabot:

    unzip scholi-top-board.zip -d /tmp/tb && cp -r /tmp/tb/scholi-top-board/{public,lib,tests,docs} .
    git apply /tmp/tb/scholi-top-board/top-board.patch
    npm test && git add -A && git commit -m "Top borrowers and Top 10 books" && git push

The patch makes three small edits only: index.html (swaps the two cards, adds the css/js tags), api/gateway.mjs (one import, one route), vercel.json (adds top-admin to the admin-page rules).
If `git apply` complains because those files changed since, apply the three edits by hand: they are tiny (see the patch).

Needs: ADMIN_PIN and Upstash Redis variables (already used by your other admin pages). Librarian page: /top-admin.html
Only existing public/vendor/tesseract is added (about 11 MB, OCR runs in the browser, no API).
