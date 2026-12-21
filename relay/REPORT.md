Reported: 2026-12-21 10:23 ET · dev 8f84eb4 · main 0597c8a · re: 23093b7 follow-up — price digit pad (cents entry kept), goal chip shows cents · prompt c75e58a

# Prompt c75e58a — price digit pad, goal with cents: ON DEV

Pushed dev f9f7dda..8f84eb4 (Dan's yes). Deployment dpl_Fz5vVgN6XCxbFnMDkRsBJCLDwRop READY; dev serves **main.c0705d78.js** (was main.1a122b21.js), carrying 8f84eb4. Bundle markers: inputMode "numeric" ×3 (the price fields), "decimal" ×1 (the budget); the goal chip calls goalAmount; no toFixed(0) left. Prod main 0597c8a untouched. UI only: no migration, data, RLS, auth, sync or offline change.

## What changed
1. **Price fields: the digit pad, no "."** (a651c9f). inputMode="numeric" on the Browse row's inline price, New item and Edit item. Cents entry unchanged (450 reads $4.50). The budget stays type="text" inputMode="decimal". Known and accepted: "399" is $3.99 in a price, $399 in the budget.
2. **The goal reads with its cents** (f73a123). Checked on dev first: My Test Household's budget_goal is **0.86** (dev system identifier 7642734024280108049), so the 4¢ was display only; the math is unchanged. New lib/budgetGoal goalAmount(): whole dollars when the goal is a whole dollar ($150), cents when it isn't ($0.86, $150.50; the "$151" expectation is superseded). Used everywhere the goal shows: the Shop goal chip, the empty-list "Budget: $X" chip, and Home's line ("of $X" / "over $X"). The empty-list chip is beyond the two places the prompt named, but it shows the same goal.
3. **New walk budget-goal** (264c309): in the Budget sheet on the phone view, it types 0.86 / 150 / 150.50 and checks the server value, the chip, left/over = goal − total exactly, and Home's line; then puts the goal back as found. Mapped (lib/budgetGoal.js + App.js's budget lines) and added to the one-add and events full sets. 8f84eb4 corrects one walk-map entry's wording only.

## Tests (local builds at 8f84eb4)
- Jest, 4 modes: 1894/1894 ×4.
- Events build (main.8649f55e.js), phone + desktop: 6/6 PASS. budget-goal 15/15, list-scroll 18/18, header-top 18/18 + 19/19, checkoff-jump 15/15 + 15/15.
- One-add build (main.dfc5f6cf.js), phone + desktop: 8/8 PASS. sheet-keyboard 89/89, sheet-frame 55/55 + 64/64, picker-frame 8/8 + 4/4, vf-head 17/17, meal-head 10/10, item-head 10/10.
- No reruns.

## Phone card for Dan (dev, hard-refresh first)
1. New item → tap Price: the digit pad, **no "." key**. Type 450 → $4.50.
2. Set the budget goal to 0.86: the banner's chip reads **"$0.86 GOAL"**, and the "left" figure is $0.86 minus the total.

Stopped at dev.
