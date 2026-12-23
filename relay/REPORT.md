Reported: 2026-12-23 14:21 ET · dev 1b7ee9d · main e5a98c8 · re: post-push walks for dev 1b7ee9d

## Post-push walks — dev 1b7ee9d · 2026-12-23 14:21 ET · 2 PASS, 0 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (2), against dev, both views** · build events · target remote · 567db76..1b7ee9d · 4 workers
Why: after the push: fixed forward on dev, never blocking
Quarantined (walkmap quarantine): household-events-walk:phone (post-push, still runs), household-events-walk:desktop (post-push, still runs)
Mapped on other builds (the nightly covers them): --build one-add: sync-order, home-card · --build calm: calm-home, calm-front-door
Covers 2 commits (567db76..1b7ee9d): 1b7ee9d, a328e20
Changed files (8): docs/specs/active/SPEC_home_calm.md, docs/specs/active/SPEC_trip_records.md, src/App.js, src/HomeCalm.test.js, src/lib/homeCalm.js, src/lib/homeCalm.test.js, tools/harness/local/calm-front-door.js, tools/harness/walks/household-events-walk.js
Notes: docs/specs/active/SPEC_home_calm.md: docs (Jest); docs/specs/active/SPEC_trip_records.md: docs (Jest); src/App.js:92 imports only; src/App.js: 6 hunk(s) by line rules; src/HomeCalm.test.js: tests (Jest); src/lib/homeCalm.test.js: tests (Jest); tools/harness/local/calm-front-door.js: harness (Jest); tools/harness/walks/household-events-walk.js: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | household-events-walk | phone | usual | src/App.js:1980 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14) |
| 2 | household-events-walk | desktop | desktop | src/App.js:1980 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14) |

- dev serves 1b7ee9d (static/js/main.066093ce.js)

**Ran 2 walks in 26.8 min on 4 workers (their summed walk time 25.6 min) — 2 PASS, 0 FAIL.** The whole run: 27.7 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| household-events-walk · phone | w1 · Harness A | usual | FAIL (quarantined) | 1/2 FAIL |  |  | 18.5 min |
| household-events-walk · desktop | w1 · Harness A | desktop | PASS (quarantined) | 119/119 PASS |  |  | 7.1 min |

**Final read-back (a reset per house):**

- w1 · 19:20:26 reset: PASS  Harness A bed555d7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w2 · 19:20:39 reset: PASS  Harness B c5efe7a7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w3 · 19:20:52 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w4 · 19:21:03 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38

In quarantine (walkmap.json): household-events-walk since 2026-12-22
