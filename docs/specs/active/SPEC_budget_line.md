# SPEC_budget_line.md — One quiet budget line on the List

**Status:** Approved in design (design chat 2026-12-21, Dan: "I like this, let's spec so we can build this"). Not built.
**Scope:** OurProvisions 1.0. Client only. **No DB change, no migration, no RPC.**
**Mockup:** the Design canvas "OurProvisions budget — calm refresh" (https://claude.ai/artifact/AsPT7hD6NbRxB5P4pWbjEB, private to Dan). Every value needed to build is written here.
**Builds on:** `lib/budgetGoal.js` (goalAmount), SPEC_home_v1_essentials D1 / D7, SPEC_global_text_size.
**Closes on the roadmap:** the "Budget sheet + the money-gold decision" row, and the List half of "Budget A". Home's half ships with calm Home (B8).

## Why

1. **Two budgets on one screen.** With prices on, the List shows the dark ESTIMATED TOTAL banner on top and the gold Trip Total box at the bottom, with the same numbers.
2. **"Left" can be false.** An item with no price counts as $0 in `totalCost`. With 9 of 13 priced, the banner says "$64.00 left" and the Trip Total says "✓ $64.00 under". Neither is known.
3. **The look predates the app's current style.**

**Principle:** budgeting is a by-product of shopping, not a chore. Our list should feel like our list, not our bill.

## Decisions

**B1. One budget surface on the List: the compact line.**
- It sits between the List's header (with its status line) and what follows (event pills, notes, aisles). It scrolls away with the list. Not sticky, no card, no background.
- **Removed:** the `.budget-banner` block, the empty-list "Set Budget" strip, and the `.list-total` Trip Total box, with their CSS (`.budget-*`, `.set-budget-btn`, `.list-total`, `.lt-*`).
- The banner therefore also leaves Plan and Browse. No budget figure shows there.
- It renders only when `showPrices` is on and `totalItems > 0`. An empty list shows nothing, so the goal is edited once the list has an item.
- Same line in Aisles and A–Z. **Hidden while the All done card shows** (`shopAllDone`): B11's line says it there, once.

**B2. "To spare" must be true.** The state comes from a new pure helper, `src/lib/budgetLine.js`:
`budgetLine({ total, priced, items, goal })`. The first match wins:

| # | State | Condition | Left | Right | Bar |
|---|---|---|---|---|---|
| 0 | none | items = 0 | — | — | — |
| 1 | over | goal set and total > goal, **whatever is priced** | **~$163** of $150 | **$13 over** | full, over colour |
| 2 | starting | priced × 2 < items | Getting to know your prices | $150 goal, or **Set a goal →** | no |
| 3 | learning | priced < items | **~$86** so far | 9 of 13 priced | no |
| 4 | established | all priced, goal set | **~$112** of $150 | $38 to spare | total ÷ goal |
| 5 | no goal | all priced, no goal | **~$112** for 13 items | **Set a goal →** | no |

- **Priced** = price > 0. A merged row (E23) is priced only when every one of its parts is. Count the same rows as `totalItems`.
- Why over beats everything: if the known prices alone pass the goal, it's true however many are missing.
- Why no bar while learning: its length would claim progress we can't know.
- One unpriced item is enough to hold back "to spare" (it could be the $40 roast).
- Singular: "for 1 item".
- **The "~" always shows** on a total. These are remembered prices, not a receipt.
- There is no "nearly there" warning colour. $9 to spare reads as calmly as $38.

**B3. Figures always add up.** The three figures on a line are formatted together:
- **Whole dollars** when the goal is whole (or not set), total ≥ $10, and the difference is ≥ $1. Round the total, then derive the difference from the *rounded* total, so 150 − 112 = 38 on screen.
- **Cents for all three** otherwise (a goal of $0.86, a $4.50 list, $0.30 over).
- The goal itself is always written by `goalAmount`. Exactly on the goal reads "$0 to spare" (or "$0.00" when in cents).
- "Over" is judged on exact amounts, before rounding.

**B4. The bar is clay, not teal.** The Wrap up bar's teal already means trip progress; two teal bars on one screen would say two different things.

**B5. Events.**
- **All** pill: unchanged from today, the total of every row shown against the home's goal.
- **An event's own pill:** the home's goal doesn't apply to an event's list. Run the helper with no goal, omit "Set a goal →", and draw the line as plain text (not tappable).
- When the open place **is** an event, it uses that place's own `budget_goal`, as today.

**B6. Tap the line → the Budget sheet.** The existing modal and its state (`openBudgetModal`, `saveBudget`, `clearBudget`), restyled. Top to bottom:
1. Title **Shopping budget** (the `.modal h2` rule), the standard `SheetClose`.
2. The same state from the helper, larger. The bar follows the same rule as the line.
3. Coverage, one line: "All 13 items have a price" / "9 of 13 items have a price".
4. **Only when `checkedCost` > 0:** two rows, "In the cart" and "Still to get". Same format as the total, and they must sum to it.
5. A hairline, then the label **Our goal for a trip** and the `$` field. The input stays type text, inputMode decimal, with the "e.g. 150.00" placeholder.
6. "Everyone in {place} shares this goal." The name is masked (`.op-name`). Solo household: omit this line.
7. **Save**, full width. Below it, **Remove goal** as a text button, only when a goal is set.
- **Autofocus the field only when no goal is set.** With one set, people open this to look, and the keyboard would cover the numbers.
- The old subtitle ("Get alerts when…") goes: no such alert exists.
- No Cancel button; the × and the backdrop close it, as now.

**B7. List row prices go quiet.**
- One figure per row, the subtotal ("$4.50"), beside the existing ×3. The "@ $1.50" line goes.
- Money text is no longer gold (`#c8973a` measures about 2.3:1 on cream): `.li-subtotal` becomes Lato; Browse's `.item-subtotal` changes colour only.

**B8. Home: today's line stays; calm Home gets the new one.**
- **Today's Home is not touched by this build.** `HomeBudgetLine` and what feeds it (`budgetPct`, `overBudget`, `budgetRemaining`, `hasEstimatedPrices`) stay.
- **Calm Home uses the same helper. This amends `SPEC_home_calm` C7**, and is built with calm Home on `exp/calm-home`, not here. One Lato line under "{n} things to get", above "Open list →": no bar, no box.
  - established: **~$112** of $150 · $38 to spare (turquoise `#0E7470`)
  - over: **~$163** of $150 · $13 over (`#A3452C`)
  - learning: **~$86** so far
  - starting, or no goal set: nothing.
- It is a status, not a link: no arrow, not tappable. "Open list →" leads to the line that is.
- C7's gate is unchanged (prices on, a goal set, a non-empty list), so B10's swipe hides it here too.

**B9. What waits for receipts.** Not built and not hinted at now: "Scan a receipt →" in the starting state, and "Based on your recent shopping trips". Don't ship a control that does nothing.

**B10. Swipe left on the line to hide prices and budget** (Dan, 2026-12-21).
- Same gesture, same feel and same thresholds as a List row: reuse `SwipeToRemove` with only `onRemove`, label **Hide**. The panel behind it is brown `#6F5A45`, not a red or a delete colour: nothing is lost.
- It turns off the existing **Show prices & budget** setting (`setShowPrices(false)`, `op_showPrices`). One switch, so the line, the row prices and Home's budget line all go together. It's this device only, and the goal and every price stay saved.
- Toast: **"Prices & budget hidden. Turn them back on in Preferences."** with **Undo**, about 6 s. Undo turns the setting back on.
- To show it again later: Preferences › Show prices & budget, as today. Nothing on the List hints at it once it's hidden.
- **A swipe is not a tap:** releasing a swipe, finished or not, must never open the sheet. A vertical drag still scrolls the page.
- **Without a swipe** (keyboard, screen reader, mouse): the sheet ends with a text button **Hide prices & budget**, which does the same thing and closes the sheet.
- On an event's own pill the plain-text line swipes the same way.

**B11. One line on All done** (Dan, 2026-12-21).
- On the "All done." card, under "{n} items · {m} minutes" and above "We're learning how you shop this store.":

| Condition | Line |
|---|---|
| Prices on, every item priced, total under the goal | About **$112** · $38 under our goal |
| Prices on, every item priced, over the goal, exactly on it, or no goal set | About **$163** |
| Any item without a price, or prices off | nothing |

- **Why over says only the amount:** this is the celebration. It doesn't scold, and the List already said "over" while there was still time to act on it.
- "About", not "~": this is a sentence, and it's still an estimate until receipts.
- Same helper and the same rounding (B3). On an event's own pill: the amount only (B5).
- Solo household: "under your goal". The sheet's label (B6) follows: "Your goal for a trip".
- Status text, not tappable. Nothing changes in how wrap-up works: still two motions, the "Trip wrapped" toast carries no money, and the early wrap-up sheet is unchanged.

## Look

| Part | Value |
|---|---|
| Line block | margin-top 14px, padding 10px 0 12px, full width, whole block is the button |
| Total | Lato 700, `ts(19)`, `#2C1A0E` |
| Words beside it, neutral right side | Lato 400, `ts(15)`, `#6E5A4A` |
| "to spare" | Lato 400, `ts(15)`, `#0A776D` |
| "over" | Lato 700, `ts(15)`, `#A3452C` (replaces `#e05c5c`, no ⚠) |
| "Set a goal →" | Lato 700, `ts(15)`, `#0A776D` |
| All done line | Lato 400, `ts(15)`, `#6E5A4A`; amount bold `#2C1A0E`; "under our goal" `#0A776D`; margin-top 8px, centred, wraps |
| Bar | 4px, radius 2, margin-top 9px, track `#E8DDCE`, fill `#A0724A`, over fill `#A3452C`, today's 0.4s width transition |
| Row price | Lato 400, `ts(14)`, `#6E5A4A`, right-aligned |
| Sheet total / side text | `ts(28)` bold / `ts(16)`; bar 6px |
| Sheet field | 48px tall, border 1.5px `#D8BF94`, radius 10, fill `#FFFDF9`, text `ts(18)` |
| Save | 48px tall, radius 24, `#2C1A0E` on `#FAF4EC` text, Lato 700 `ts(16, 0.8)` |
| Remove goal | 44px tall, Lato 700 `ts(14, 0.8)`, `#6E5A4A` |

- Left and right share one baseline row that **wraps**: at XXL the right side drops below, nothing shrinks or clips.
- The bar's transition is off under `prefers-reduced-motion`.

## Accessibility and privacy

- The line is a real `<button>`, at least 44px tall. "Set a goal →" is text inside it, not a second button.
- **No amount in any attribute.** Session replay copies attributes verbatim, so name the button with `aria-labelledby` pointing at its own visible text plus a fixed "Shopping budget" (`.sr-only`), as WrapUpBar does. The bar is `aria-hidden`.
- Don't add the line or the sheet's figures to `CHROME_ALLOW_LIST`. Remove retired selectors from it if any are listed.

## Files

- `src/lib/budgetLine.js` + `budgetLine.test.js` (new).
- `src/components/BudgetLine.js` (new): draws the helper's answer, used by the line and the sheet's top.
- `src/App.js`: B1, B6, B7, B10, B11.
- **Tests that read App.js's source and will need to follow:** `lib/budgetGoal.test.js` (the two chip strings go; Home's two stay), `aisleIcons.test.js` (the sheet's aria-label becomes "Shopping budget"). `MoneyKeypad.test.js`, `deleteCategory.test.js` and `householdCategories.test.js` rely on `saveBudget`'s first line and the name `openBudgetModal`: keep both.
- `tools/harness/local/budget-goal.js` (**in the smoke set**) reads `.budget-banner` and `.budget-goal-section .set-budget-btn`. Rewrite it against the line and the sheet in the same commit, keeping its goal cases (0.86, 150, 150.50) and its server checks. Update the `lines` pattern in `walkmap.json`.
- `docs/specs/active/SPEC_home_calm.md`: C7 gets a pointer to B8.
- `docs/ARCHITECTURE.md`: the "Budget banner render rule" note is superseded.

## Verify

**Jest, `budgetLine`:** every row of the B2 table, plus:

| total | priced / items | goal | Expect |
|---|---|---|---|
| 112.00 | 13/13 | 150 | ~$112 of $150 · $38 to spare |
| 112.40 | 13/13 | 150 | ~$112 of $150 · $38 to spare |
| 86.00 | 9/13 | 150 | ~$86 so far · 9 of 13 priced, never "to spare" |
| 163.00 | 6/13 | 150 | over: $13 over |
| 150.30 | 13/13 | 150 | ~$150.30 of $150 · $0.30 over |
| 150.00 | 13/13 | 150 | on the goal, not over |
| 0.45 | 1/1 | 0.86 | ~$0.45 of $0.86 · $0.41 to spare |
| 0 | 0/5 | 150 | Getting to know your prices · $150 goal |
| 112.00 | 13/13 | none | ~$112 for 13 items · Set a goal → |

**Harness:** 320 / 375 / 390 at Default and XXL, no sideways scroll, no clipped figure; contrast ≥ 4.5:1 for every text colour above.

**Dan's phone walk:**
1. Prices on, a mixed list: one budget on the screen, reading "so far · N of M priced".
2. Price the last item: it turns to "to spare" and the bar appears.
3. Set a goal below the total: "over", in clay red.
4. Tap the line: the sheet opens with no keyboard; change the goal, Save, and the line follows.
5. Check two items off: the sheet shows In the cart / Still to get, and they add up.
6. Plan: no budget. Home: its line is as before.
7. Swipe the line left: line and row prices go, and the toast shows. Undo brings them back. Swipe again, then turn them on in Preferences.
8. A half swipe springs back and doesn't open the sheet.
9. Check off everything, all priced, under the goal: All done reads "About $X · $Y under our goal", and the line at the top is gone.
10. The same with one unpriced item: All done says nothing about money.

## Rollback

Client only: revert the commit, or Vercel Instant Rollback after a promotion.

## Out of scope

Receipts; "under your usual trip"; building Home's line (calm Home does); money in the early wrap-up sheet or the "Trip wrapped" toast; Browse's placeholder "$3.00" prices; price entry; history or charts.

**Check and report, don't fix here:** `totalCost` follows the List's event pill, so Home's budget line may show an event-only total when that pill was last selected.

## Settled (Dan, 2026-12-21)

- One unpriced item holds back "to spare". Revisit only if "so far" shows too often in real use before receipts.
- Plan and Browse lose their budget banner.
- The All done line (B11).
