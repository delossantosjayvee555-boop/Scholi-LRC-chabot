# Scholi 4.9.0: read-aloud voices and the Groq free-tier pool

Not tested on real phones, and not tested against the live Groq service: the build environment has neither. Everything was tested with fake speech engines and a fake Groq server (27 new tests). Section 6 lists what to try first.

## 1. Read aloud

One engine now serves every page (`public/scholi-voice.js`), replacing three separate implementations (homepage chat, the shared brand layer used by the Teacher Toolkit/Privacy/Curriculum pages, and Study Studio's audio review).

| Choice | What it does |
|---|---|
| **Natural voice** (default) | Slightly slower (0.96), longer pauses at paragraph ends, a slight lift on questions. Prefers neural/enhanced voices. |
| **Neutral voice** | Steady speed (1.0), even short pauses, no emphasis, pitch 1.0. |
| **Child-like voice** | Higher pitch (1.45), slower (0.93), longer pauses. Picks a child voice if the device has one (for example "Ana"), else a soft female voice, then raises the pitch. The homepage starts in this style when the study level is "primary". |
| Speed | Slow, Relaxed, Normal, Fast. Choice is remembered on that device only (localStorage). |

Works on: Chrome, Edge, Safari (macOS, iPhone, iPad), Firefox, Samsung Internet, Android Chrome, and desktop browsers on Windows/macOS/Linux, using each device's built-in speech. No key, no server, nothing uploaded by Scholi.

Device problems it works around: voices that load late; iOS Safari requiring speech to start inside the tap (the first sentence is spoken synchronously, never after waiting); Chrome stopping long text after about 15 seconds (reads sentence by sentence); Chrome dropping a sentence mid-read (utterances are kept referenced); unreliable pause on Android (Pause stops and Resume continues from the same sentence); an unusable chosen voice (falls back once to the device default); text with markdown, tables, links, emoji or in-text citations (cleaned before reading); Filipino text (uses a Filipino voice when installed, otherwise reads with the English voice and says so).

Honest limits:
- **Some devices ignore pitch.** The child-like style then sounds like a normal voice at a slower speed. The status line tells the user, and a softer voice can be chosen in the device's speech settings. A guaranteed child voice needs recorded or server-generated audio, which this build does not include.
- **Privacy:** only voices stored on the device are chosen. If the device has none for the language, the system default voice is used and the page says so. Network voices are used only if the setting `allowOnline` is turned on (there is no switch in the page yet).
- In-app browsers (Facebook, Messenger, Instagram, Line) often have no speech engine; the page then says to open Scholi in Chrome or Safari.
- On iPhones, if you hear nothing, check the volume and the silent switch; Scholi shows a hint after 4 seconds without sound.

## 2. Groq free-tier pool

`lib/groq-pool.mjs`, wired into `aiText()` so every AI feature (answers, deep research, writing, teacher tools, synthesis) uses it.

**Slots.** Every key × model is a slot with its own daily counters, minute window, cooldown and health. Defaults: six models (two large, two medium, two small); change them with `GROQ_MODELS`.

**Regulation.**
- Spread: each request goes to the slot with the most allowance left, so no allowance is drained first.
- Size routing: short/light jobs (≤700 tokens, such as suggestions) go to small models; answers go to large and medium models first.
- Reserve: background jobs may not use the last 15 % of an allowance; student questions may (`GROQ_RESERVE`).
- Budget factor: only 80 % of each daily allowance is planned for (`GROQ_BUDGET_FACTOR`).
- Minute guard: a slot is skipped before it would exceed its per-minute requests or tokens.
- Output cap: 700 tokens for light jobs, 3,900 for answers.
- Cache: identical requests within 5 minutes are answered without spending allowance (`GROQ_CACHE_SEC`, 0 = off).
- Optional hard cap per day across the pool (`GROQ_DAILY_REQUEST_CAP`).

**Exhaustion and failure handling.**
- A daily-limit 429 parks that slot until the time Groq says (or UTC midnight). A per-minute 429 cools it briefly. The same request continues on another slot (up to five tries).
- A rejected key (401/403) is parked for an hour for all its models; a retired model (404/decommissioned) is dropped for all keys for six hours.
- Timeouts, empty answers and server errors back off exponentially for that slot only.
- The provider's own headers are used: no requests remaining parks the slot.
- When nothing is left, the pool throws a 429 with `retryAfterMs`. The provider order then continues: **Groq → NVIDIA (free endpoint) → OpenCheap → OpenAI (only with `SCHOLI_AI_FALLBACK=on`) → Scholi's local no-AI answers**. `SCHOLI_PAID_EMERGENCY=off` keeps OpenCheap/OpenAI out. After a failure, Scholi stops waiting on AI for the time the pool reports (up to 5 minutes), so students are not kept waiting.
- With Groq not configured, routing is exactly as before (including your NVIDIA rules and tests).

**Management.** `/ai-usage.html` (librarian PIN, same ADMIN_PIN as the other admin pages): provider order, per-slot bars, requests/tokens against budget, state (ready, cooling, exhausted, key problem, reserve only), last problem, totals. No key material is ever returned. Connect Upstash/Vercel KV Redis (already supported elsewhere in Scholi) to share counters across server instances; without it counters are per instance and the provider's 429s still protect you.

**Important facts about "separate daily allowances".**
- Groq's limits are per **organization** and per **model**. Several keys from one Groq organization share the same allowance. Separate allowances need keys from separate Groq accounts/organizations. Check each account's terms and use accounts that belong to you or your school.
- The default numbers (requests/tokens per day and minute) are free-tier values as remembered when this was written, **not verified**; Groq changes them and its model list. Run `node scripts/check-groq.mjs --ping` and adjust `GROQ_MODELS`.
- A per-minute limit that is very low on large models can reject long prompts; the pool then tries a smaller or larger slot.

### Setup
1. In Vercel → Settings → Environment Variables add `GROQ_API_KEYS` (comma separated). Optionally `GROQ_KEY_LABELS`. Redeploy.
2. Open `/ai-usage.html`, enter the librarian PIN, check that every key shows its models as ready.
3. Run `GROQ_API_KEYS=... node scripts/check-groq.mjs --ping` once from any computer to confirm the models exist.

## 3. Repository state found on `main` (11 Dec 2026)
Your GitHub web uploads turned three dotfiles into visible names and left stray copies. Fixed in this zip and by `scripts/apply-cleanup-4.8.0.sh`:
- `download` is `.vercelignore`, `download (1)` is `.gitignore`, `env.example` is `.env.example`. **The GitHub uploader and some zip viewers hide or drop files whose names start with a dot.** Use `_dotfiles/vercelignore.txt`, `_dotfiles/gitignore.txt`, `_dotfiles/env.example.txt`: open the real file on GitHub (Add file → Create new file, name it `.vercelignore` etc.), paste the text, commit.
- Twelve files in `lib/search/` (`adapters`, `distributed-cache`, `filipiniana`, `hybrid-ranking`, `metadata-harvest`, `normalize`, `provider-resilience`, `public-cache`, `registry`, `rtk-api`, `toolkit`, and `lib/search/lib/research/open-concept.mjs`) are byte-identical copies of `lib/research/*` and are imported by nothing; the script removes them.
- `api/backup.test.mjs` is still in `api/` and would deploy as a serverless function; the 14 `public/*.test.mjs` copies and `public/placeholder.txt` are still there. Removed by the script.
- `tests/nvidia-provider.test.mjs` and your NVIDIA routing were kept and still pass.

## 4. Tests
610 pass (568 before: 571 on main minus duplicates plus new). New: `scholi-voice` (12), `groq-pool` (17), `ai-fallback` (6, including the NVIDIA order and the exhausted-Groq → emergency-provider chain).

## 5. What I did not change
Image generation, the legacy 11 MB bundle, and the answer pipeline itself. No voice or Groq setting is stored in the repo; keys live only in Vercel.

## 6. Try these first
1. On an iPhone, an Android phone and a laptop: ask a question, tap **Read aloud**, try the three voices and the speed. Tell me which devices ignore pitch.
2. `GROQ_API_KEYS=... node scripts/check-groq.mjs --ping`
3. Add keys in Vercel, redeploy, ask ten questions, open `/ai-usage.html`.
4. Temporarily set `GROQ_MODELS=llama-3.1-8b-instant:small:3:5000` to watch exhaustion and the emergency fallback happen quickly, then remove it.
