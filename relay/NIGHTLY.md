# Nightly harness run

**Last run: 2026-12-23 02:30 ET** · DESKTOP-G2T4FIC · dev bab382d · main e5a98c8 (main is never tested here: dev DB only)

GATE-ELIGIBLE bab382d2b154e93771563bef1c69a694eaf8a39c

(the full set — Events, One add, flag-off, both views, Jest — green on dev bab382d; first green 2026-12-23 02:30 ET)

Quarantine: household-events-walk since 2026-12-22

## exp/calm-home preview — b8a7a48 · 44 PASS, 7 FAIL

**Tier: FULL SET** · build one-add · target remote (https://ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app/) · no diff · 4 workers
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

**Ran 51 walks in 21.2 min on 4 workers (their summed walk time 77.9 min) — 44 PASS, 7 FAIL, 1 with an infra retry.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| rail-desktop | w1 · Harness A | desktop | PASS | 12/12 ALL PASS |  | ok | 0.5 min |
| rail-swipe | w4 · Harness D | usual | PASS | 10/10 ALL PASS |  | ok | 0.6 min |
| aisle-sheet | w4 · Harness D | usual | PASS | [simulated keyboard] 20/20 ALL PASS |  | ok | 0.6 min |
| vf-head | w3 · Harness C | usual | PASS | 17/17 ALL PASS |  | ok | 0.5 min |
| meal-head | w1 · Harness A | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| item-head | w3 · Harness C | usual | PASS | 10/10 ALL PASS |  | ok | 0.4 min |
| sheet-keyboard | w3 · Harness C | usual | PASS | [simulated keyboard] 89/89 ALL PASS |  | ok | 1.1 min |
| view-filter | w1 · Harness A | usual | PASS | 18/18 ALL PASS |  | ok | 0.6 min |
| home-card | w4 · Harness D | usual | FAIL | 3/8 FAIL |  | ok | 0.5 min |
| landscape-tip · phone | w4 · Harness D | usual | FAIL | 10/12 FAIL |  |  | 0.9 min |
| landscape-tip · desktop | w2 · Harness B | desktop | PASS | 3/3 ALL PASS |  |  | 0.4 min |
| search-rank | w1 · Harness A | usual | PASS | 17/17 ALL PASS |  | ok | 1.7 min |
| return-add | w2 · Harness B | usual | PASS | 20/20 ALL PASS |  | ok | 0.6 min |
| meal-auto-add | w2 · Harness B | usual | FAIL | 28/36 FAIL |  | ok | 4.3 min |
| feeder-rail | w1 · Harness A | desktop | PASS | 17/17 ALL PASS |  | ok | 0.7 min |
| done-count | w1 · Harness A | usual | PASS | 7/7 ALL PASS |  | ok | 0.6 min |
| week-card | w2 · Harness B | usual | FAIL | 4/6 FAIL |  | ok | 0.8 min |
| new-meal | w3 · Harness C | usual | PASS | 14/14 ALL PASS |  | ok | 0.7 min |
| meal-sections | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  | ok | 0.5 min |
| rail-rule | w3 · Harness C | usual | PASS | 16/16 ALL PASS |  | ok | 0.8 min |
| results-titles | w4 · Harness D | usual | PASS | 9/9 ALL PASS |  | ok | 0.6 min |
| one-add | w1 · Harness A | usual | PASS | DONE 35/35 passed |  |  | 0.9 min |
| toasts | w2 · Harness B | usual | PASS | 14/14 ALL PASS |  | ok | 1.2 min |
| others | w1 · Harness A | usual | PASS | 20/20 ALL PASS |  | ok | 3.8 min |
| wagon · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 1.6 min |
| ask-offline · phone | w3 · Harness C | usual | PASS | 31/31 PASS |  | ok | 3.8 min |
| sync-order | w4 · Harness D | usual | PASS | 9/9 ALL PASS |  | ok | 1.7 min |
| shop-burst · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · phone | w1 · Harness A | usual | FAIL | 1 FAILED |  | ok | 2.8 min |
| idle-tap | w1 · Harness A | usual | PASS | 5/5 ALL PASS |  | ok | 1 min |
| cold-shop | w2 · Harness B | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| picker-frame · phone | w1 · Harness A | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| sheet-frame · phone | w3 · Harness C | usual | PASS | [simulated keyboard] 55/55 ALL PASS |  | ok | 2.9 min |
| list-scroll · phone | w2 · Harness B | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.4 min |
| wagon · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w4 · Harness D | desktop | PASS | 31/31 PASS |  | ok | 3.8 min |
| shop-burst · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · desktop | w4 · Harness D | desktop | PASS | ALL PASS | PASS on retry (infra: net::ERR_SSL_PROTOCOL_ERROR) | ok | 5.7 min |
| picker-frame · desktop | w4 · Harness D | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| sheet-frame · desktop | w4 · Harness D | desktop | PASS | [simulated keyboard] 64/64 ALL PASS |  | ok | 3.9 min |
| polish · phone | w2 · Harness B | usual | PASS | 17/17 ALL PASS |  | ok | 1.3 min |
| polish · desktop | w3 · Harness C | desktop | PASS | 17/17 ALL PASS |  | ok | 1.2 min |
| meal-confirm-timing | w1 · Harness A | usual | FAIL | FAIL (reset) — 07:53:22 reset: FAIL  Harness A bed555d7… at ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app — the app shows null ✗ · op |  |  | 0.5 min |
| header-top · phone | w1 · Harness A | usual | PASS | 23/23 ALL PASS |  |  | 1.8 min |
| header-top · desktop | w2 · Harness B | desktop | PASS | 24/24 ALL PASS |  |  | 1.7 min |
| checkoff-jump · phone | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  |  | 3.9 min |
| checkoff-jump · desktop | w3 · Harness C | desktop | FAIL | 14/15 FAIL |  |  | 4.2 min |
| swipe-undo | w1 · Harness A | usual | PASS | 60/60 ALL PASS |  |  | 2.4 min |
| categories-persist | w1 · Harness A | usual | PASS | 44/44 ALL PASS |  | ok | 1.9 min |
| toast-place | w3 · Harness C | usual | PASS | [simulated keyboard] 19/19 ALL PASS |  | ok | 0.5 min |
| budget-goal | w3 · Harness C | usual | PASS | 35/35 ALL PASS |  | ok | 1 min |

Waits with no baseline for remote one-add (not judged for speed; `--baseline`): aisle-sheet:phone .item-picker.open, vf-head:phone .item-picker.open, meal-head:phone .meals-feeder.open, item-head:phone .item-picker.open, sheet-keyboard:phone .item-picker.open, sheet-keyboard:phone .meals-feeder.open, meal-auto-add:phone L291 toast ^Added, meal-auto-add:phone L310 toast ^Added, meal-auto-add:phone L332 toast ^We already have, done-count:phone L62 sub "3 items added", done-count:phone L65 sub "2 items added", done-count:phone L80 sub "1 item added", done-count:phone L82 sub "What do we need?", others:phone L196, others:phone L203, others:phone L210, others:phone L219, others:phone L228, others:phone L230, others:phone L249, others:phone L258, sync-order:phone .item-picker.open, shop-burst:phone .item-picker.open, shop-burst:phone L77 server has the top-up, undo-loop:phone .item-picker.open, undo-loop:phone L77 server has the top-up, shop-burst:desktop .item-picker.open, shop-burst:desktop L77 server has the top-up, undo-loop:desktop .item-picker.open, undo-loop:desktop L77 server has the top-up, polish:phone .item-picker.open, polish:phone .meals-feeder.open, polish:desktop .item-picker.open, polish:desktop .meals-feeder.open, categories-persist:phone .item-picker.open, categories-persist:phone [role=dialog][aria-label="View and filter"], categories-persist:phone [role=dialog].op-cat-sheet input[aria-label="Category"], categories-persist:phone [role=dialog][aria-label="New item"] input.modal-input, categories-persist:phone [role=dialog][aria-label="Edit item"] select, categories-persist:phone [role=dialog][aria-label="New item"], categories-persist:phone #delete-category-title, toast-place:phone .item-picker.open, toast-place:phone [role=dialog][aria-label="View and filter"], toast-place:phone [role=dialog].op-cat-sheet input[aria-label="Category"], budget-goal:phone [role=dialog][aria-label="Shopping budget"] input.modal-input-inner

**Final read-back (a reset per house):**

- w1 · 07:53:30 reset: PASS  Harness A bed555d7… at ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five
- w2 · 07:53:40 reset: PASS  Harness B c5efe7a7… at ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five
- w3 · 07:53:51 reset: PASS  Harness C 8a80f811… at ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five
- w4 · 07:54:02 reset: PASS  Harness D 83258dab… at ourprovisions-git-exp-calm-home-dan-valeyos-projects.vercel.app — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five

In quarantine (walkmap.json): household-events-walk since 2026-12-22

## exp/one-add preview — not run: out of the nightly (walkmap policy.fastDev.nightlySkipExp; the branch is left alone)

## dev bab382d, built locally, Events (Ask + one add + Events on), both views — 17 PASS, 0 FAIL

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

**Jest on bab382d:** events off PASS (Test Suites: 116 passed, 116 total · Tests:       1953 passed, 1953 total) · events on PASS (Test Suites: 116 passed, 116 total · Tests:       1953 passed, 1953 total)

**Ran 19 walks in 20.4 min on 4 workers (their summed walk time 48.3 min) — 19 PASS, 0 FAIL.** The whole run: 21.9 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| events-walk · phone | w4 · Harness D | usual | PASS | 52/52 PASS |  |  | 1.8 min |
| events-walk · desktop | w4 · Harness D | desktop | PASS | 52/52 PASS |  |  | 1.7 min |
| household-events-walk · phone | w1 · Harness A | usual | PASS (quarantined) | 119/119 PASS |  |  | 7.2 min |
| event-delete · phone | w1 · Harness A | usual | PASS | 12/12 PASS |  |  | 0.4 min |
| household-events-walk · desktop | w1 · Harness A | desktop | PASS (quarantined) | 119/119 PASS |  |  | 7.1 min |
| event-delete · desktop | w1 · Harness A | desktop | PASS | 12/12 PASS |  |  | 0.5 min |
| list-scroll · phone | w3 · Harness C | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.1 min |
| header-top · phone | w3 · Harness C | usual | PASS | 18/18 ALL PASS |  |  | 1.7 min |
| header-top · desktop | w4 · Harness D | desktop | PASS | 19/19 ALL PASS |  |  | 1.6 min |
| checkoff-jump · phone | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  |  | 3.8 min |
| checkoff-jump · desktop | w2 · Harness B | desktop | PASS | 15/15 ALL PASS |  |  | 3.7 min |
| wagon · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 1.6 min |
| wagon · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · phone | w2 · Harness B | usual | PASS | 31/31 PASS |  | ok | 3.9 min |
| ask-offline · desktop | w3 · Harness C | desktop | PASS | 31/31 PASS |  | ok | 3.9 min |
| swipe-undo | w1 · Harness A | usual | PASS | 60/60 ALL PASS |  |  | 2.4 min |
| categories-persist | w1 · Harness A | usual | PASS | 44/44 ALL PASS |  | ok | 1.9 min |
| toast-place | w2 · Harness B | usual | PASS | [simulated keyboard] 19/19 ALL PASS |  | ok | 0.6 min |
| budget-goal | w4 · Harness D | usual | PASS | 35/35 ALL PASS |  | ok | 1 min |

Waits with no baseline for local events (not judged for speed; `--baseline`): wagon:phone .item-picker.open, wagon:phone .ask-finale, wagon:desktop .item-picker.open, wagon:desktop .ask-finale, ask-offline:phone .item-picker.open, ask-offline:phone L201, ask-offline:phone L377, ask-offline:desktop .item-picker.open, ask-offline:desktop L201, ask-offline:desktop L377, categories-persist:phone .item-picker.open, categories-persist:phone [role=dialog][aria-label="View and filter"], categories-persist:phone [role=dialog].op-cat-sheet input[aria-label="Category"], categories-persist:phone [role=dialog][aria-label="New item"] input.modal-input, categories-persist:phone [role=dialog][aria-label="Edit item"] select, categories-persist:phone [role=dialog][aria-label="New item"], categories-persist:phone #delete-category-title, toast-place:phone .item-picker.open, toast-place:phone [role=dialog][aria-label="View and filter"], toast-place:phone [role=dialog].op-cat-sheet input[aria-label="Category"], budget-goal:phone [role=dialog][aria-label="Shopping budget"] input.modal-input-inner

**Final read-back (a reset per house):**

- w1 · 08:16:10 reset: PASS  Harness A bed555d7… at localhost:3000 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · sto
- w2 · 08:16:19 reset: PASS  Harness B c5efe7a7… at localhost:3000 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · sto
- w3 · 08:16:27 reset: PASS  Harness C 8a80f811… at localhost:3000 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · sto
- w4 · 08:16:36 reset: PASS  Harness D 83258dab… at localhost:3000 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · sto

In quarantine (walkmap.json): household-events-walk since 2026-12-22

## dev one-add — skipped: bab382d was green on 2026-12-22 02:30

## dev flag-off — skipped: bab382d was green on 2026-12-22 02:30

_Skip rule: a head green on its last nightly is skipped, but every target runs at least weekly. Logs: /c/users/mr_dh/op-nightly/tools/harness/out/nightly on DESKTOP-G2T4FIC._
