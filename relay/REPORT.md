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
