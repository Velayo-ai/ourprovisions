Reported: 2026-12-25 19:03 ET · dev d268d16 · main a15a8b7 · re: calm List, one quiet line about money (SPEC_calm_list) · prompt 4fc31fb

# Pushed to dev without asking: calm List

Wording, layout and styling only; tier.js's verdict was PUSH. Nothing in saving, syncing, the database, sign-in or masking changed.

**Checks before the push**
- Jest: 2,288 of 2,288, with calm Home on.
- Clean calm build.
- Closest walk, budget-goal: 35 of 35 on that build.
- Looked at it at 375 px, at normal and the largest text size. The line fits beside Aisles / A–Z and + Add, wraps under itself when the figures are long, and nothing clips.
- The other 21 mapped walks are running against dev now; their results are appended below.

**Step 0's answers**
1. **Ways to set a price today:** Edit item (from a row's swipe in the add sheet or Browse), and the New item sheet's price. A List row's own swipe only removes. Nothing changed there.
2. **What reads the big line or a row's cost:** the walks budget-goal and calm-home (both updated). No analytics and no landscape view.
3. **Can the add sheet read the List's own total?** Not quite. The List's rows show the server's numbers, about one request behind a tap. So the add sheet uses the same prices, the same merging of shared items and the same words, on the quantities its steppers show. It moves within 60 ms of a tap, and the List says the same after Done.

**For the design chat**
- **The ×3's brown was 3.8:1 on the page, and L4 asks for 4.5:1.** So the ×3 and the cost now share a slightly darker brown, #7A6650 (5.0:1). The ×3 in the In cart row uses the same style, so it darkened too.
- **The new line keeps the status line's brown, as L2 says, and that is 3.8:1.** Using #7A6650 there too would be a one-line change.
- **With an event's pill picked, + Add still adds to the home's list.** So the sheet's line is about the home's list and its goal there.
- Totals under $10, or within $1 of the goal, show cents ("About $4.50 · $145.50 left"). That's the existing rounding (B3).
- A row with only its name keeps the height of two lines, with the name centred.

**Removed**
- The big line on the List, its bar and its styles. The Budget sheet keeps its own.
- The swipe to hide prices, and the code in the swipe row that only it used.
- "Getting to know your prices" and "8 of 9 priced", on the List only.
- "Added by you" under a List row.

**Walks still to write, once the look is settled:** the add sheet's line with + and −; an unpriced item on both; passing the goal; two people's "Added by"; an event's pill; the largest text size.

**Dan's phone walk**
1. Prices on, a goal set: open the List. One quiet line under "Our list"; tap it and the Budget sheet opens.
2. + Add, then tap + and − on a few items. The line under "Add to our list" follows. Done: the List says the same.
3. Your own items have no second line; someone else's say "Added by" and their name.
4. Turn prices off in Preferences: "3 items · 1 aisle", and no money anywhere.

**Next:** the trip total change from f7529f3, as its own push.
