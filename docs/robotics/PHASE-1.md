# SCHOLI Robotics Lab: Phase 1

## Architecture
- Page: public/robotics-lab.html (Phase 2). Browser modules: public/robotics/. Tests: tests/robotics-*.test.mjs.
- Server code (from Phase 9): lib/robotics/, routed through the existing api/gateway.mjs. No new Vercel function.
- Libraries (Three.js, Blockly, Rapier): pinned versions, copied same-origin by scripts/build-public.mjs as PDF.js is, lazy-loaded.
- Storage: IndexedDB first. Supabase sync only with authorization and row-level security, in Phase 9.
- Entry points (Phase 2): one homepage tile and one Teacher tab link. Teacher Mode reuses /teacher.html and /teacher-toolkit.html.

## Curriculum
See public/robotics/curriculum.mjs. Loops and if/conditions are supplementary: the listed EPP competencies do not name them.
The guide's Grade 4 and 5 ICT competencies are written in Filipino, so learner text needs Filipino for those grades.

## Baseline (main at 9db5cb2)
1014 tests: 1011 pass, 3 fail before any change (read-account-sync, read-school-unlock, shared gateway school-unlock route). Build succeeds.

## Rollback
All Phase 1 work is new files. Revert the Phase 1 commit, or delete the branch.

## Status
| Item | Status |
|---|---|
| Repository inspection, module layout | Done |
| Competency mapping, grade progression | Done, needs teacher review |
| Regression baseline and rollback point | Done, 3 earlier failures open |
| Phase 2: lab screen, navigation, hologram, reduced motion, low graphics | Done; checked in headless Chromium, not on school devices |
| Phase 3: 11-part library, highlight, take apart, assembly order, demos, read-aloud | Done in headless Chromium; voice not heard on a real device; English only |
| Phase 4: drag-and-drop studio, colors, materials, patterns, sizes, 13 templates, free mode, build checks, undo and redo | Done in headless Chromium, mouse only; touch untested |
| Phase 4: rotation, shapes for 8 part types, personality greeting, zoom buttons | Done; touch simulated only, not tried on a real tablet |
| Phase 5: wiring bench, repair jobs, diagnosis, blueprint, estimates, exploded view | Done in headless Chromium; needs teacher review; simplified models |
| Phase 6: Blockly 12.5.1, run, step, highlighting, loops, if/else, variables, operators, 2 sensors | Code done, interpreter unit tested; needs browser and tablet check; drives the saved robot design |
| Phase 7 (partial): Rapier physics drives land, water and air missions with the saved design; 3D arena, speed, camera, current or wind | Unit tested in Node, not checked in a browser. Missing: mountains, underwater; new environments are simple grid models; per-category behavior |
| Phase 8 (partial): 11 missions with objectives, hints, success criteria, feedback | Needs more missions and tutorials; teacher review |
| Phase 9 (partial): save, open, duplicate, delete, report, export in IndexedDB | No images, gallery or cloud sync |
| Phase 10 (partial): custom land challenges, lesson plan, worksheet, rubric, per-device progress | Not linked into Teacher Toolkit; no class-wide progress, assessments or exhibition |
| Phase 11 (partial): rule-based hints and feedback | No AI tutoring |
| Phase 12 (partial): low-graphics antialiasing off, add-block buttons, beep and flash, reduced motion in arena, 3 sandboxes | Other optimization and security review pending |
| Phase 13 | Not started: browser, device, accessibility, 500-user and pilot testing |
| Push to GitHub, deployment | Not done |
| 500 simultaneous users | Untested (Phase 13) |
