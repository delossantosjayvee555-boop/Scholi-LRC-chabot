#!/usr/bin/env bash
# Removes files that were in the repo but are not part of the project (a zip cannot delete files). Safe to re-run.
set -u
cd "$(dirname "$0")/.."
rm_if() { [ -e "$1" ] && git rm -q -f -- "$1" && echo "removed $1"; }
rm_if "download"; rm_if "download (2)"; rm_if "env (1).example"; rm_if "env.example"
rm_if "docs/docs"; rm_if "docs/supabase/s"; rm_if "lib/pilot/p"; rm_if "public/placeholder.txt"
rm_if "CLEANUP-BEFORE-COMMIT.txt"; rm_if "UPDATE-README.txt"; rm_if "scholi-hardening.bundle"
for f in 0001-*.patch 0002-*.patch; do rm_if "$f"; done
for f in public/*.test.mjs; do rm_if "$f"; done
rm_if "api/backup.test.mjs"
echo "done. Review with: git status"
