Reported: 2026-12-22 00:06 ET · dev 2054d16 · main 0597c8a · re: two small fixes from Dan's budget walk ("No prices yet"; Home's budget strip off)

**Pushed to dev without asking** (VERDICT: PUSH on 2054d16). dev 0515d21 → 2054d16, 3 commits. Vercel dpl_7xkUDpe7rVZc… serves bundle main.87ca2987.js: "No prices yet" ×1, bs-split-none ×2, home-budget ×0, aria-label "Budget" ×0.

**1. Budget sheet, "Still to get" (SPEC_budget_line B6), dfe5276**
- Items left, none with a price: "No prices yet", quiet ink #6E5A4A, regular weight. Nothing left: $0.00 as before. Some of the items left priced: their amount, as before.
- How "none priced" is read: items are left and their amount is $0 (cartSplit gets `left`, returns still: null). A partly priced merged row (Events) carries an amount, so it shows it, and In the cart + Still to get still sum to the total.
- Jest: three cases in lib/budgetLine.test.js, cents and whole dollars each.

**2. Home's budget strip removed, both views (back with calm Home, B8), 95cb54b + 2054d16**
- Gone: the bar, its "$X of $Y" / "over" text, and its divider (.home-budget's border-top). No restyle; the list line's own rule stays.
- Code deleted (only the strip used it): HomeBudgetLine, .home-budget* CSS, Home's `budget` prop, budgetPct / overBudget / budgetRemaining / hasEstimatedPrices, the goalAmount import in App.js.
- Tests and walks: EventCountdownCard.test drops the prop; budgetGoal.test's source check now asserts the strip is absent (it required Home's "of / over $goal" before); budget-goal walk stages b/c/d now check Home has no strip, no bar, no "of $goal" text; walkmap maps the removed lines to budget-goal.

**Pre-push on 2054d16:** Jest 1953/1953 in all four modes. 14/14 walks PASS: budget-goal 35/35, one-add 35/35, others 20/20, toasts 14/14, vf-head 17/17, categories-persist-short 10/10, meal-head 10/10, item-head 10/10, picker-frame phone 8/8 + desktop 4/4, meal-auto-add-short 5/5, cold-shop 4/4, wagon phone, shop-burst phone. No unmapped hunks.
- An earlier run on dfe5276 alone was RED and is void: its Jest ran on the tree while the Home edit was in progress (events-on caught budgetGoal.test, fixed in 2054d16), and budget-goal ran the new Home checks against a build that still had the strip (3 FAILs, each naming the strip it found, "$4.50 of $150"), which shows the new check bites.

**Post-push:** 11 walks against dev, detached; they append below (household-events-walk ×2, toast-place, sheet-frame ×2, sheet-keyboard, list-scroll, header-top ×2, checkoff-jump ×2). Simulated keyboard on 5 of them: not evidence for look and feel.

**For Dan's phone:** the sheet with items left unpriced ("No prices yet"), and Home with a goal set (no strip, nothing left behind where it was), phone and desktop.

## Post-push walks — dev 2054d16 · 2026-12-22 00:12 ET · 9 PASS, 2 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (11), against dev, both views** · build events · target remote · 0515d21..2054d16 · 4 workers
Why: after the push: fixed forward on dev, never blocking
Simulated keyboard (not evidence for look and feel — Dan's phone): toast-place, sheet-frame:phone, sheet-frame:desktop, sheet-keyboard, list-scroll:phone
Mapped on other builds (the nightly covers them): --build one-add: home-card
Covers 3 commits (0515d21..2054d16): 2054d16, 95cb54b, dfe5276
Changed files (7): src/App.js, src/EventCountdownCard.test.js, src/lib/budgetGoal.test.js, src/lib/budgetLine.js, src/lib/budgetLine.test.js, tools/harness/local/budget-goal.js, tools/harness/walkmap.json
Notes: src/App.js:89 imports only; src/App.js: 12 hunk(s) by line rules; src/EventCountdownCard.test.js: tests (Jest); src/lib/budgetGoal.test.js: tests (Jest); src/lib/budgetLine.test.js: tests (Jest); tools/harness/local/budget-goal.js: harness (Jest); tools/harness/walkmap.json: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | household-events-walk | phone | usual | src/App.js:1441 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14) |
| 2 | household-events-walk | desktop | desktop | src/App.js:1441 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14) |
| 3 | toast-place | — | usual | src/App.js:10097 → toasts / notices / errors (by its context) |
| 4 | sheet-frame | phone | usual | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 5 | sheet-frame | desktop | desktop | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 6 | sheet-keyboard | — | usual | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 7 | list-scroll | phone | usual | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 8 | header-top | phone | usual | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 9 | header-top | desktop | desktop | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 10 | checkoff-jump | phone | usual | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |
| 11 | checkoff-jump | desktop | desktop | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |

- dev serves 2054d16 (static/js/main.87ca2987.js)

**Ran 11 walks in 8.4 min on 4 workers (their summed walk time 26.0 min) — 9 PASS, 2 FAIL.** The whole run: 9.2 min (Jest first).

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| household-events-walk · phone | w1 · Harness A | usual | PASS | 119/119 PASS |  |  | 7.2 min |
| household-events-walk · desktop | w1 · Harness A | desktop | FAIL | (no RESULT line) |  |  | 0 min |
| toast-place | w3 · Harness C | usual | PASS | [simulated keyboard] 19/19 ALL PASS |  | ok | 0.6 min |
| sheet-frame · phone | w2 · Harness B | usual | PASS | [simulated keyboard] 55/55 ALL PASS |  | ok | 3 min |
| sheet-frame · desktop | w3 · Harness C | desktop | PASS | [simulated keyboard] 64/64 ALL PASS |  | ok | 3.9 min |
| sheet-keyboard | w4 · Harness D | usual | PASS | [simulated keyboard] 89/89 ALL PASS |  | ok | 1.1 min |
| list-scroll · phone | w2 · Harness B | usual | PASS | [simulated keyboard] 18/18 ALL PASS |  |  | 2.2 min |
| header-top · phone | w3 · Harness C | usual | PASS | 23/23 ALL PASS |  |  | 1.7 min |
| header-top · desktop | w4 · Harness D | desktop | PASS | 24/24 ALL PASS |  |  | 1.7 min |
| checkoff-jump · phone | w4 · Harness D | usual | PASS | 15/15 ALL PASS |  |  | 4 min |
| checkoff-jump · desktop | w2 · Harness B | desktop | FAIL | 0/1 FAIL |  |  | 0.7 min |

Waits with no baseline for remote events (not judged for speed; `--baseline`): toast-place:phone .item-picker.open, toast-place:phone [role=dialog][aria-label="View and filter"], toast-place:phone [role=dialog].op-cat-sheet input[aria-label="Category"], sheet-frame:phone .meals-feeder.open, sheet-frame:phone .rv-edit, sheet-frame:phone .item-picker.open, sheet-frame:desktop .meals-feeder.open, sheet-frame:desktop .rv-edit, sheet-frame:desktop .item-picker.open, sheet-keyboard:phone .item-picker.open, sheet-keyboard:phone .meals-feeder.open

**Final read-back (a reset per house):**

- w1 · 05:11:16 reset: PASS  Harness A bed555d7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS A" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w2 · 05:11:28 reset: PASS  Harness B c5efe7a7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w3 · 05:11:37 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w4 · 05:11:47 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38

## Post-push walks — dev 2054d16 · 2026-12-22 00:28 ET · 1 PASS, 1 FAIL

**Tier: FAST-DEV POST-PUSH — the rest of the mapped walks (11), against dev, both views** · build events · target remote · 0515d21..2054d16 · 4 workers
Why: after the push: fixed forward on dev, never blocking
Simulated keyboard (not evidence for look and feel — Dan's phone): toast-place, sheet-frame:phone, sheet-frame:desktop, sheet-keyboard, list-scroll:phone
Mapped on other builds (the nightly covers them): --build one-add: home-card
Covers 3 commits (0515d21..2054d16): 2054d16, 95cb54b, dfe5276
Changed files (7): src/App.js, src/EventCountdownCard.test.js, src/lib/budgetGoal.test.js, src/lib/budgetLine.js, src/lib/budgetLine.test.js, tools/harness/local/budget-goal.js, tools/harness/walkmap.json
Notes: src/App.js:89 imports only; src/App.js: 12 hunk(s) by line rules; src/EventCountdownCard.test.js: tests (Jest); src/lib/budgetGoal.test.js: tests (Jest); src/lib/budgetLine.test.js: tests (Jest); tools/harness/local/budget-goal.js: harness (Jest); tools/harness/walkmap.json: harness (Jest)

| # | walk | view | Chrome | why chosen |
|---|---|---|---|---|
| 1 | household-events-walk | desktop | desktop | src/App.js:1441 → E26 the countdown card on Home: its line, its button, its state (live, never started, shopped), its place above or below the list card (Home polish, prompt dc1e776; design review 2026-12-14) |
| 2 | checkoff-jump | desktop | desktop | src/App.js:10097 → sheets / modals / the desktop frame (by its context)<br>src/App.js:12675 → sheets / modals / the desktop frame |

- dev serves 2054d16 (static/js/main.87ca2987.js)

**Ran 2 walks in 10.2 min on 4 workers (their summed walk time 10.2 min) — 1 PASS, 1 FAIL.**

| walk | worker · house | Chrome | result | summary | retry | speed | time |
|---|---|---|---|---|---|---|---|
| household-events-walk · desktop | w1 · Harness A | desktop | FAIL | 112/113 FAIL |  |  | 6.2 min |
| checkoff-jump · desktop | w2 · Harness B | desktop | PASS | 15/15 ALL PASS |  |  | 4 min |

**Final read-back (a reset per house):**

- w1 · 05:25:00 reset: FAIL  net::ERR_SSL_PROTOCOL_ERROR at https://dev.ourprovisions.velayo.ai/?rs=1797917099461#/home
- w2 · 05:27:56 reset: PASS  Harness B c5efe7a7… at dev.ourprovisions.velayo.ai — the app shows "HARNESS B" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w3 · 05:28:07 reset: PASS  Harness C 8a80f811… at dev.ourprovisions.velayo.ai — the app shows "HARNESS C" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
- w4 · 05:28:18 reset: PASS  Harness D 83258dab… at dev.ourprovisions.velayo.ai — the app shows "HARNESS D" ✓ · open trips 0 · list rows 0 · meals 0 · open placements 0 · custom items 0 · hidden 0 · saved categories 0 · asks ["Five","Kid","Test","Wagon"] · staples 38
