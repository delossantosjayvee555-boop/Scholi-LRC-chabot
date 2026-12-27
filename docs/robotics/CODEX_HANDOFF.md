# Robotics Lab: handoff to Codex (27 Dec 2026)

State: code and Node unit tests only. No screen has been opened in a browser. Not pushed, not deployed.

## Start here
1. Copy onto a test branch of the full repo. Run `npm install`, `npm test`, `npm run build`. The full build and the 1014-test baseline were not run (scripts/build-library.mjs and others are not in this zip).
2. Open /robotics-lab.html on a preview deploy. Check Construct, Program (Blockly, Rapier, Three.js), Missions, Teacher. If Rapier fails, check CSP for `'wasm-unsafe-eval'`.
3. Commit in small steps; there is no git history for phases 6-13.

## Mandatory rules check
| Rule | Result |
|---|---|
| Phases in order, each validated | NOT MET: 6-12 built without browser validation |
| Progress report | Met: PHASE-1.md and this file |
| No rebuild; independent module | Met: under public/robotics/ |
| Preserve existing features/config | Unverified: changed package.json, lock file, build-public.mjs; full tests not run. No deploy config changed |
| Licensed libraries and assets | three MIT; blockly and rapier Apache-2.0; shapes are original. TODO: ship licence notices for blockly and rapier |
| No placeholders, dead buttons, fake results | Stale "later phases" text fixed. Buttons not click-tested |
| Honest physics | Simplified model: no tipping, instant turns, wheels and legs behave alike |
| Incremental commits and rollback | NOT MET for phases 6-13 |
| Tested in preview before production | NOT MET |

## Remaining
- 6: browser and touch check; keyboard use for loops, conditions, variables.
- 7: mountains, underwater, category-specific behaviour, balance and energy, Web Worker.
- 8: missions for every spec example, tutorials, per-grade filtering.
- 9: images, gallery with teacher visibility control, Supabase sync with row-level security.
- 10: Teacher Toolkit integration, class progress, assessments, exhibition, teacher access control.
- 11: optional AI tutor through existing api/gateway.mjs, with rule-based fallback.
- 12: low/medium/high graphics, accessibility audit, security review, lazy loading and caching.
- 13: device and browser tests, 500-user load test, pilot, teacher guide, student tutorial, maintenance notes.
