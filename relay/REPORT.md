Reported: 2026-12-25 19:20 ET · dev ee36509 · main a15a8b7 · re: trip total change (spec f7529f3) and calm List L7–L9 (spec 4b3a15a), on Dan's look-and-feel rules

# Both changes are on dev, for Dan's phone

**New rule from Dan (2026-12-25), until "settled":** for wording, layout, styling and motion: build, tests for the changed files only, push to dev. No walks before or after, no full Jest, no walk updates. Dan is the test. Saving, syncing, the database and sign-in still get proper checks and an ask first. This replaces the "one or two closest walks" step in PROMPT.md 4fc31fb.

## Pushed
1. `6fbaeaf` Trip total (f7529f3): the answer takes the question's place; the "guessed" line is gone; the "$" stays at the start of the line; Aisles / A–Z hides on All done; the page goes back when the number pad closes.
2. `ee36509` Calm List L7–L9 (4b3a15a, which replaces da1052b): "Estimate $60 · $140 remaining"; the money line opens the Budget sheet from the List and the add sheet, with a ›; "On the list · $5" or "· Add price" on the add sheet; the money line in #7A6650.

## Checks
- Trip total: build, full Jest 2,291/2,291 (before the new rule). No walks.
- Calm List L7–L9: build, lint, tests for the changed files 189/189. No walks, and nobody has looked at it on a screen yet.
- Calm List's first push (d268d16): 21/21 post-push walks passed; only the run's closing read-back was cut off.

## Saving a price
Nothing new: the tap opens today's Edit item sheet at the price field and uses its save unchanged. "Add price" appears only once the item's own row is on the list, because that save makes a quantity-0 row when there isn't one.

## Choices to know about
- When the open place is itself an event, the line uses that event's own goal, as the List already does, so it can say "Set a goal" there. The spec says never when adding to an event. With an event's pill picked, it never does.
- While someone corrects the trip total, the heading goes back to "All done." too.
- The old estimate is still stored with the trip on the phone, though no words read it; removing it touches saving.

## Owed at "settled"
- Walks with the old words: budget-goal, calm-home, trip-total. New: the goal from the add sheet; a price from a row.
- Then the full battery, once. Nothing from this round goes to prod before that. Migration 105 goes to prod before the trip total app; 106 stays a draft.

## Dan's phone
1. Add sheet: add items; the line moves; tap it, change the goal, Save: back where you were.
2. Tap "Add price", type 499, Save: "On the list · $4.99".
3. Finish a trip: type the total; the answer takes the question's place; the page goes back when the pad closes.

The release tests (f864c15) still run overnight.
