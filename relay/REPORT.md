Reported: 2026-12-26 14:48 ET · dev aed5598 · main f864c15 · re: post-push walks for dev aed5598

## Post-push walks — dev aed5598 · 2026-12-26 14:48 ET · 4 PASS, 0 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (4), against dev, one view (phone)** · build calm · target remote · 8e7577c..aed5598 · 4 workers
Why: after the push: fixed forward on dev, never blocking
Mapped on other builds (the nightly covers them): --build one-add: new-meal, meal-sections, polish:phone, meal-confirm-timing, sync-order, undo-loop:phone, return-add
Covers 2 commits (8e7577c..aed5598): aed5598, 222eed0
Changed files (3): src/App.js, tools/harness/walkmap.json, tools/harness/walks/event-adder-walk.js
Notes: src/App.js: 4 hunk(s) by line rules; tools/harness/walkmap.json: harness (Jest); tools/harness/walks/event-adder-walk.js: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | calm-home | — | usual | src/App.js:8880 → calm Home in App.js (SPEC_home_calm; exp/calm-home): its CSS and sections, the front door (calm landing, the hash mark, the 60-minute return), the wordmark looks, the list section’s states and last-trip read |
| 2 | swipe-undo | — | usual | src/App.js:16029 → swipe-to-remove: the toast, its Undo, the removal queue (SPEC_swipe_remove_undo) (by its context) |
| 3 | checkoff-jump | phone | usual | src/App.js:16029 → check-off / undo / the In cart tray (by its context) |
| 4 | ask-offline | phone | usual | src/App.js:16029 → Ask (by its context) |

- dev serves aed5598 (static/js/main.d65db6c3.js)

**Ran 4 walks in 8.0 min on 4 workers (their summed walk time 17.1 min) — 4 PASS, 0 FAIL.** The whole run: 8.8 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| calm-home | w2 · Harness B | usual | PASS | 79/79 ALL PASS |  |  | 6.8 min |
| swipe-undo | w1 · Harness A | usual | PASS | 60/60 ALL PASS |  |  | 2.5 min |
| checkoff-jump · phone | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  |  | 4 min |
| ask-offline · phone | w3 · Harness C | usual | PASS | 31/31 PASS |  | ok | 3.8 min |

Waits with no baseline for remote calm (not judged for speed; `--baseline`): ask-offline:phone .item-picker.open, ask-offline:phone L201, ask-offline:phone L377

**Final read-back (a reset per house):**

- w1 · 19:47:49 reset: PASS  Harness A bed555d7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
- w2 · 19:48:01 reset: PASS  Harness B c5efe7a7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
- w3 · 19:48:11 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
- w4 · 19:48:24 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wa
