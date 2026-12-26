Reported: 2026-12-25 23:34 ET · dev 7cc1524 · main a15a8b7 · re: look-and-feel batch, SPEC_trip_total P18 (spec 9edd626)

**P18 is pushed to dev (7cc1524), without asking, under the look-and-feel rules.** Build green (warnings as errors); tests for the changed files and every test that reads App.js green (1,348). No walks. The filed spec copy is replaced with 9edd626's.

- Home: one teal link, "How was the last trip? →", last in the Shopping list section's own row, in every state of the list ("Open list →", "Add items →" or "+ Add items" before it). It wraps under them at large text sizes.
- A tap opens today's question and amount line just under the row; the field takes the focus inside that same tap, which is what iOS needs to raise the pad. The link leaves the row while the question is open.
- Left with nothing typed, it's the link again 0.4 s later, and never while a finger is down, so nothing moves under a tap or mid-swipe. A typed number is kept as before and shows line 1. Swiping the open question away works as before.
- When it asks and who it asks: unchanged. All done and the Wrap up sheet: unchanged.

The pad rising on the first tap needs a real iPhone to confirm.
Owed at "settled": the trip-total and budget-goal walks, which look for the open box.
