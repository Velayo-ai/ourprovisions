Reported: 2026-12-26 01:23 ET · dev 9c02a24 · main a15a8b7 · re: the prod release's full set, overnight

**The release is ready. It is not on main; it waits for Dan's go.** Release branch `release/2026-12-25-event-pill`, `f864c15` (the event pill fix on what prod runs).

| Build | Walks | Jest |
|---|---|---|
| Calm (what prod runs) | 18 of 18 passed | passed |
| Events | 23 of 23 passed | passed, 2,159 tests each way |
| One add | 51 of 51 passed | passed, 2,159 each way |
| Flag-off | 30 of 30 passed | passed, 2,159 each way |

- Rollback deployment: `dpl_59D3tzYWMNFVE2qnEMvqg8FRysaS` (what prod runs now, main `a15a8b7`), by Vercel Instant Rollback.
- household-events-walk is still on the quarantine list; it passed 119 of 119 in both views.
- The detail, walk by walk, is below.

Release branch release/2026-12-25-event-pill, f864c15. Not on main.

## calm

**Tier: FULL SET** · build calm · target local · no diff · 4 workers · Jest
Why: requested (--full: a promotion, the nightly run or "full set")

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | calm-home | — | usual | the full set |
| 2 | one-wrap-up-taps | — | usual | the full set |
| 3 | one-wrap-up-retries | — | usual | the full set |
| 4 | one-wrap-up-places | — | usual | the full set |
| 5 | one-wrap-up-adds | — | usual | the full set |
| 6 | one-wrap-up-pill | — | usual | the full set |
| 7 | calm-front-door | — | usual | the full set |
| 8 | home-card | — | usual | the full set |
| 9 | week-card | — | usual | the full set |
| 10 | landscape-tip | phone | usual | the full set |
| 11 | budget-goal | — | usual | the full set |
| 12 | meal-auto-add | — | usual | the full set |
| 13 | events-walk | phone | usual | the full set |
| 14 | place-rename | — | usual | the full set |
| 15 | help-links | — | usual | the full set |
| 16 | event-dates | — | usual | the full set |
| 17 | event-pill-grace | — | usual | the full set |
| 18 | poll-pace | — | usual | the full set |

**Jest on f864c15:** calm off PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total) · calm on PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total)

**Ran 18 walks in 10.6 min on 4 workers (their summed walk time 37.7 min) — 18 PASS, 0 FAIL.** The whole run: 12.2 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| calm-home | w2 · Harness B | usual | PASS | 79/79 ALL PASS |  |  | 7.1 min |
| one-wrap-up-taps | w4 · Harness D | usual | PASS | one-wrap-up taps: 14/14 ALL PASS |  |  | 1.8 min |
| one-wrap-up-retries | w2 · Harness B | usual | PASS | one-wrap-up retries: 9/9 ALL PASS |  |  | 1.4 min |
| one-wrap-up-places | w3 · Harness C | usual | PASS | one-wrap-up places: 11/11 ALL PASS |  |  | 1.8 min |
| one-wrap-up-adds | w4 · Harness D | usual | PASS | one-wrap-up adds: 15/15 ALL PASS |  |  | 2.1 min |
| one-wrap-up-pill | w4 · Harness D | usual | PASS | one-wrap-up pill: 13/13 ALL PASS |  |  | 1.6 min |
| calm-front-door | w1 · Harness A | usual | PASS | 26/26 ALL PASS |  |  | 2.9 min |
| home-card | w3 · Harness C | usual | PASS | 6/6 ALL PASS |  | ok | 0.6 min |
| week-card | w2 · Harness B | usual | PASS | 6/6 ALL PASS |  | ok | 0.9 min |
| landscape-tip · phone | w4 · Harness D | usual | PASS | 12/12 ALL PASS |  |  | 1 min |
| budget-goal | w4 · Harness D | usual | PASS | 38/38 ALL PASS |  | ok | 1 min |
| meal-auto-add | w3 · Harness C | usual | PASS | 33/33 ALL PASS |  | ok | 4.4 min |
| events-walk · phone | w4 · Harness D | usual | PASS | 54/54 PASS |  |  | 2 min |
| place-rename | w1 · Harness A | usual | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| help-links | w3 · Harness C | usual | PASS | 9/9 ALL PASS |  |  | 0.6 min |
| event-dates | w3 · Harness C | usual | PASS | 8/8 ALL PASS |  |  | 0.4 min |
| event-pill-grace | w3 · Harness C | usual | PASS | 13/13 ALL PASS |  |  | 1.5 min |
| poll-pace | w1 · Harness A | usual | PASS | 15/15 ALL PASS |  |  | 5.6 min |

Waits with no baseline for local calm (not judged for speed; `--baseline`): home-card:phone .item-picker.open, week-card:phone .meals-feeder.open, week-card:phone .rv-edit, budget-goal:phone [role=dialog][aria-label="Shopping budget"] input.modal-input-inner, meal-auto-add:phone .meals-feeder.open, meal-auto-add:phone .item-picker.open, meal-auto-add:phone .item-picker .item-search-field input, meal-auto-add:phone L326 toast ^Added, meal-auto-add:phone L345 toast ^Added, meal-auto-add:phone L367 toast ^We already have, meal-auto-add:phone .rv-edit

**Final read-back (a reset per house):**

- w1 · 22:41:52 reset: PASS  Harness A bed555d7… at localhost:3015 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w2 · 22:42:01 reset: PASS  Harness B c5efe7a7… at localhost:3015 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w3 · 22:42:10 reset: PASS  Harness C 8a80f811… at localhost:3015 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w4 · 22:42:19 reset: PASS  Harness D 83258dab… at localhost:3015 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl

In quarantine (walkmap.json): household-events-walk since 2026-12-22

## events

**Tier: FULL SET** · build events · target local · no diff · 4 workers · Jest
Why: requested (--full: a promotion, the nightly run or "full set")

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | events-walk | phone | usual | the full set |
| 2 | events-walk | desktop | desktop | the full set |
| 3 | household-events-walk | phone | usual | the full set |
| 4 | event-delete | phone | usual | the full set |
| 5 | household-events-walk | desktop | desktop | the full set |
| 6 | event-delete | desktop | desktop | the full set |
| 7 | list-scroll | phone | usual | the full set |
| 8 | header-top | phone | usual | the full set |
| 9 | header-top | desktop | desktop | the full set |
| 10 | checkoff-jump | phone | usual | the full set |
| 11 | checkoff-jump | desktop | desktop | the full set |
| 12 | wagon | phone | usual | the full set |
| 13 | wagon | desktop | desktop | the full set |
| 14 | ask-offline | phone | usual | the full set |
| 15 | ask-offline | desktop | desktop | the full set |
| 16 | swipe-undo | — | usual | the full set |
| 17 | categories-persist | — | usual | the full set |
| 18 | toast-place | — | usual | the full set |
| 19 | budget-goal | — | usual | the full set |
| 20 | trip-records | — | usual | the full set |
| 21 | place-rename | — | usual | the full set |
| 22 | help-links | — | usual | the full set |
| 23 | event-dates | — | usual | the full set |
| 24 | event-pill-grace | — | usual | the full set |
| 25 | poll-pace | — | usual | the full set |

**Jest on f864c15:** events off PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total) · events on PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total)

**Ran 25 walks in 27.2 min on 4 workers (their summed walk time 60.1 min) — 25 PASS, 0 FAIL.** The whole run: 28.6 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| events-walk · phone | w4 · Harness D | usual | PASS | 54/54 PASS |  |  | 1.8 min |
| events-walk · desktop | w4 · Harness D | desktop | PASS | 54/54 PASS |  |  | 1.7 min |
| household-events-walk · phone | w1 · Harness A | usual | PASS (quarantined) | 119/119 PASS |  |  | 7.3 min |
| event-delete · phone | w1 · Harness A | usual | PASS | 12/12 PASS |  |  | 0.5 min |
| household-events-walk · desktop | w1 · Harness A | desktop | PASS (quarantined) | 119/119 PASS |  |  | 7.2 min |
| event-delete · desktop | w1 · Harness A | desktop | PASS | 12/12 PASS |  |  | 0.5 min |
| list-scroll · phone | w3 · Harness C | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.2 min |
| header-top · phone | w4 · Harness D | usual | PASS | 18/18 ALL PASS |  |  | 1.6 min |
| header-top · desktop | w2 · Harness B | desktop | PASS | 19/19 ALL PASS |  |  | 1.7 min |
| checkoff-jump · phone | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  |  | 3.8 min |
| checkoff-jump · desktop | w2 · Harness B | desktop | PASS | 15/15 ALL PASS |  |  | 3.8 min |
| wagon · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 1.9 min |
| wagon · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 1.5 min |
| ask-offline · phone | w2 · Harness B | usual | PASS | 31/31 PASS |  | ok | 3.8 min |
| ask-offline · desktop | w3 · Harness C | desktop | PASS | 31/31 PASS |  | ok | 3.8 min |
| swipe-undo | w1 · Harness A | usual | PASS | 60/60 ALL PASS |  |  | 2.4 min |
| categories-persist | w1 · Harness A | usual | PASS | 44/44 ALL PASS |  | ok | 1.9 min |
| toast-place | w4 · Harness D | usual | PASS | [simulated keyboard] 19/19 ALL PASS |  | ok | 0.7 min |
| budget-goal | w4 · Harness D | usual | PASS | 35/35 ALL PASS |  | ok | 1.4 min |
| trip-records | w3 · Harness C | usual | PASS | 12/12 ALL PASS |  |  | 1.9 min |
| place-rename | w1 · Harness A | usual | PASS | 14/14 ALL PASS |  |  | 1 min |
| help-links | w3 · Harness C | usual | PASS | 9/9 ALL PASS |  |  | 0.6 min |
| event-dates | w4 · Harness D | usual | PASS | 8/8 ALL PASS |  |  | 0.3 min |
| event-pill-grace | w3 · Harness C | usual | PASS | 13/13 ALL PASS |  |  | 1.4 min |
| poll-pace | w1 · Harness A | usual | PASS | 15/15 ALL PASS |  |  | 5.5 min |

Waits with no baseline for local events (not judged for speed; `--baseline`): wagon:phone .item-picker.open, wagon:phone .ask-finale, wagon:desktop .item-picker.open, wagon:desktop .ask-finale, ask-offline:phone .item-picker.open, ask-offline:phone L201, ask-offline:phone L377, ask-offline:desktop .item-picker.open, ask-offline:desktop L201, ask-offline:desktop L377, categories-persist:phone .item-picker.open, categories-persist:phone [role=dialog][aria-label="View and filter"], categories-persist:phone [role=dialog].op-cat-sheet input[aria-label="Category"], categories-persist:phone [role=dialog][aria-label="New item"] input.modal-input, categories-persist:phone [role=dialog][aria-label="Edit item"] select, categories-persist:phone [role=dialog][aria-label="New item"], categories-persist:phone #delete-category-title, toast-place:phone .item-picker.open, toast-place:phone [role=dialog][aria-label="View and filter"], toast-place:phone [role=dialog].op-cat-sheet input[aria-label="Category"], budget-goal:phone [role=dialog][aria-label="Shopping budget"] input.modal-input-inner

**Final read-back (a reset per house):**

- w1 · 05:43:15 reset: PASS  Harness A bed555d7… at localhost:3015 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w2 · 05:43:25 reset: PASS  Harness B c5efe7a7… at localhost:3015 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w3 · 05:43:34 reset: PASS  Harness C 8a80f811… at localhost:3015 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w4 · 05:43:43 reset: PASS  Harness D 83258dab… at localhost:3015 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl

In quarantine (walkmap.json): household-events-walk since 2026-12-22

## one-add

**Tier: FULL SET** · build one-add · target local · no diff · 4 workers · Jest
Why: requested (--full: a promotion, the nightly run or "full set")

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | rail-desktop | — | desktop | the full set |
| 2 | rail-swipe | — | usual | the full set |
| 3 | aisle-sheet | — | usual | the full set |
| 4 | vf-head | — | usual | the full set |
| 5 | meal-head | — | usual | the full set |
| 6 | item-head | — | usual | the full set |
| 7 | sheet-keyboard | — | usual | the full set |
| 8 | view-filter | — | usual | the full set |
| 9 | home-card | — | usual | the full set |
| 10 | landscape-tip | phone | usual | the full set |
| 11 | landscape-tip | desktop | desktop | the full set |
| 12 | search-rank | — | usual | the full set |
| 13 | return-add | — | usual | the full set |
| 14 | meal-auto-add | — | usual | the full set |
| 15 | feeder-rail | — | desktop | the full set |
| 16 | done-count | — | usual | the full set |
| 17 | week-card | — | usual | the full set |
| 18 | new-meal | — | usual | the full set |
| 19 | meal-sections | — | usual | the full set |
| 20 | rail-rule | — | usual | the full set |
| 21 | results-titles | — | usual | the full set |
| 22 | one-add | — | usual | the full set |
| 23 | toasts | — | usual | the full set |
| 24 | others | — | usual | the full set |
| 25 | wagon | phone | usual | the full set |
| 26 | ask-offline | phone | usual | the full set |
| 27 | sync-order | — | usual | the full set |
| 28 | shop-burst | phone | usual | the full set |
| 29 | undo-loop | phone | usual | the full set |
| 30 | idle-tap | — | usual | the full set |
| 31 | cold-shop | — | usual | the full set |
| 32 | picker-frame | phone | usual | the full set |
| 33 | sheet-frame | phone | usual | the full set |
| 34 | list-scroll | phone | usual | the full set |
| 35 | wagon | desktop | desktop | the full set |
| 36 | ask-offline | desktop | desktop | the full set |
| 37 | shop-burst | desktop | desktop | the full set |
| 38 | undo-loop | desktop | desktop | the full set |
| 39 | picker-frame | desktop | desktop | the full set |
| 40 | sheet-frame | desktop | desktop | the full set |
| 41 | polish | phone | usual | the full set |
| 42 | polish | desktop | desktop | the full set |
| 43 | meal-confirm-timing | — | usual | the full set |
| 44 | header-top | phone | usual | the full set |
| 45 | header-top | desktop | desktop | the full set |
| 46 | checkoff-jump | phone | usual | the full set |
| 47 | checkoff-jump | desktop | desktop | the full set |
| 48 | swipe-undo | — | usual | the full set |
| 49 | categories-persist | — | usual | the full set |
| 50 | toast-place | — | usual | the full set |
| 51 | budget-goal | — | usual | the full set |

**Jest on f864c15:** one add off PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total) · one add on PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total)

**Ran 51 walks in 21.5 min on 4 workers (their summed walk time 72.9 min) — 51 PASS, 0 FAIL.** The whole run: 22.8 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| rail-desktop | w2 · Harness B | desktop | PASS | 12/12 ALL PASS |  | ok | 0.5 min |
| rail-swipe | w2 · Harness B | usual | PASS | 10/10 ALL PASS |  | ok | 0.6 min |
| aisle-sheet | w2 · Harness B | usual | PASS | [simulated keyboard] 20/20 ALL PASS |  | ok | 0.6 min |
| vf-head | w4 · Harness D | usual | PASS | 17/17 ALL PASS |  | ok | 0.5 min |
| meal-head | w1 · Harness A | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| item-head | w1 · Harness A | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| sheet-keyboard | w3 · Harness C | usual | PASS | [simulated keyboard] 89/89 ALL PASS |  | ok | 1.1 min |
| view-filter | w2 · Harness B | usual | PASS | 18/18 ALL PASS |  | ok | 0.6 min |
| home-card | w4 · Harness D | usual | PASS | 16/16 ALL PASS |  | ok | 0.6 min |
| landscape-tip · phone | w1 · Harness A | usual | PASS | 12/12 ALL PASS |  |  | 0.9 min |
| landscape-tip · desktop | w3 · Harness C | desktop | PASS | 3/3 ALL PASS |  |  | 0.5 min |
| search-rank | w4 · Harness D | usual | PASS | 17/17 ALL PASS |  | ok | 1.7 min |
| return-add | w3 · Harness C | usual | PASS | 20/20 ALL PASS |  | ok | 0.6 min |
| meal-auto-add | w2 · Harness B | usual | PASS | 36/36 ALL PASS |  | ok | 4.2 min |
| feeder-rail | w1 · Harness A | desktop | PASS | 17/17 ALL PASS |  | ok | 0.7 min |
| done-count | w2 · Harness B | usual | PASS | 7/7 ALL PASS |  | ok | 0.6 min |
| week-card | w3 · Harness C | usual | PASS | 6/6 ALL PASS |  | ok | 0.8 min |
| new-meal | w4 · Harness D | usual | PASS | 14/14 ALL PASS |  | ok | 0.7 min |
| meal-sections | w3 · Harness C | usual | PASS | 15/15 ALL PASS |  | ok | 0.5 min |
| rail-rule | w1 · Harness A | usual | PASS | 16/16 ALL PASS |  | ok | 0.8 min |
| results-titles | w4 · Harness D | usual | PASS | 9/9 ALL PASS |  | ok | 0.6 min |
| one-add | w2 · Harness B | usual | PASS | DONE 35/35 passed |  |  | 1 min |
| toasts | w3 · Harness C | usual | PASS | 14/14 ALL PASS |  | ok | 1.2 min |
| others | w1 · Harness A | usual | PASS | 20/20 ALL PASS |  | ok | 3.8 min |
| wagon · phone | w1 · Harness A | usual | PASS | ALL PASS |  | ok | 1.6 min |
| ask-offline · phone | w3 · Harness C | usual | PASS | 31/31 PASS |  | ok | 3.8 min |
| sync-order | w1 · Harness A | usual | PASS | 9/9 ALL PASS |  | ok | 1.7 min |
| shop-burst · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 2.5 min |
| idle-tap | w3 · Harness C | usual | PASS | 5/5 ALL PASS |  | ok | 1.1 min |
| cold-shop | w3 · Harness C | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| picker-frame · phone | w2 · Harness B | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | [simulated keyboard] 55/55 ALL PASS |  | ok | 2.9 min |
| list-scroll · phone | w2 · Harness B | usual | PASS | [simulated keyboard] 10/10 ALL PASS |  |  | 1.5 min |
| wagon · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w4 · Harness D | desktop | PASS | 31/31 PASS |  | ok | 3.8 min |
| shop-burst · desktop | w1 · Harness A | desktop | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · desktop | w1 · Harness A | desktop | PASS | ALL PASS |  | ok | 2.5 min |
| picker-frame · desktop | w4 · Harness D | desktop | PASS | 4/4 ALL PASS |  | ok | 0.4 min |
| sheet-frame · desktop | w3 · Harness C | desktop | PASS | [simulated keyboard] 64/64 ALL PASS |  | ok | 3.9 min |
| polish · phone | w2 · Harness B | usual | PASS | 17/17 ALL PASS |  | ok | 1.1 min |
| polish · desktop | w3 · Harness C | desktop | PASS | 17/17 ALL PASS |  | ok | 1.1 min |
| meal-confirm-timing | w1 · Harness A | usual | PASS | 13/13 ALL PASS |  |  | 2.5 min |
| header-top · phone | w4 · Harness D | usual | PASS | 11/11 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w2 · Harness B | desktop | PASS | 12/12 ALL PASS |  |  | 1 min |
| checkoff-jump · phone | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  |  | 3.8 min |
| checkoff-jump · desktop | w4 · Harness D | desktop | PASS | 15/15 ALL PASS |  |  | 3.7 min |
| swipe-undo | w1 · Harness A | usual | PASS | 44/44 ALL PASS |  |  | 1.8 min |
| categories-persist | w1 · Harness A | usual | PASS | 44/44 ALL PASS |  | ok | 1.9 min |
| toast-place | w2 · Harness B | usual | PASS | [simulated keyboard] 19/19 ALL PASS |  | ok | 0.6 min |
| budget-goal | w4 · Harness D | usual | PASS | 35/35 ALL PASS |  | ok | 1 min |

Waits with no baseline for local one-add (not judged for speed; `--baseline`): rail-desktop:desktop .item-picker.open, rail-desktop:desktop .meals-feeder.open, rail-swipe:phone .item-picker.open, rail-swipe:phone .meals-feeder.open, aisle-sheet:phone .item-picker.open, vf-head:phone .item-picker.open, meal-head:phone .meals-feeder.open, item-head:phone .item-picker.open, sheet-keyboard:phone .item-picker.open, sheet-keyboard:phone .meals-feeder.open, view-filter:phone .item-picker.open, view-filter:phone .meals-feeder.open, home-card:phone .item-picker.open, search-rank:phone .item-picker.open, search-rank:phone .meals-feeder.open, search-rank:phone .rv-edit, return-add:phone .item-picker.open, meal-auto-add:phone .meals-feeder.open, meal-auto-add:phone .item-picker.open, meal-auto-add:phone .item-picker .item-search-field input, meal-auto-add:phone L326 toast ^Added, meal-auto-add:phone L345 toast ^Added, meal-auto-add:phone L367 toast ^We already have, meal-auto-add:phone .rv-edit, feeder-rail:desktop .item-picker.open, feeder-rail:desktop .meals-feeder.open, done-count:phone .item-picker.open, done-count:phone L62 sub "3 items added", done-count:phone L65 sub "2 items added", done-count:phone L80 sub "1 item added", done-count:phone L82 sub "What do we need?", week-card:phone .meals-feeder.open, week-card:phone .rv-edit, new-meal:phone .meals-feeder.open, new-meal:phone .rv-edit, meal-sections:phone .meals-feeder.open, rail-rule:phone .item-picker.open, rail-rule:phone .meals-feeder.open, results-titles:phone .item-picker.open, toasts:phone .item-picker.open, others:phone .item-picker.open, others:phone L196, others:phone L203, others:phone L210, others:phone L219, others:phone L228, others:phone L230, others:phone L249, others:phone L258, wagon:phone .item-picker.open, wagon:phone .ask-finale, ask-offline:phone .item-picker.open, ask-offline:phone L201, ask-offline:phone L377, sync-order:phone .item-picker.open, shop-burst:phone .item-picker.open, shop-burst:phone L77 server has the top-up, undo-loop:phone .item-picker.open, undo-loop:phone L77 server has the top-up, idle-tap:phone .item-picker.open, idle-tap:phone .meals-feeder.open, idle-tap:phone .rv-edit, picker-frame:phone .item-picker.open, sheet-frame:phone .meals-feeder.open, sheet-frame:phone .rv-edit, sheet-frame:phone .item-picker.open, wagon:desktop .item-picker.open, wagon:desktop .ask-finale, ask-offline:desktop .item-picker.open, ask-offline:desktop L201, ask-offline:desktop L377, shop-burst:desktop .item-picker.open, shop-burst:desktop L77 server has the top-up, undo-loop:desktop .item-picker.open, undo-loop:desktop L77 server has the top-up, picker-frame:desktop .item-picker.open, sheet-frame:desktop .meals-feeder.open, sheet-frame:desktop .rv-edit, sheet-frame:desktop .item-picker.open, polish:phone .item-picker.open, polish:phone .meals-feeder.open, polish:desktop .item-picker.open, polish:desktop .meals-feeder.open, categories-persist:phone .item-picker.open, categories-persist:phone [role=dialog][aria-label="View and filter"], categories-persist:phone [role=dialog].op-cat-sheet input[aria-label="Category"], categories-persist:phone [role=dialog][aria-label="New item"] input.modal-input, categories-persist:phone [role=dialog][aria-label="Edit item"] select, categories-persist:phone [role=dialog][aria-label="New item"], categories-persist:phone #delete-category-title, toast-place:phone .item-picker.open, toast-place:phone [role=dialog][aria-label="View and filter"], toast-place:phone [role=dialog].op-cat-sheet input[aria-label="Category"], budget-goal:phone [role=dialog][aria-label="Shopping budget"] input.modal-input-inner

**Final read-back (a reset per house):**

- w1 · 06:06:07 reset: PASS  Harness A bed555d7… at localhost:3015 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w2 · 06:06:17 reset: PASS  Harness B c5efe7a7… at localhost:3015 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w3 · 06:06:27 reset: PASS  Harness C 8a80f811… at localhost:3015 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w4 · 06:06:37 reset: PASS  Harness D 83258dab… at localhost:3015 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl

In quarantine (walkmap.json): household-events-walk since 2026-12-22

## flag-off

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

**Jest on f864c15:** Ask off PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total) · Ask on PASS (Test Suites: 129 passed, 129 total · Tests:       2159 passed, 2159 total)

**Ran 30 walks in 14.7 min on 4 workers (their summed walk time 53.4 min) — 30 PASS, 0 FAIL.** The whole run: 16.0 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| one-list-walk | w4 · Harness D | usual | PASS | 80/80 PASS |  | ok | 2.6 min |
| picker-frame · phone | w2 · Harness B | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| cold-shop | w3 · Harness C | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| idle-tap | w2 · Harness B | usual | PASS | 5/5 ALL PASS |  | ok | 0.8 min |
| wagon · phone | w1 · Harness A | usual | PASS | ALL PASS |  | ok | 1.6 min |
| ask-offline · phone | w1 · Harness A | usual | PASS | 31/31 PASS |  | ok | 3.6 min |
| shop-burst · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 2.4 min |
| offline-walk | w3 · Harness C | usual | PASS | 60/60 PASS |  | ok | 3.5 min |
| see-walk | w1 · Harness A | usual | PASS | ALL PASS |  |  | 1.6 min |
| qty-burst | w3 · Harness C | usual | PASS | ALL PASS: 20 bursts |  |  | 1.4 min |
| qty-race | w2 · Harness B | usual | PASS | ALL PASS: 0 losses in 80 rounds |  |  | 0.7 min |
| version-walk | w4 · Harness D | usual | PASS | 20/20 PASS |  | ok | 0.8 min |
| app-wide | w3 · Harness C | usual | PASS | DONE 27/27 passed |  | ok | 1.3 min |
| empty-state | w1 · Harness A | usual | PASS | DONE 7/7 passed |  |  | 0.5 min |
| rotation | w4 · Harness D | usual | PASS | DONE 105/105 passed |  |  | 1.5 min |
| top-band | w2 · Harness B | usual | PASS | DONE 19/19 passed |  |  | 1.2 min |
| verify-walk | w4 · Harness D | usual | PASS | DONE 48/48 passed |  |  | 1.2 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | [simulated keyboard] 55/55 ALL PASS |  | ok | 3.1 min |
| list-scroll · phone | w2 · Harness B | usual | PASS | [simulated keyboard] 10/10 ALL PASS |  |  | 1.6 min |
| picker-frame · desktop | w4 · Harness D | desktop | PASS | 4/4 ALL PASS |  | ok | 0.4 min |
| wagon · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w2 · Harness B | desktop | PASS | 31/31 PASS |  | ok | 3.6 min |
| shop-burst · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · desktop | w1 · Harness A | desktop | PASS | ALL PASS |  | ok | 2.5 min |
| sheet-frame · desktop | w3 · Harness C | desktop | PASS | [simulated keyboard] 64/64 ALL PASS |  | ok | 4.1 min |
| header-top · phone | w3 · Harness C | usual | PASS | 13/13 ALL PASS |  |  | 1.1 min |
| header-top · desktop | w4 · Harness D | desktop | PASS | 14/14 ALL PASS |  |  | 1.1 min |
| checkoff-jump · phone | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  |  | 3.7 min |
| checkoff-jump · desktop | w1 · Harness A | desktop | PASS | 15/15 ALL PASS |  |  | 3.8 min |

Waits with no baseline for local flag-off (not judged for speed; `--baseline`): one-list-walk:phone L267, one-list-walk:phone L277, one-list-walk:phone L287, one-list-walk:phone L297, one-list-walk:phone L318, one-list-walk:phone L336, one-list-walk:phone L338, one-list-walk:phone L375, one-list-walk:phone L388, one-list-walk:phone L403, one-list-walk:phone L493, shop-burst:phone L77 server has the top-up, undo-loop:phone L77 server has the top-up, offline-walk:phone L306, offline-walk:phone L346, offline-walk:phone L375, offline-walk:phone L434, offline-walk:phone L477, version-walk:phone .ask-run, version-walk:phone L91 notice shows, version-walk:phone L93 notice hides, version-walk:phone L95 notice shows, version-walk:phone L100 notice hides, version-walk:phone L120 notice shows, app-wide:phone L75 sideways add on the List, shop-burst:desktop L77 server has the top-up, undo-loop:desktop L77 server has the top-up

**Final read-back (a reset per house):**

- w1 · 06:22:13 reset: PASS  Harness A bed555d7… at localhost:3015 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w2 · 06:22:22 reset: PASS  Harness B c5efe7a7… at localhost:3015 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w3 · 06:22:32 reset: PASS  Harness C 8a80f811… at localhost:3015 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl
- w4 · 06:22:41 reset: PASS  Harness D 83258dab… at localhost:3015 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · hosted events 0 · asks ["Five","Kid","Test","Wagon"] · stapl

In quarantine (walkmap.json): household-events-walk since 2026-12-22

