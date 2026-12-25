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
| L4 | **Each row keeps its cost, quieter** (Dan, 2026-12-25; an earlier draft removed it): "$15", not "$15.00", in the same size and brown as the ×3. Cents show only when there are any ("$4.99"). The add sheet's rows show none. | The total says there's a problem; the row says where. In 1.0 people typed these prices and need to see them. |
| L5 | **The full picture is one tap away:** the line opens the Budget sheet, which keeps its bar, its split and "to spare". | Nothing is lost. |
| L6 | **"Added by" shows only when it was someone else** (Dan): "Added by Helen", never "Added by you". | You know what you added. |

## 1. The words (prices on)

First match wins. The goal is $200.

| When | The List | The add sheet |
|---|---|---|
| Nothing on the list | no line, as today | "What do we need?" |
| No item has a price, a goal | "3 items · $200 goal" | "What do we need?" |
| No item has a price, no goal | "3 items · Set a goal" | "What do we need?" |
| Over the goal, priced in full or not | "About $213 · $13 over" | the same |
| Some items have no price | "About $15 so far" | the same |
| Every item priced, a goal | "About $15 · $185 left" (exactly on it: "$0 left") | the same |
| Every item priced, no goal | "About $15 · Set a goal" | "About $15" |

- **Never "left" while an item has no price:** it could be the $40 roast.
- An event's own pill, or adding to an event: the home's goal doesn't apply, so "About $15", never "Set a goal". Nothing priced there: the counts line.
- Figures come from `lib/budgetLine` (B3), so they always add up. Add the new words there as pure functions with tests; the sheet's own words don't change.
- "Getting to know your prices" and "8 of 9 priced" leave the List. The Budget sheet already says "8 of 9 items have a price".

## 2. The List

- With a goal or prices on, the line is a button: 44 px tall as a tap area without pushing the header apart. It opens the Budget sheet. On an event's pill it's plain text, as now.
- The line must fit beside Aisles / A–Z and + Add at 375 px at the normal text size; at larger sizes it wraps under itself and never clips.
- **The swipe to hide prices goes** with the big line. "Hide prices & budget" stays in the Budget sheet and in Preferences.
- **Added by (L6):** a row you added has no second line, and its name sits centred on the row. A merged row that you and someone else both added names only the others. The item's details can still say who added it, you included. Row height and tap areas don't shrink.
- While All done shows there's no line (`SPEC_trip_total` P12).
- **A row's cost (L4)** is the row's total, quantity × price, as now. Its text stays at 4.5:1 or more on the page. An item with no price shows nothing there. Prices off: none.
- Prices off: `listStatusLine` exactly as today.

## 3. The add sheet

- The total is the list being added to, the one the List would show, and it moves with every + and −.
- It counts what's already on the list as well as what was just added.
- It takes the place of the subtitle's count of what was added this time. Prices off, or nothing priced: the subtitle as today.
- No price on its rows, no colour, no message when it passes the goal: only the words change.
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
| Three items at $5, goal 200 | "About $15 · $185 left"; no bar; "$5" on each row |
| Add an item with no price | "About $15 so far" on both |
| On the add sheet, + on a $28 item | The line changes at once; Done shows the same words on the List |
| Pass the goal | "About $213 · $13 over", same colour as before |
| Three at $5, and one at $4.99 | "×3 $15" and "$4.99" |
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
