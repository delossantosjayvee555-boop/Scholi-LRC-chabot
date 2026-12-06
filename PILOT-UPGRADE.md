# Scholi 4.1.0 pilot upgrade

This overlay targets the existing Scholi-LRC-chabot GitHub source at commit 79ae8f169ba0ce67e8ce1730b37cd0653f0d0a9d. It includes Claude's original 4.0 patch and the source-editable answer pipeline, with the 11.6 MB legacy bundle preserved.

1. Back up your repository and create branch `feature/scholi-4.1-pilot` from the existing main.
2. Extract this overlay at that repository root, **merging** the named folders and overwriting changed files only. Do not delete the existing `api/[...path].mjs`, `public/knowledge_base.json`, or unrelated project files. Use GitHub Desktop / git to preserve folder structure and hidden files.
3. If you had already applied Claude's older patch, remove **only** `api/visuals.mjs` and `api/visual-admin.mjs` from the branch: these two handlers have moved to `lib/pilot/` and are routed through the existing gateway. If you did not apply that patch, no deletions are needed.
4. `npm test` should pass. Review changed files and commit, push branch, create pull request; test Vercel preview before main merge.
5. Keep existing AI keys, model names, and Upstash settings. No new mandatory keys for text/curated lessons. Production image generation requires a working shared Upstash Redis store for the atomic daily cap. In-memory visual settings and PIN/reports are not suitable for a multi-instance commercial deployment. Use the separate Nexus release for school licensing.
6. Visit the pilot's homepage, test existing catalog and institution functions, then ask "What is photosynthesis?", "Explain human evolution", DDC classes and Philippine Revolution. Test follow-up and references. Check `/visual-admin.html` (existing admin PIN) and visual retrieval; NASA candidates are conservatively excluded because general media-use guidelines are not a per-image license. Wikimedia Commons/Openverse may return results. Keyed providers optional.
7. The pilot still contains existing school data / static public endpoints. Do not treat it as an institution-neutral commercial platform or publish any fresh private content. Review school permissions and restrict repo visibility.

For full Git workflows: create and push a branch (never commit the ZIP).
```bash
git checkout -b feature/scholi-4.1-pilot
npm test
git add -A
git diff --cached --stat
git commit -m "feat: Scholi 4.1 pilot learning pipeline"
git push -u origin feature/scholi-4.1-pilot
```

The local sample tests do not verify live provider or Vercel behavior. With no AI key, only curated core curriculum lessons and existing institutional routes can answer; configure a model for general questions. No changes have been pushed or deployed.
