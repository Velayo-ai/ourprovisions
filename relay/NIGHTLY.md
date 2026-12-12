# Nightly harness run

**Last run: 2026-12-12 02:30 ET** · DESKTOP-G2T4FIC · dev 8cfdb32 · main 79a8701 (main is never tested here: dev DB only)

## exp/one-add preview — skipped: 20005be was green on 2026-12-03 02:30

## dev 8cfdb32, built locally, Events (Ask + one add + Events on), both views — 5 PASS, 4 FAIL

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

**Jest on 8cfdb32:** events off PASS (Test Suites: 97 passed, 97 total · Tests:       1618 passed, 1618 total) · events on PASS (Test Suites: 97 passed, 97 total · Tests:       1618 passed, 1618 total)

**Ran 9 walks in 6.8 min on 4 workers (their summed walk time 13.1 min) — 5 PASS, 4 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| events-walk · phone | w2 · Harness B | usual | FAIL | 0/1 FAIL |  |  | 0.4 min |
| events-walk · desktop | w3 · Harness C | desktop | FAIL | 0/1 FAIL |  |  | 0.4 min |
| household-events-walk · phone | w1 · Harness A | usual | FAIL | 0/1 FAIL |  |  | 0.4 min |
| household-events-walk · desktop | w1 · Harness A | desktop | FAIL | 0/1 FAIL |  |  | 0.3 min |
| list-scroll · phone | w3 · Harness C | usual | PASS | 10/10 ALL PASS |  |  | 1.5 min |
| header-top · phone | w1 · Harness A | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w1 · Harness A | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  |  | 4 min |
| checkoff-jump · desktop | w2 · Harness B | desktop | PASS | 15/15 ALL PASS |  |  | 3.9 min |

**Final read-back (a reset per house):**

- w1 · 07:36:38 reset: PASS  Harness A bed555d7… at localhost:3005 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w2 · 07:36:49 reset: PASS  Harness B c5efe7a7… at localhost:3005 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w3 · 07:37:00 reset: PASS  Harness C 8a80f811… at localhost:3005 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 07:37:12 reset: PASS  Harness D 83258dab… at localhost:3005 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho

## dev 8cfdb32, built locally, One add (Ask + one add on), both views — 20 PASS, 22 FAIL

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

**Jest on 8cfdb32:** one add off PASS (Test Suites: 97 passed, 97 total · Tests:       1618 passed, 1618 total) · one add on PASS (Test Suites: 97 passed, 97 total · Tests:       1618 passed, 1618 total)

**Ran 42 walks in 19.8 min on 4 workers (their summed walk time 65.3 min) — 20 PASS, 22 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| rail-desktop | w4 · Harness D | desktop | FAIL | 0/2 FAIL |  | ok | 0.7 min |
| rail-swipe | w2 · Harness B | usual | FAIL | 0/2 FAIL |  | ok | 0.7 min |
| view-filter | w2 · Harness B | usual | FAIL | 1/2 FAIL |  | ok | 0.4 min |
| home-card | w4 · Harness D | usual | FAIL |  |  | ok | 0.5 min |
| landscape-tip · phone | w2 · Harness B | usual | FAIL | 4/12 FAIL |  |  | 0.9 min |
| landscape-tip · desktop | w4 · Harness D | desktop | PASS | 3/3 ALL PASS |  |  | 0.4 min |
| search-rank | w3 · Harness C | usual | FAIL | 3/11 FAIL |  | ok | 0.9 min |
| return-add | w3 · Harness C | usual | FAIL | 3/13 FAIL |  | ok | 0.4 min |
| meal-auto-add | w1 · Harness A | usual | FAIL | 1/2 FAIL |  |  | 0.6 min |
| feeder-rail | w3 · Harness C | desktop | FAIL |  |  | ok | 0.6 min |
| done-count | w4 · Harness D | usual | FAIL |  |  | ok | 1.6 min |
| week-card | w2 · Harness B | usual | FAIL | 1/2 FAIL |  |  | 0.5 min |
| new-meal | w4 · Harness D | usual | FAIL | 1/2 FAIL |  |  | 0.5 min |
| meal-sections | w1 · Harness A | usual | FAIL | 0/1 FAIL |  |  | 0.6 min |
| rail-rule | w3 · Harness C | usual | FAIL | 2/10 FAIL |  | ok | 0.8 min |
| results-titles | w2 · Harness B | usual | FAIL |  |  |  | 0.3 min |
| one-add | w3 · Harness C | usual | FAIL |  |  |  | 0.5 min |
| toasts | w4 · Harness D | usual | FAIL | 3/9 FAIL |  | ok | 0.7 min |
| others | w1 · Harness A | usual | FAIL | 1/2 FAIL |  |  | 15.2 min |
| wagon · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · phone | w2 · Harness B | usual | PASS | 31/31 PASS |  | ok | 3.6 min |
| sync-order | w4 · Harness D | usual | FAIL | 0/1 FAIL |  |  | 0.3 min |
| shop-burst · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 2.4 min |
| idle-tap | w2 · Harness B | usual | PASS | 5/5 ALL PASS |  | ok | 0.8 min |
| cold-shop | w2 · Harness B | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| picker-frame · phone | w3 · Harness C | usual | PASS | 8/8 ALL PASS |  | ok | 0.3 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | 47/47 ALL PASS |  | ok | 2.9 min |
| list-scroll · phone | w4 · Harness D | usual | PASS | 10/10 ALL PASS |  |  | 1.5 min |
| wagon · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w3 · Harness C | desktop | PASS | 31/31 PASS |  | ok | 3.6 min |
| shop-burst · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 2.4 min |
| picker-frame · desktop | w3 · Harness C | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| sheet-frame · desktop | w4 · Harness D | desktop | PASS | 64/64 ALL PASS |  | ok | 4.2 min |
| polish · phone | w4 · Harness D | usual | FAIL | 0/1 FAIL |  |  | 0.3 min |
| polish · desktop | w4 · Harness D | desktop | FAIL | 0/1 FAIL |  |  | 0.3 min |
| meal-confirm-timing | w1 · Harness A | usual | FAIL | 0/1 FAIL |  |  | 0.8 min |
| header-top · phone | w4 · Harness D | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w2 · Harness B | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  |  | 3.7 min |
| checkoff-jump · desktop | w3 · Harness C | desktop | PASS | 15/15 ALL PASS |  |  | 3.8 min |

Waits with no baseline for local one-add (not judged for speed; `--baseline`): rail-desktop:desktop .item-picker.open, rail-swipe:phone .item-picker.open, view-filter:phone .item-picker.open, home-card:phone .item-picker.open, search-rank:phone .item-picker.open, return-add:phone .item-picker.open, feeder-rail:desktop .item-picker.open, done-count:phone .item-picker.open, rail-rule:phone .item-picker.open, toasts:phone .item-picker.open, toasts:phone feeder rows, wagon:phone .ask-finale, ask-offline:phone L201, ask-offline:phone L377, shop-burst:phone L77 server has the top-up, undo-loop:phone L77 server has the top-up, idle-tap:phone .item-picker.open, picker-frame:phone .item-picker.open, sheet-frame:phone .rv-edit, wagon:desktop .ask-finale, ask-offline:desktop L201, ask-offline:desktop L377, shop-burst:desktop L77 server has the top-up, undo-loop:desktop L77 server has the top-up, picker-frame:desktop .item-picker.open, sheet-frame:desktop .rv-edit

**Final read-back (a reset per house):**

- w1 · 07:56:54 reset: PASS  Harness A bed555d7… at localhost:3005 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w2 · 07:57:04 reset: PASS  Harness B c5efe7a7… at localhost:3005 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w3 · 07:57:14 reset: PASS  Harness C 8a80f811… at localhost:3005 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 07:57:24 reset: PASS  Harness D 83258dab… at localhost:3005 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho

## dev flag-off — skipped: 8cfdb32 was green on 2026-12-11 02:30

_Skip rule: a head green on its last nightly is skipped, but every target runs at least weekly. Logs: /c/users/mr_dh/op-nightly/tools/harness/out/nightly on DESKTOP-G2T4FIC._
