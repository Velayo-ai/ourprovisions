# Nightly harness run

**Last run: 2026-12-13 02:30 ET** · DESKTOP-G2T4FIC · dev 9bae067 · main 8387958 (main is never tested here: dev DB only)

## exp/one-add preview — skipped: 20005be was green on 2026-12-03 02:30

## dev 9bae067, built locally, Events (Ask + one add + Events on), both views — 8 PASS, 5 FAIL

**Tier: FULL SET** · build events · target local · no diff · 4 workers · Jest
Why: requested (--full: a promotion, the nightly run or "full set")

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | events-walk | phone | usual | the full set |
| 2 | events-walk | desktop | desktop | the full set |
| 3 | household-events-walk | phone | usual | the full set |
| 4 | household-events-walk | desktop | desktop | the full set |
| 5 | list-scroll | phone | usual | the full set |
| 6 | header-top | phone | usual | the full set |
| 7 | header-top | desktop | desktop | the full set |
| 8 | checkoff-jump | phone | usual | the full set |
| 9 | checkoff-jump | desktop | desktop | the full set |
| 10 | wagon | phone | usual | the full set |
| 11 | wagon | desktop | desktop | the full set |
| 12 | ask-offline | phone | usual | the full set |
| 13 | ask-offline | desktop | desktop | the full set |

**Jest on 9bae067:** events off PASS (Test Suites: 97 passed, 97 total · Tests:       1619 passed, 1619 total) · events on PASS (Test Suites: 97 passed, 97 total · Tests:       1619 passed, 1619 total)

**Ran 13 walks in 8.8 min on 4 workers (their summed walk time 23.0 min) — 8 PASS, 5 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| events-walk · phone | w4 · Harness D | usual | FAIL | 0/1 FAIL |  |  | 0.4 min |
| events-walk · desktop | w4 · Harness D | desktop | FAIL | 0/1 FAIL |  |  | 0.3 min |
| household-events-walk · phone | w1 · Harness A | usual | FAIL | 0/1 FAIL |  |  | 0.4 min |
| household-events-walk · desktop | w1 · Harness A | desktop | FAIL | 0/1 FAIL |  |  | 0.3 min |
| list-scroll · phone | w3 · Harness C | usual | PASS | 10/10 ALL PASS |  |  | 1.5 min |
| header-top · phone | w2 · Harness B | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w4 · Harness D | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w1 · Harness A | usual | PASS | 15/15 ALL PASS |  |  | 3.9 min |
| checkoff-jump · desktop | w4 · Harness D | desktop | PASS | 15/15 ALL PASS |  |  | 3.9 min |
| wagon · phone | w1 · Harness A | usual | FAIL | 3 FAILED |  | ok | 1.6 min |
| wagon · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · phone | w2 · Harness B | usual | PASS | 31/31 PASS |  | ok | 3.7 min |
| ask-offline · desktop | w3 · Harness C | desktop | PASS | 31/31 PASS |  | ok | 3.7 min |

Waits with no baseline for local events (not judged for speed; `--baseline`): wagon:phone .ask-finale, wagon:desktop .ask-finale, ask-offline:phone L201, ask-offline:phone L377, ask-offline:desktop L201, ask-offline:desktop L377

**Final read-back (a reset per house):**

- w1 · 07:38:45 reset: PASS  Harness A bed555d7… at localhost:3005 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w2 · 07:38:54 reset: PASS  Harness B c5efe7a7… at localhost:3005 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w3 · 07:39:05 reset: PASS  Harness C 8a80f811… at localhost:3005 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 07:39:17 reset: PASS  Harness D 83258dab… at localhost:3005 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho

## dev 9bae067, built locally, One add (Ask + one add on), both views — 19 PASS, 23 FAIL

**Tier: FULL SET** · build one-add · target local · no diff · 4 workers · Jest
Why: requested (--full: a promotion, the nightly run or "full set")

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | rail-desktop | — | desktop | the full set |
| 2 | rail-swipe | — | usual | the full set |
| 3 | view-filter | — | usual | the full set |
| 4 | home-card | — | usual | the full set |
| 5 | landscape-tip | phone | usual | the full set |
| 6 | landscape-tip | desktop | desktop | the full set |
| 7 | search-rank | — | usual | the full set |
| 8 | return-add | — | usual | the full set |
| 9 | meal-auto-add | — | usual | the full set |
| 10 | feeder-rail | — | desktop | the full set |
| 11 | done-count | — | usual | the full set |
| 12 | week-card | — | usual | the full set |
| 13 | new-meal | — | usual | the full set |
| 14 | meal-sections | — | usual | the full set |
| 15 | rail-rule | — | usual | the full set |
| 16 | results-titles | — | usual | the full set |
| 17 | one-add | — | usual | the full set |
| 18 | toasts | — | usual | the full set |
| 19 | others | — | usual | the full set |
| 20 | wagon | phone | usual | the full set |
| 21 | ask-offline | phone | usual | the full set |
| 22 | sync-order | — | usual | the full set |
| 23 | shop-burst | phone | usual | the full set |
| 24 | undo-loop | phone | usual | the full set |
| 25 | idle-tap | — | usual | the full set |
| 26 | cold-shop | — | usual | the full set |
| 27 | picker-frame | phone | usual | the full set |
| 28 | sheet-frame | phone | usual | the full set |
| 29 | list-scroll | phone | usual | the full set |
| 30 | wagon | desktop | desktop | the full set |
| 31 | ask-offline | desktop | desktop | the full set |
| 32 | shop-burst | desktop | desktop | the full set |
| 33 | undo-loop | desktop | desktop | the full set |
| 34 | picker-frame | desktop | desktop | the full set |
| 35 | sheet-frame | desktop | desktop | the full set |
| 36 | polish | phone | usual | the full set |
| 37 | polish | desktop | desktop | the full set |
| 38 | meal-confirm-timing | — | usual | the full set |
| 39 | header-top | phone | usual | the full set |
| 40 | header-top | desktop | desktop | the full set |
| 41 | checkoff-jump | phone | usual | the full set |
| 42 | checkoff-jump | desktop | desktop | the full set |

**Jest on 9bae067:** one add off PASS (Test Suites: 97 passed, 97 total · Tests:       1619 passed, 1619 total) · one add on PASS (Test Suites: 97 passed, 97 total · Tests:       1619 passed, 1619 total)

**Ran 42 walks in 19.7 min on 4 workers (their summed walk time 65.2 min) — 19 PASS, 23 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| rail-desktop | w3 · Harness C | desktop | FAIL | 0/2 FAIL |  | ok | 0.7 min |
| rail-swipe | w4 · Harness D | usual | FAIL | 0/2 FAIL |  | ok | 0.8 min |
| view-filter | w4 · Harness D | usual | FAIL | 1/2 FAIL |  | ok | 0.4 min |
| home-card | w2 · Harness B | usual | FAIL |  |  | ok | 0.5 min |
| landscape-tip · phone | w2 · Harness B | usual | FAIL | 4/12 FAIL |  |  | 0.9 min |
| landscape-tip · desktop | w3 · Harness C | desktop | PASS | 3/3 ALL PASS |  |  | 0.4 min |
| search-rank | w4 · Harness D | usual | FAIL | 3/11 FAIL |  | ok | 0.7 min |
| return-add | w2 · Harness B | usual | FAIL | 3/13 FAIL |  | ok | 0.4 min |
| meal-auto-add | w1 · Harness A | usual | FAIL | 1/2 FAIL |  |  | 0.6 min |
| feeder-rail | w2 · Harness B | desktop | FAIL |  |  | ok | 0.6 min |
| done-count | w3 · Harness C | usual | FAIL |  |  | ok | 1.6 min |
| week-card | w4 · Harness D | usual | FAIL | 1/2 FAIL |  |  | 0.5 min |
| new-meal | w3 · Harness C | usual | FAIL | 1/2 FAIL |  |  | 0.5 min |
| meal-sections | w3 · Harness C | usual | FAIL | 0/1 FAIL |  |  | 0.6 min |
| rail-rule | w2 · Harness B | usual | FAIL | 2/10 FAIL |  | ok | 0.8 min |
| results-titles | w4 · Harness D | usual | FAIL |  |  |  | 0.3 min |
| one-add | w4 · Harness D | usual | FAIL |  |  |  | 0.5 min |
| toasts | w3 · Harness C | usual | FAIL | 3/9 FAIL |  | ok | 0.7 min |
| others | w1 · Harness A | usual | FAIL | 1/2 FAIL |  |  | 15.2 min |
| wagon · phone | w4 · Harness D | usual | FAIL | 3 FAILED |  | ok | 1.6 min |
| ask-offline · phone | w2 · Harness B | usual | PASS | 31/31 PASS |  | ok | 3.6 min |
| sync-order | w4 · Harness D | usual | FAIL | 0/1 FAIL |  |  | 0.3 min |
| shop-burst · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 2.5 min |
| idle-tap | w2 · Harness B | usual | PASS | 5/5 ALL PASS |  | ok | 0.8 min |
| cold-shop | w4 · Harness D | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| picker-frame · phone | w2 · Harness B | usual | PASS | 8/8 ALL PASS |  | ok | 0.3 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | 47/47 ALL PASS |  | ok | 2.9 min |
| list-scroll · phone | w3 · Harness C | usual | PASS | 10/10 ALL PASS |  |  | 1.6 min |
| wagon · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 1.4 min |
| ask-offline · desktop | w3 · Harness C | desktop | PASS | 31/31 PASS |  | ok | 3.6 min |
| shop-burst · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 2.4 min |
| picker-frame · desktop | w2 · Harness B | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| sheet-frame · desktop | w4 · Harness D | desktop | PASS | 64/64 ALL PASS |  | ok | 4.2 min |
| polish · phone | w3 · Harness C | usual | FAIL | 0/1 FAIL |  |  | 0.3 min |
| polish · desktop | w3 · Harness C | desktop | FAIL | 0/1 FAIL |  |  | 0.3 min |
| meal-confirm-timing | w1 · Harness A | usual | FAIL | 0/1 FAIL |  |  | 0.8 min |
| header-top · phone | w3 · Harness C | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w2 · Harness B | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w3 · Harness C | usual | PASS | 15/15 ALL PASS |  |  | 3.7 min |
| checkoff-jump · desktop | w2 · Harness B | desktop | PASS | 15/15 ALL PASS |  |  | 3.7 min |

Waits with no baseline for local one-add (not judged for speed; `--baseline`): rail-desktop:desktop .item-picker.open, rail-swipe:phone .item-picker.open, view-filter:phone .item-picker.open, home-card:phone .item-picker.open, search-rank:phone .item-picker.open, return-add:phone .item-picker.open, feeder-rail:desktop .item-picker.open, done-count:phone .item-picker.open, rail-rule:phone .item-picker.open, toasts:phone .item-picker.open, toasts:phone feeder rows, wagon:phone .ask-finale, ask-offline:phone L201, ask-offline:phone L377, shop-burst:phone L77 server has the top-up, undo-loop:phone L77 server has the top-up, idle-tap:phone .item-picker.open, picker-frame:phone .item-picker.open, sheet-frame:phone .rv-edit, wagon:desktop .ask-finale, ask-offline:desktop L201, ask-offline:desktop L377, shop-burst:desktop L77 server has the top-up, undo-loop:desktop L77 server has the top-up, picker-frame:desktop .item-picker.open, sheet-frame:desktop .rv-edit

**Final read-back (a reset per house):**

- w1 · 07:58:59 reset: PASS  Harness A bed555d7… at localhost:3005 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w2 · 07:59:09 reset: PASS  Harness B c5efe7a7… at localhost:3005 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w3 · 07:59:19 reset: PASS  Harness C 8a80f811… at localhost:3005 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 07:59:29 reset: PASS  Harness D 83258dab… at localhost:3005 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho

## dev 9bae067, built locally, one add OFF — 29 PASS, 1 FAIL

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

**Jest on 9bae067:** Ask off PASS (Test Suites: 97 passed, 97 total · Tests:       1619 passed, 1619 total) · Ask on PASS (Test Suites: 97 passed, 97 total · Tests:       1619 passed, 1619 total)

**Ran 30 walks in 15.7 min on 4 workers (their summed walk time 52.8 min) — 29 PASS, 1 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| one-list-walk | w4 · Harness D | usual | PASS | 80/80 PASS |  | ok | 2.6 min |
| picker-frame · phone | w4 · Harness D | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| cold-shop | w3 · Harness C | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| idle-tap | w4 · Harness D | usual | PASS | 5/5 ALL PASS |  | ok | 0.8 min |
| wagon · phone | w2 · Harness B | usual | FAIL | 3 FAILED |  | ok | 1.6 min |
| ask-offline · phone | w1 · Harness A | usual | PASS | 31/31 PASS |  | ok | 3.7 min |
| shop-burst · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 2.4 min |
| offline-walk | w3 · Harness C | usual | PASS | 60/60 PASS |  | ok | 3.6 min |
| see-walk | w2 · Harness B | usual | PASS | ALL PASS |  |  | 1.6 min |
| qty-burst | w3 · Harness C | usual | PASS | ALL PASS: 20 bursts |  |  | 1.4 min |
| qty-race | w1 · Harness A | usual | PASS | ALL PASS: 0 losses in 80 rounds |  |  | 0.6 min |
| version-walk | w4 · Harness D | usual | PASS | 20/20 PASS |  | ok | 0.7 min |
| app-wide | w3 · Harness C | usual | PASS | DONE 27/27 passed |  | ok | 1.3 min |
| empty-state | w1 · Harness A | usual | PASS | DONE 7/7 passed |  |  | 0.3 min |
| rotation | w1 · Harness A | usual | PASS | DONE 105/105 passed |  |  | 1.5 min |
| top-band | w4 · Harness D | usual | PASS | DONE 19/19 passed |  |  | 1.2 min |
| verify-walk | w1 · Harness A | usual | PASS | DONE 48/48 passed |  |  | 1.2 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | 47/47 ALL PASS |  | ok | 2.9 min |
| list-scroll · phone | w1 · Harness A | usual | PASS | 10/10 ALL PASS |  |  | 1.5 min |
| picker-frame · desktop | w4 · Harness D | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| wagon · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w2 · Harness B | desktop | PASS | 31/31 PASS |  | ok | 3.6 min |
| shop-burst · desktop | w1 · Harness A | desktop | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 2.4 min |
| sheet-frame · desktop | w3 · Harness C | desktop | PASS | 64/64 ALL PASS |  | ok | 4.2 min |
| header-top · phone | w3 · Harness C | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w4 · Harness D | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  |  | 3.8 min |
| checkoff-jump · desktop | w1 · Harness A | desktop | PASS | 15/15 ALL PASS |  |  | 3.7 min |

Waits with no baseline for local flag-off (not judged for speed; `--baseline`): one-list-walk:phone L267, one-list-walk:phone L277, one-list-walk:phone L287, one-list-walk:phone L297, one-list-walk:phone L318, one-list-walk:phone L336, one-list-walk:phone L338, one-list-walk:phone L375, one-list-walk:phone L388, one-list-walk:phone L403, one-list-walk:phone L493, shop-burst:phone L77 server has the top-up, undo-loop:phone L77 server has the top-up, offline-walk:phone L306, offline-walk:phone L346, offline-walk:phone L375, offline-walk:phone L434, offline-walk:phone L477, version-walk:phone .ask-run, version-walk:phone L91 notice shows, version-walk:phone L93 notice hides, version-walk:phone L95 notice shows, version-walk:phone L100 notice hides, version-walk:phone L120 notice shows, app-wide:phone L75 sideways add on the List, shop-burst:desktop L77 server has the top-up, undo-loop:desktop L77 server has the top-up

**Final read-back (a reset per house):**

- w1 · 08:15:10 reset: PASS  Harness A bed555d7… at localhost:3005 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w2 · 08:15:19 reset: PASS  Harness B c5efe7a7… at localhost:3005 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lan
- w3 · 08:15:28 reset: PASS  Harness C 8a80f811… at localhost:3005 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 08:15:37 reset: PASS  Harness D 83258dab… at localhost:3005 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lan

_Skip rule: a head green on its last nightly is skipped, but every target runs at least weekly. Logs: /c/users/mr_dh/op-nightly/tools/harness/out/nightly on DESKTOP-G2T4FIC._
