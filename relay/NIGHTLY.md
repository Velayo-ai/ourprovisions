# Nightly harness run

**Last run: 2026-12-10 02:30 ET** · DESKTOP-G2T4FIC · dev a9b2b96 · main 79a8701 (main is never tested here: dev DB only)

## exp/one-add preview — skipped: 20005be was green on 2026-12-03 02:30

## dev a9b2b96, built locally, one add OFF — 30 PASS, 0 FAIL

**Tier: FULL SET** · build flag-off · target local · no diff · 4 workers · Jest
Why: requested (--full: a promotion, the nightly run or "full set")

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | one-list-walk | — | usual | the full set |
| 2 | picker-frame | phone | usual | the full set |
| 3 | cold-shop | — | usual | the full set |
| 4 | idle-tap | — | usual | the full set |
| 5 | wagon | phone | usual | the full set |
| 6 | ask-offline | phone | usual | the full set |
| 7 | shop-burst | phone | usual | the full set |
| 8 | undo-loop | phone | usual | the full set |
| 9 | offline-walk | — | usual | the full set |
| 10 | see-walk | — | usual | the full set |
| 11 | qty-burst | — | usual | the full set |
| 12 | qty-race | — | usual | the full set |
| 13 | version-walk | — | usual | the full set |
| 14 | app-wide | — | usual | the full set |
| 15 | empty-state | — | usual | the full set |
| 16 | rotation | — | usual | the full set |
| 17 | top-band | — | usual | the full set |
| 18 | verify-walk | — | usual | the full set |
| 19 | sheet-frame | phone | usual | the full set |
| 20 | list-scroll | phone | usual | the full set |
| 21 | picker-frame | desktop | desktop | the full set |
| 22 | wagon | desktop | desktop | the full set |
| 23 | ask-offline | desktop | desktop | the full set |
| 24 | shop-burst | desktop | desktop | the full set |
| 25 | undo-loop | desktop | desktop | the full set |
| 26 | sheet-frame | desktop | desktop | the full set |
| 27 | header-top | phone | usual | the full set |
| 28 | header-top | desktop | desktop | the full set |
| 29 | checkoff-jump | phone | usual | the full set |
| 30 | checkoff-jump | desktop | desktop | the full set |

**Jest on a9b2b96:** Ask off PASS (Test Suites: 97 passed, 97 total · Tests:       1595 passed, 1595 total) · Ask on PASS (Test Suites: 97 passed, 97 total · Tests:       1595 passed, 1595 total)

**Ran 30 walks in 17.5 min on 4 workers (their summed walk time 59.0 min) — 30 PASS, 0 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| one-list-walk | w4 · Harness D | usual | PASS | 80/80 PASS |  | ok | 3.5 min |
| picker-frame · phone | w1 · Harness A | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| cold-shop | w1 · Harness A | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| idle-tap | w1 · Harness A | usual | PASS | 5/5 ALL PASS |  | ok | 0.8 min |
| wagon · phone | w1 · Harness A | usual | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · phone | w1 · Harness A | usual | PASS | 31/31 PASS |  | ok | 4.4 min |
| shop-burst · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 2.4 min |
| offline-walk | w3 · Harness C | usual | PASS | 60/60 PASS |  | ok | 4.3 min |
| see-walk | w3 · Harness C | usual | PASS | ALL PASS |  |  | 1.6 min |
| qty-burst | w4 · Harness D | usual | PASS | ALL PASS: 20 bursts |  |  | 1.4 min |
| qty-race | w4 · Harness D | usual | PASS | ALL PASS: 0 losses in 80 rounds |  |  | 0.6 min |
| version-walk | w1 · Harness A | usual | PASS | 20/20 PASS |  | ok | 0.7 min |
| app-wide | w3 · Harness C | usual | PASS | DONE 27/27 passed |  | ok | 1.3 min |
| empty-state | w2 · Harness B | usual | PASS | DONE 7/7 passed |  |  | 0.3 min |
| rotation | w2 · Harness B | usual | PASS | DONE 105/105 passed |  |  | 1.5 min |
| top-band | w1 · Harness A | usual | PASS | DONE 19/19 passed |  |  | 1.2 min |
| verify-walk | w2 · Harness B | usual | PASS | DONE 48/48 passed |  |  | 1.2 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | 47/47 ALL PASS |  | ok | 2.9 min |
| list-scroll · phone | w2 · Harness B | usual | PASS | 10/10 ALL PASS |  |  | 2.1 min |
| picker-frame · desktop | w2 · Harness B | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| wagon · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 1.9 min |
| ask-offline · desktop | w2 · Harness B | desktop | PASS | 31/31 PASS |  | ok | 4.3 min |
| shop-burst · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 3 min |
| sheet-frame · desktop | w2 · Harness B | desktop | PASS | 64/64 ALL PASS |  | ok | 4.2 min |
| header-top · phone | w4 · Harness D | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w1 · Harness A | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w3 · Harness C | usual | PASS | 15/15 ALL PASS |  |  | 4.3 min |
| checkoff-jump · desktop | w1 · Harness A | desktop | PASS | 15/15 ALL PASS |  |  | 4.7 min |

Waits with no baseline for local flag-off (not judged for speed; `--baseline`): one-list-walk:phone L267, one-list-walk:phone L277, one-list-walk:phone L287, one-list-walk:phone L297, one-list-walk:phone L318, one-list-walk:phone L336, one-list-walk:phone L338, one-list-walk:phone L375, one-list-walk:phone L388, one-list-walk:phone L403, one-list-walk:phone L493, shop-burst:phone L77 server has the top-up, undo-loop:phone L77 server has the top-up, offline-walk:phone L306, offline-walk:phone L346, offline-walk:phone L375, offline-walk:phone L434, offline-walk:phone L477, version-walk:phone .ask-run, version-walk:phone L91 notice shows, version-walk:phone L93 notice hides, version-walk:phone L95 notice shows, version-walk:phone L100 notice hides, version-walk:phone L120 notice shows, app-wide:phone L75 sideways add on the List, shop-burst:desktop L77 server has the top-up, undo-loop:desktop L77 server has the top-up

**Final read-back (a reset per house):**

- w1 · 07:49:30 reset: PASS  Harness A bed555d7… at localhost:3005 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w2 · 07:49:39 reset: PASS  Harness B c5efe7a7… at localhost:3005 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w3 · 07:49:48 reset: PASS  Harness C 8a80f811… at localhost:3005 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 07:49:57 reset: PASS  Harness D 83258dab… at localhost:3005 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_off

_Skip rule: a head green on its last nightly is skipped, but every target runs at least weekly. Logs: /c/users/mr_dh/op-nightly/tools/harness/out/nightly on DESKTOP-G2T4FIC._
