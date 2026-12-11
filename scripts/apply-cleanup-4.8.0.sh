#!/usr/bin/env bash
# Removes files that are in your repo but are not part of the project (a zip or the GitHub web uploader cannot delete files).
# Safe to re-run. Review with `git status` afterwards. (Kept under the 4.8.0 name; 4.9.0 added more entries.)
set -u
cd "$(dirname "$0")/.."
rm_if() { [ -e "$1" ] && git rm -q -f -- "$1" && echo "removed $1"; }
# stray names from earlier uploads (dotfiles saved without their dot, empty files, applied patches)
for f in "download" "download (1)" "download (2)" "env (1).example" "env.example" "docs/docs" "docs/supabase/s" "lib/pilot/p" "public/placeholder.txt" \
         "CLEANUP-BEFORE-COMMIT.txt" "UPDATE-README.txt" "scholi-hardening.bundle" "api/backup.test.mjs"; do rm_if "$f"; done
for f in 0001-*.patch 0002-*.patch public/*.test.mjs; do rm_if "$f"; done
# copies of lib/research/* that were uploaded into lib/search/ by mistake (identical to the originals, imported by nothing)
for f in adapters distributed-cache filipiniana hybrid-ranking metadata-harvest normalize provider-resilience public-cache registry rtk-api toolkit; do
  if [ -e "lib/search/$f.mjs" ] && [ -e "lib/research/$f.mjs" ] && cmp -s "lib/search/$f.mjs" "lib/research/$f.mjs"; then rm_if "lib/search/$f.mjs"; fi
done
rm_if "lib/search/lib/research/open-concept.mjs"
echo "done. Dotfiles: .gitignore, .vercelignore and .env.example must keep their leading dot; see _dotfiles/ and docs/VOICE-AND-GROQ-4.9.0.md. Then: git status"
