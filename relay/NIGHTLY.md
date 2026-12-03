# Nightly harness run

**Last run: 2026-12-03 02:30 ET** · DESKTOP-G2T4FIC · dev 95facd7 · main 5bbb4da (main is never tested here: dev DB only)

## exp/one-add preview — 20005be · 37 PASS, 0 FAIL

**Tier: FULL SET** · build one-add · target remote (https://ourprovisions-git-exp-one-add-dan-valeyos-projects.vercel.app/) · no diff · 4 workers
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
| 29 | wagon | desktop | desktop | the full set |
| 30 | ask-offline | desktop | desktop | the full set |
| 31 | shop-burst | desktop | desktop | the full set |
| 32 | undo-loop | desktop | desktop | the full set |
| 33 | picker-frame | desktop | desktop | the full set |
| 34 | sheet-frame | desktop | desktop | the full set |
| 35 | polish | phone | usual | the full set |
| 36 | polish | desktop | desktop | the full set |
| 37 | meal-confirm-timing | — | usual | the full set |

**Ran 37 walks in 17.6 min on 4 workers (their summed walk time 57.5 min) — 37 PASS, 0 FAIL, 2 with an infra retry.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| rail-desktop | w3 · Harness C | desktop | PASS | 12/12 ALL PASS |  | ok | 0.5 min |
| rail-swipe | w4 · Harness D | usual | PASS | 10/10 ALL PASS |  | ok | 0.6 min |
| view-filter | w1 · Harness A | usual | PASS | 18/18 ALL PASS |  | ok | 0.6 min |
| home-card | w4 · Harness D | usual | PASS | 16/16 ALL PASS |  | ok | 0.6 min |
| landscape-tip · phone | w2 · Harness B | usual | PASS | 12/12 ALL PASS |  |  | 0.9 min |
| landscape-tip · desktop | w3 · Harness C | desktop | PASS | 3/3 ALL PASS |  |  | 0.4 min |
| search-rank | w2 · Harness B | usual | PASS | 17/17 ALL PASS |  | ok | 1.6 min |
| return-add | w1 · Harness A | usual | PASS | 20/20 ALL PASS |  | ok | 0.6 min |
| meal-auto-add | w1 · Harness A | usual | PASS | 31/31 ALL PASS |  | ok | 4.1 min |
| feeder-rail | w3 · Harness C | desktop | PASS | 17/17 ALL PASS |  | ok | 0.7 min |
| done-count | w3 · Harness C | usual | PASS | 7/7 ALL PASS |  | ok | 0.5 min |
| week-card | w4 · Harness D | usual | PASS | 6/6 ALL PASS |  | ok | 0.8 min |
| new-meal | w3 · Harness C | usual | PASS | 14/14 ALL PASS |  | ok | 0.7 min |
| meal-sections | w2 · Harness B | usual | PASS | 15/15 ALL PASS |  | ok | 0.5 min |
| rail-rule | w4 · Harness D | usual | PASS | 12/12 ALL PASS |  | ok | 0.6 min |
| results-titles | w1 · Harness A | usual | PASS | 9/9 ALL PASS |  | ok | 0.6 min |
| one-add | w2 · Harness B | usual | PASS | DONE 35/35 passed | PASS on retry (infra: net::ERR_SSL_PROTOCOL_ERROR) |  | 4 min |
| toasts | w3 · Harness C | usual | PASS | 14/14 ALL PASS |  | ok | 1.2 min |
| others | w1 · Harness A | usual | PASS | 20/20 ALL PASS |  | ok | 3.9 min |
| wagon · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · phone | w2 · Harness B | usual | PASS | 31/31 PASS |  | ok | 3.8 min |
| sync-order | w2 · Harness B | usual | PASS | 9/9 ALL PASS |  | ok | 1.8 min |
| shop-burst · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · phone | w3 · Harness C | usual | PASS | ALL PASS |  | ok | 2.5 min |
| idle-tap | w1 · Harness A | usual | PASS | 5/5 ALL PASS | PASS on retry (infra: net::ERR_SSL_PROTOCOL_ERROR) | ok | 4.1 min |
| cold-shop | w3 · Harness C | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| picker-frame · phone | w4 · Harness D | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | 21/21 ALL PASS |  | ok | 2 min |
| wagon · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w3 · Harness C | desktop | PASS | 31/31 PASS |  | ok | 3.8 min |
| shop-burst · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · desktop | w4 · Harness D | desktop | PASS | ALL PASS |  | ok | 2.5 min |
| picker-frame · desktop | w2 · Harness B | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| sheet-frame · desktop | w4 · Harness D | desktop | PASS | 42/42 ALL PASS |  | ok | 3.4 min |
| polish · phone | w2 · Harness B | usual | PASS | 17/17 ALL PASS |  | ok | 1.1 min |
| polish · desktop | w3 · Harness C | desktop | PASS | 17/17 ALL PASS |  | ok | 1.1 min |
| meal-confirm-timing | w1 · Harness A | usual | PASS | 13/13 ALL PASS |  |  | 2.4 min |

Waits with no baseline for remote one-add (not judged for speed; `--baseline`): done-count:phone L62 sub "3 items added", done-count:phone L65 sub "2 items added", done-count:phone L80 sub "1 item added", done-count:phone L82 sub "What do we need?", others:phone L186, sync-order:phone .item-picker.open, shop-burst:phone .item-picker.open, shop-burst:phone L77 server has the top-up, undo-loop:phone .item-picker.open, undo-loop:phone L77 server has the top-up, shop-burst:desktop .item-picker.open, shop-burst:desktop L77 server has the top-up, undo-loop:desktop .item-picker.open, undo-loop:desktop L77 server has the top-up, polish:phone .item-picker.open, polish:phone .meals-feeder.open, polish:desktop .item-picker.open, polish:desktop .meals-feeder.open

**Final read-back (a reset per house):**

- w1 · 07:46:59 reset: PASS  Harness A bed555d7… at ourprovisions-git-exp-one-add-dan-valeyos-projects.vercel.app — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"]
- w2 · 07:47:10 reset: PASS  Harness B c5efe7a7… at ourprovisions-git-exp-one-add-dan-valeyos-projects.vercel.app — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"]
- w3 · 07:47:20 reset: PASS  Harness C 8a80f811… at ourprovisions-git-exp-one-add-dan-valeyos-projects.vercel.app — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"]
- w4 · 07:47:32 reset: PASS  Harness D 83258dab… at ourprovisions-git-exp-one-add-dan-valeyos-projects.vercel.app — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"]

## dev 95facd7, built locally, one add OFF — 25 PASS, 0 FAIL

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
| 20 | picker-frame | desktop | desktop | the full set |
| 21 | wagon | desktop | desktop | the full set |
| 22 | ask-offline | desktop | desktop | the full set |
| 23 | shop-burst | desktop | desktop | the full set |
| 24 | undo-loop | desktop | desktop | the full set |
| 25 | sheet-frame | desktop | desktop | the full set |

**Jest on 95facd7:** Ask off PASS (Test Suites: 91 passed, 91 total · Tests:       1503 passed, 1503 total) · Ask on PASS (Test Suites: 91 passed, 91 total · Tests:       1503 passed, 1503 total)

**Ran 25 walks in 12.9 min on 4 workers (their summed walk time 40.6 min) — 25 PASS, 0 FAIL, 1 SLOW (a note, not a FAIL).**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| one-list-walk | w4 · Harness D | usual | PASS | 80/80 PASS |  | ok | 2.7 min |
| picker-frame · phone | w4 · Harness D | usual | PASS | 8/8 ALL PASS |  | ok | 0.4 min |
| cold-shop | w4 · Harness D | usual | PASS | 4/4 ALL PASS |  |  | 0.7 min |
| idle-tap | w1 · Harness A | usual | PASS | 5/5 ALL PASS |  | ok | 0.8 min |
| wagon · phone | w4 · Harness D | usual | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · phone | w1 · Harness A | usual | PASS | 31/31 PASS |  | ok | 3.8 min |
| shop-burst · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 0.8 min |
| undo-loop · phone | w2 · Harness B | usual | PASS | ALL PASS |  | ok | 2.4 min |
| offline-walk | w3 · Harness C | usual | PASS | 60/60 PASS |  | SLOW: L472 3.9 s (baseline 1.7 s, over 2×) | 3.6 min |
| see-walk | w1 · Harness A | usual | PASS | ALL PASS |  |  | 1.6 min |
| qty-burst | w4 · Harness D | usual | PASS | ALL PASS: 20 bursts |  |  | 1.4 min |
| qty-race | w2 · Harness B | usual | PASS | ALL PASS: 0 losses in 80 rounds |  |  | 0.6 min |
| version-walk | w4 · Harness D | usual | PASS | 20/20 PASS |  | ok | 0.7 min |
| app-wide | w3 · Harness C | usual | PASS | DONE 27/27 passed |  | ok | 1.3 min |
| empty-state | w3 · Harness C | usual | PASS | DONE 7/7 passed |  |  | 0.4 min |
| rotation | w1 · Harness A | usual | PASS | DONE 105/105 passed |  |  | 1.5 min |
| top-band | w2 · Harness B | usual | PASS | DONE 19/19 passed |  |  | 1.1 min |
| verify-walk | w4 · Harness D | usual | PASS | DONE 48/48 passed |  |  | 1.1 min |
| sheet-frame · phone | w4 · Harness D | usual | PASS | 21/21 ALL PASS |  | ok | 2.1 min |
| picker-frame · desktop | w3 · Harness C | desktop | PASS | 4/4 ALL PASS |  | ok | 0.3 min |
| wagon · desktop | w2 · Harness B | desktop | PASS | ALL PASS |  | ok | 1.3 min |
| ask-offline · desktop | w2 · Harness B | desktop | PASS | 31/31 PASS |  | ok | 3.7 min |
| shop-burst · desktop | w3 · Harness C | desktop | PASS | ALL PASS |  | ok | 0.9 min |
| undo-loop · desktop | w1 · Harness A | desktop | PASS | ALL PASS |  | ok | 2.4 min |
| sheet-frame · desktop | w3 · Harness C | desktop | PASS | 42/42 ALL PASS |  | ok | 3.8 min |

Waits with no baseline for local flag-off (not judged for speed; `--baseline`): shop-burst:phone L77 server has the top-up, undo-loop:phone L77 server has the top-up, version-walk:phone .ask-run, version-walk:phone L91 notice shows, version-walk:phone L93 notice hides, version-walk:phone L95 notice shows, version-walk:phone L100 notice hides, version-walk:phone L120 notice shows, app-wide:phone L75 sideways add on the List, shop-burst:desktop L77 server has the top-up, undo-loop:desktop L77 server has the top-up

**Final read-back (a reset per house):**

- w1 · 08:00:38 reset: PASS  Harness A bed555d7… at localhost:3000 — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w2 · 08:00:47 reset: PASS  Harness B c5efe7a7… at localhost:3000 — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_sho
- w3 · 08:00:56 reset: PASS  Harness C 8a80f811… at localhost:3000 — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lis
- w4 · 08:01:05 reset: PASS  Harness D 83258dab… at localhost:3000 — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · asks ["Five","Kid","Test","Wagon"] · staples 38 (kept) · storage cleared ["op_lan

_Skip rule: a head green on its last nightly is skipped, but every target runs at least weekly. Logs: /c/users/mr_dh/op-nightly/tools/harness/out/nightly on DESKTOP-G2T4FIC._
