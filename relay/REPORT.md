Reported: 2026-12-25 23:25 ET · dev 5926c89 · main a15a8b7 · re: look-and-feel batch, SPEC_calm_list L14 to L17 (spec 809a540)

**L14 to L17 are pushed to dev (5926c89), without asking, under the look-and-feel rules.** Build green (warnings as errors), 847 related tests green, no walks. The filed spec copy is replaced with 809a540's.

- L14: "Set a goal" is teal #0A776D on the List and the add sheet; "Estimate $10 ·" and the › stay brown. With a goal the whole line is brown.
- L15: the sheet is titled "Our goal", label "For each shopping trip", placeholder "150". With no goal: no total, no item count, no "Set a goal →", no cart split.
- L16: with a goal: the List's own words, the bar, "In the cart" / "Still to get" once something is checked. No "~", no "to spare".
- L17: "All N items have a price" is gone. The best-guess line sits above "Hide prices & budget", only when a typical price is used.

Choices: the title says "Our goal" for someone alone in a place too (the label used to say "Your goal"); "Everyone in {place} shares this goal." still shows only when the place has more than one person. Over the goal, the words stay brown as on the List and only the bar turns red-brown.
Owed at "settled": the walks that read the old sheet.
