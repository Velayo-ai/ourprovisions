Reported: 2026-12-25 11:04 ET · dev 4aed311 · main a15a8b7 · re: post-push walks for dev 4aed311

## Post-push walks — dev 4aed311 · 2026-12-25 11:04 ET · 1 PASS, 0 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (1), against dev, one view (phone)** · build calm · target remote · aa850c1..4aed311 · 1 worker
Why: after the push: fixed forward on dev, never blocking
Quarantined (walkmap quarantine): household-events-walk:phone (post-push, still runs)
Covers 5 commits (aa850c1..4aed311): 4aed311, f7b2bc8, 8e033ba, e042c6f, 12d9f6a
Changed files (10): docs/specs/active/SPEC_events.md, src/harnessPolicy.test.js, src/lib/events.js, src/lib/events.test.js, tools/harness/README.md, tools/harness/local/calm-home.js, tools/harness/local/reset-state.js, tools/harness/nightly/nightly.sh, tools/harness/walkmap.json, tools/harness/walks/event-pill-grace-walk.js
Notes: docs/specs/active/SPEC_events.md: docs (Jest); src/harnessPolicy.test.js: tests (Jest); src/lib/events.test.js: tests (Jest); tools/harness/README.md: docs (Jest); tools/harness/local/calm-home.js: harness (Jest); tools/harness/local/reset-state.js: harness (Jest); tools/harness/nightly/nightly.sh: harness (Jest); tools/harness/walkmap.json: harness (Jest); tools/harness/walks/event-pill-grace-walk.js: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | household-events-walk | phone | usual | src/lib/events.js — Events (slices 1 and 2) |

- dev serves 4aed311 (static/js/main.6b2cddc0.js)

**Ran 1 walks in 7.3 min on 1 worker — 1 PASS, 0 FAIL.** The whole run: 8.1 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| household-events-walk · phone | w1 · Harness A | usual | PASS (quarantined) | 119/119 PASS |  |  | 7.2 min |

In quarantine (walkmap.json): household-events-walk since 2026-12-22
