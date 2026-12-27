# Robotics Lab test branch

Base commit 9db5cb2 in Scholi-LRC-chabot. Tests ran locally. No production deployment or hosted database migration was performed.

## Results

- The initial integration exposed a missing Read Studio gateway route. The separate restoration commit puts the existing account and school-unlock code in the expected module directory and preserves chapter lookup. All nine targeted startup, account and school unlock tests passed.
- After integration fixes the full suite passed 1,046 tests. After Phase 12 it passed 1,051 tests with zero skipped. After the validation fixes, all 1,052 tests passed with zero skipped. The build succeeded. Phase 13 adds documentation and standalone checks.
- Chromium at 1280 and 390 CSS pixels and WebKit at 1024 visited Lab, Construct, Workbench, Program, Simulate, Missions and Teacher. A nested program used a variable, loop and branch to finish First steps. The checks saved the robot, checked teacher progress and downloaded both lesson documents. Phone touch input was emulated. Firefox ESR 153.5.1 passed all seven screens and both teacher downloads using Selenium. This isolated Linux test disabled Firefox content and media decoder sandboxing for local testing only. Normal school browser settings still require verification.
- Run scripts/robotics-browser.py with Python Playwright after serving public on port 8123. BROWSER selects the engine and BROWSER_PATH optionally selects its executable. WebKit passed at 1024 pixels and at 390 pixels with emulated touch. Use scripts/robotics-firefox.py with Selenium for Firefox. Chromium used the two defaults.
- All 18 mission choices opened for grade 6. Automated solution tests cover scored missions. Grade thresholds are instructional choices. The mountain and underwater environments use simplified forces on a grid, with energy costs based on drive and part distribution. There is no rollover or free depth control.
- axe-core reported no violations across the seven default screens under the WCAG 2.0 and 2.1 A and AA rule tags. This does not establish full accessibility or screen reader support.
- PGlite ran the gallery migration with two students, one teacher and an unrelated teacher. A separate browser check used simulated account and gallery responses for a teacher rubric download and sign-out. Tutor tests used a simulated provider and forced fallback. No live cloud integration was verified.
- The local static load exercise ran 500 concurrent visitor scripts, ten requests each. All 5,000 responses succeeded. Median completion was 6.15 seconds and the 95th percentile was 9.153 seconds. The test shared CPU with other checks. This is not a production capacity measurement.

## Follow-up checks

Two browser runs each used four synthetic accounts across two classrooms with local Supabase Auth, Mailpit, PostgREST and PostgreSQL 16. Sign-in codes, private submission, publication, classmate copying, hiding, sign-out and isolation from a second teacher passed. No external email was sent. The gateway returned a local hint without a configured provider.

The shared request limit previously exhausted after 48 sequential requests. The regression test now passes 120 gallery and tutor requests. The account handlers also release capacity. The delayed-response test in scripts/robotics-signout.py verified that private gallery data stays cleared after sign-out.

## Remaining validation

Complete the supervised pilot in TEACHER.md with a real class, school-approved accounts and physical devices. Verify sign-in, teacher moderation, cloud retrieval and AI behavior against a designated staging environment before rollout. The local assessment export is separate from class submission counts. No per-student cloud gradebook or live mission telemetry was tested.
