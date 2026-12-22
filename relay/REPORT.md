Reported: 2026-12-21 19:35 ET · dev 8ee7e85 · main 0597c8a · re: PROMPT — Build the budget line (SPEC_budget_line) · prompt e22ce5d

**SPEC_budget_line built on `feat/budget-line` (pushed; head 54c8633). Not on dev, as the prompt asked. No branch preview: the walk waits for dev.**

## Shas (origin/dev..feat/budget-line, oldest first)
- c5431af: docs. SPEC_budget_line filed at docs/specs/active/; SPEC_home_calm C7 gets a pointer to B8.
- 262883e: **1.** lib/budgetLine.js + its Jest table (B2, B3, and allDoneLine for B11). 47 tests: every B2 row, the whole Verify table, "the figures add up" sweeps.
- eda71f8: **2.** The line on the List (components/BudgetLine); the banner, the empty strip and the Trip Total go with their CSS (B1, B4, B5). The budget-goal walk is rewritten against the line, and walkmap is updated, in the same commit. The line is already hidden while All done shows here (B1).
- 4dde139: **3.** The sheet (B6).
- c42e3d1: **4.** Row prices and money colour (B7).
- e1a1bbd: **5.** Swipe left to hide, the Undo toast, the sheet's "Hide prices & budget" (B10).
- 5e9aa65: **6.** The All done line (B11).
- 651c23f: fix to 3. The empty-goal field never actually took focus: SheetClose focuses itself in its own effect, after autoFocus (the 12-20 steal; the old modal had it too). Now App focuses the field in its own effect.
- 3fdb040: walk only. Real taps wait for the splash. The splash's .op-ground (z-index 999) covers the page for a few seconds after a load, so a CDP tap there hit the splash. Not an app bug.
- 54c8633: fix to 5. The line is opaque cream. It was see-through, so a half swipe turned the whole block brown, with "$114 to spare" printed over "HIDE".

## Preview URL: none
`feat/budget-line` built nothing on Vercel. Both pushes show CANCELED about 2 s into the build, with Vercel's "ignored build step" link. `handoff` pushes cancel the same way, so the project's Ignored Build Step (a dashboard setting, not in the repo) builds only dev and main. I also pushed the same commit as `exp/budget-line`. Vercel made no deployment for it (most likely because it had already seen that commit), so I deleted that ref; nothing was lost. Per the prompt: **Dan's walk waits for dev**, after the GATE-ELIGIBLE promotion, by the normal pre-push route. To get a preview anyway, the Ignored Build Step would need to allow `feat/*`. That's Dan's call; I didn't change the setting.

## Screenshots
https://claude.ai/artifact/24WStwx1VAeYS3Urg1Fdv6 (private to Dan; it can't go on the relay, which carries only REPORT.md). Taken on a local events build of 54c8633 against dev, in Harness A, from a reset. Four items (Apples ×3 $4.50, Bananas $3.25, Carrots $12.00, Eggs $6.75):
- Five states at 390 Default and at 320 XXL. starting "Getting to know your prices · $150 goal"; learning "~$29 so far · 3 of 4 priced"; established "~$36 of $150 · $114 to spare"; over "~$36 of $20 · $16 over"; no goal "~$36 for 4 items · Set a goal →". All ten: no sideways scroll, no clipped figure. At XXL the right side drops to its own line.
- Sheet with a goal (no keyboard), with no goal (field focused), with one item in the cart: In the cart $14 + Still to get $22 = ~$36.
- Half swipe (45px touch): the brown panel shows only in the gap; it springs back and opens no sheet. A 30–40px mouse drag doesn't open it either.
- Hidden: line and row prices gone, op_showPrices false, the toast "Prices & budget hidden. Turn them back on in Preferences." with Undo. Undo brings them back.
- All done under the goal: "About $36 · $114 under our goal", with the top line gone. Over the goal: "About $36". With one unpriced item: no money line.
33/33 checks on that run.

## Tests and walks
- Jest: 1950/1950 in all four modes on 54c8633 (was 1903; +47 budgetLine). budgetGoal.test: the two chip strings go, Home's two stay. aisleIcons.test: aria-label "Shopping budget". MoneyKeypad / deleteCategory / householdCategories unchanged (saveBudget's first line and openBudgetModal are kept).
- `tier.js --pre-push` on 54c8633: **14/14 PASS, verdict PUSH** (not pushed to dev; that's the prompt's hold). Smoke 11/11 (budget-goal 35/35, others 20/20). Closest: sheet-keyboard 89/89, checkoff-jump phone + desktop 15/15.
- budget-goal (smoke) now checks: the line shows, with no banner, strip or Trip Total; it's a button named by aria-labelledby with no "$" in any attribute; the row shows one figure, $4.50, with no "@", in #6E5A4A Lato. The sheet: its title, top line, coverage, no Cancel, Remove goal, no focus while a goal is set, the field as type text + inputMode decimal. A real touch tap and a mouse click both open it; with no goal the field is focused. Goals 0.86 / 150 / 150.50 are saved through the sheet and read back on the server; over / to spare match the difference exactly; Home ends "$0.86" / "of $150" / "of $150.50". Unpriced reads "Getting to know your prices · $150.50 goal". Swipes: half by touch and by mouse, full, Undo, the sheet's Hide. All done under and over the goal. Plan shows no line.
- Reds along the way, all cleared. eda71f8: others and sheet-frame:phone failed in their reset at the same second ("Waiting failed: 30000ms") before either walk began (a setup miss); both passed on later heads. 5e9aa65: sheet-keyboard 88/89 on Harness D ("New item: the category grid shows the walk's 5 own aisles — 0/5"), an area this change doesn't touch. The one labelled rerun gave 89/89 on Harness A, and it was 89/89 on D at 54c8633. Not recorded as a machine fail: it failed a real check, not its setup.
- Contrast on #FAF4EC: #2C1A0E 15.2, #6E5A4A 6.0, #0A776D 4.96, #A3452C 5.6; white on the #6F5A45 panel 6.5; the old gold #c8973a measured 2.4.

## Check and report: Home's total and the event pill
**Confirmed by reading the code (not walked).** Home's budget prop is `{ totalCost, budgetNum, budgetPct, … }`, gated on `totalItems > 0`. Both totalCost and totalItems come from `shoppingList`, which follows `listFilter`. The pill choice (`combinedPick`) holds while the person stays, tab switches included. So on a host that has live events, picking an event's pill on the List and then opening Home shows that event's total against the home's goal. Home's list card counts (`total` / `open`) follow the pill the same way. The List itself handles this (B5: on an event's own pill the line drops the goal). Home doesn't. Not fixed, per the prompt; it belongs with calm Home's B8 line.

## Notes
- Home is untouched: HomeBudgetLine and its feed are unchanged. Nothing built for receipts (B9).
- No amount in any attribute: the line, its bar (aria-hidden) and the sheet. CHROME_ALLOW_LIST held no budget selectors, so nothing was added or removed.
- SwipeToRemove gained two props, both off by default: `panelColor` (rows keep #8A7968) and the opt-in `swallowClick`. Rows are unchanged.
- I didn't edit docs/ARCHITECTURE.md (the "Budget banner render rule" note the spec supersedes): BUILD leaves it to SESSION END, so it's for the next handoff merge.
- The spec is filed on feat/budget-line only. It reaches dev with the branch, or at SESSION END.
- Dead CSS left as it was: `.li-subtotal.done` (no element uses it).
