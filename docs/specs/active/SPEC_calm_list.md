# SPEC — Calm List: one quiet line about money

*Design chat, 2026-12-25 (Dan). Status: approved to build on dev. Destination: `docs/specs/active/`. Code read at dev `12df431`. Client only, no migration.*
*Amends `SPEC_budget_line` B1, B4, B7 (how a row's cost is written) and B10. Its helper, the Budget sheet and calm Home stay.*

## Why

Dan, looking at three items on the List: "should expense be so loud in this view?" Money was there six times: a bold total, the goal, "to spare" in teal, a bar, and a price on every row. And the place where people decide what to buy, the add sheet, said nothing about it: "being cost aware is more important when you build your list than when you are shopping the list."

## Decisions

| # | Decision | Why |
|---|---|---|
| L1 | **One line under "Our list", in the spot of today's status line.** Prices on: the estimate and what's left. Prices off: "3 items · 1 aisle", as today (Dan). | One spot, and it says whichever is useful. |
| L2 | **Quiet:** the status line's own size and brown. No bold, no teal, no red, no bar. | Aware, not stressed (Dan, 2026-12-22). |
| L3 | **The same money words on the add sheet,** in place of its subtitle, changing as items are added. | That's where every choice is still open. |
| L4 | **No price on any row of Our list** (Dan, 2026-12-26; replaces the quiet row cost of 2026-12-25). A row is its name, "Added by" when it's someone else, and the ×3. The money is the one line at the top. A price is seen and changed in Edit item. | "When Elly looks at it she will likely wonder why does this item show a price and others don't." Most prices are now our guesses, so a price column would be mostly gaps, or mostly guesses that look like facts. Prices stay in the background in 1.0. |
| L5 | **The full picture is one tap away:** the line opens the Budget sheet, which keeps its bar, its split and "to spare". | Nothing is lost. |
| L6 | **"Added by" shows only when it was someone else** (Dan): "Added by Helen", never "Added by you". | You know what you added. |
| L7 | **The goal can be changed from either place** (Dan, 2026-12-25). The money line is a button on the add sheet as well as on the List, and both open the same Budget sheet. A small "›" at its end says it can be tapped. | You think about the goal while you build the list, not only afterwards. A quiet brown line doesn't look like a button without the mark. |
| L8 | **"Estimate $60 · $140 remaining"** (Dan, 2026-12-25; replaces "About $60 · $140 left"). | Aware, "not intimidated, frustrated, depressed or confused": a simple note. "Estimate" says it's a guess; "remaining" can't be read as a target to spend up to. |
| L9 | **The add sheet's rows show no price, and nothing to tap for one** (Dan, on his phone, 2026-12-25; an earlier version had "On the list · $5" and "Add price"). A price is set by swiping the row there and choosing Edit, as before. Never on Our list. | The summary at the top is enough while adding. A price or "Add price" under every item asks for work. |
| L10 | **"On the list" goes from any add-sheet row that shows the − 1 + stepper.** The row is its name and the stepper. | The stepper already says it. |
| L11 | **The "added here" tag goes from the screen;** what it records stays. | You know what you added; "Added by Helen" covers the rest. |
| L12 | **"Where are you shopping?"** until a store is set, then "Shopping at Market Basket". | "Shopping at Set store" isn't a sentence. |
| L13 | **iPhone Safari mustn't resize our text:** `-webkit-text-size-adjust: 100%` and `text-size-adjust: 100%` on `html`. | On Dan's phone it enlarged plain text by about 30% and left buttons alone, so equal sizes didn't match. Text size in Preferences is how people choose. |
| L14 | **"Set a goal" is teal in the money line**, under "Our list" and on the add sheet: #0A776D, same size and weight as the rest. "Estimate $10 ·" stays #7A6650. Once there's a goal the whole line is brown again. (Dan 2026-12-25) | Teal means "you can do this". It's the one thing on the line to do, and it goes away once done. |
| L15 | **The sheet never offers the goal twice.** "Set a goal →" leaves the Budget sheet: the field is right there. With no goal the sheet is: title **"Our goal"**, the label "For each shopping trip", the field, "Everyone in {place} shares this goal.", Save, "Hide prices & budget". No big "~$10 for 2 items" and no "All 2 items have a price". The placeholder is "150", not "e.g. 150.00". (Dan 2026-12-25) | They came to type one number. "Goal" is per trip; "budget" is kept for 2.0 (GLOSSARY_money). |
| L16 | **With a goal,** same title and field, and above them the List's own words, "Estimate $60 · $140 remaining" (or "$13 over goal"), the thin bar, and "In the cart" / "Still to get" once something is checked, as now. No "~" and no "to spare". | One set of words for one number. |
| L17 | **"Some prices are our best guess. To set your own, swipe an item while you're adding."** stays, small, above "Hide prices & budget", only when a typical price is in the estimate. "All N items have a price" goes in every case. | It's the one line there that tells people something they can do. |

## 1. The words (prices on)

First match wins. The goal is $200.

| When | The List | The add sheet |
|---|---|---|
| Nothing on the list, a goal | no line, as today | "$200 goal" |
| Nothing on the list, no goal | no line, as today | "Set a goal" |
| No item has a price, a goal | "3 items · $200 goal" | "$200 goal" |
| No item has a price, no goal | "3 items · Set a goal" | "Set a goal" |
| Over the goal, priced in full or not | "Estimate $213 · $13 over goal" | the same |
| Some items have no price | "Estimate $15 so far" | the same |
| Every item priced, a goal | "Estimate $15 · $185 remaining" (exactly on it: "$0 remaining") | the same |
| Every item priced, no goal | "Estimate $15 · Set a goal" | the same |

- Every line that opens the Budget sheet ends with "›" (L7), hidden from screen readers.
- **Never "remaining" while an item has no price:** it could be the $40 roast.
- An event's own pill, or adding to an event: the home's goal doesn't apply, so "Estimate $15", never "Set a goal". Nothing priced there: the counts line on the List, "What do we need?" on the add sheet. Plain text, no "›".
- Figures come from `lib/budgetLine` (B3), so they always add up. Add the new words there as pure functions with tests; the sheet's own words don't change.
- "Getting to know your prices" and "8 of 9 priced" leave the List. The Budget sheet already says "8 of 9 items have a price".

## 2. The List

- With a goal or prices on, the line is a button: 44 px tall as a tap area without pushing the header apart. It opens the Budget sheet. On an event's pill it's plain text, as now.
- The line must fit beside Aisles / A–Z and + Add at 375 px at the normal text size; at larger sizes it wraps under itself and never clips.
- **The swipe to hide prices goes** with the big line. "Hide prices & budget" stays in the Budget sheet and in Preferences.
- **Added by (L6):** a row you added has no second line, and its name sits centred on the row. A merged row that you and someone else both added names only the others. The item's details can still say who added it, you included. Row height and tap areas don't shrink.
- While All done shows there's no line (`SPEC_trip_total` P12).
- **No row cost (L4),** in Aisles, A–Z, the In cart row, an event's rows or a merged row, whoever set the price. Every price still counts in the line at the top. The ×3 keeps its place at the right edge, and screen readers hear no price.
- Prices off: `listStatusLine` exactly as today.

## 3. The add sheet

- The total is the list being added to, the one the List would show, and it moves with every + and −.
- It counts what's already on the list as well as what was just added.
- It takes the place of the subtitle's count of what was added this time. Prices off: the subtitle as today.
- **A row (L9, L10):** name and stepper; no price, no "On the list", no second line. The name sits centred and the row keeps its tap height. Screen readers still hear "on the list" with the name. Rows without a stepper, and other pickers, keep their words.
- No colour, no message when it passes the goal: only the words change.
- **Tapping it (L7)** opens the Budget sheet over the add sheet. The number pad and the keyboard never fight: the search keyboard closes first. Save or × comes back to the add sheet exactly as it was: same search text, same scroll, same items, the line already showing the new goal. The search keyboard doesn't reopen by itself.
- "Hide prices & budget" in that sheet turns the line back into "What do we need?" at once.
- Other places that use the same sheet (a meal's ingredients, staples, Ask) keep today's subtitle.
- Screen readers: the line is polite, and says a new total only after a pause of about 1 s, so quick taps don't talk over each other.

## Privacy

The figures are masked in session replay as every price is. No amount in any attribute; the button keeps a fixed accessible name plus its own text.

## Step 0, before building

1. Every way to set a price today (swipe a row, Edit item). For the report only; nothing changes there.
2. What else reads the big line, or the text of `.li-subtotal`: walks, analytics, landscape view.
3. Whether the add sheet can read the List's own total without a second calculation.

If any of these contradicts the spec, report before building. Otherwise go on.

## Verify

**Jest:** every row of the table; the cent edges of over; singular "1 item"; an event's pill; prices off unchanged.

**Walks**

| Case | Expect |
|---|---|
| Three items at $5, goal 200 | "Estimate $15 · $185 remaining"; no bar; no price on any row |
| Add an item with no price | "Estimate $15 so far" on both |
| On the add sheet, + on a $28 item | The line changes at once; Done shows the same words on the List |
| Pass the goal | "Estimate $213 · $13 over goal", same colour as before |
| Three at $5, and one at $4.99 | "×3 $15" and "$4.99" |
| On the add sheet, swipe an item, Edit, price 4.99, save | The row looks the same; the line at the top counts it; the List's row looks the same too |
| An iPhone, portrait, then turned sideways and back | The same sizes as before turning; names match the List's |
| A trip open, no store | "Where are you shopping?"; tapping it picks a store |
| On the add sheet, tap the line, change the goal to 150, Save | Back on the add sheet as it was; the line uses 150; the List and a partner's phone do too |
| New household, first list: open the add sheet | "Set a goal ›" |
| Tap the line | The Budget sheet, unchanged |
| Prices off | "3 items · 1 aisle"; the add sheet as today; no money anywhere |
| New household, no prices, no goal | "3 items · Set a goal"; the tap opens the sheet |
| An event's pill | No goal, no "Set a goal" |
| You added one item, a partner added another | No second line on yours; "Added by Helen" on theirs. On the partner's phone, the other way round |
| 375 px wide; then the largest text size | Fits; then wraps, nothing clipped |

**Dan's phone:** build a list from the add sheet with prices on and watch the line; then prices off.

## Out of scope

Automated estimates (2.0). Calm Home. Plan. The In cart row.

## Rollback

Revert the commit.
