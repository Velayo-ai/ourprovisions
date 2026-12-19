Reported: 2026-12-19 11:17 ET · dev 03b5662 (local; origin/dev 1ff602d) · main 5271d0d · re: the aisle pill's aria-label (no category name) + the chooser title's name in the primary ink

**Pushed first, on Dan's yes:** dev 12ebb69..1ff602d (the chooser's keyboard-away + full labels). Vercel dpl_8YeWv6qr7R2eyWMgXAUwZgArkFPC READY; dev serves main.e87840b8.js.

**Three new commits, local, not pushed** (main and prod untouched, no migration):

- **5198fa7, aisle pill accessibility.** The pill no longer has an aria-label. Its accessible name is its visible text (the aisle), and "Change the aisle" is a fixed, visually hidden hint linked by aria-describedby. A household's category name no longer sits in an attribute.
  Search across App.js and the components: the pill was the only aria-label built from a category name. The others are fixed text, item names, the household or host name, or counts. A Jest guard now fails if any dynamic aria-label there mentions a category or aisle. Checked that the guard catches the old pill line.
- **b76b3a2, chooser title.** In "Add “…” to", the quoted name is in the primary ink and "Add" / "to" stay muted (#8a7a60), at the same font and size.
  **Colour note:** the prompt named #2B1D14, which appears nowhere in the app. The app's primary text colour is #2C1A0E (95 uses), so I used that. They're near-identical. Say if you want #2B1D14 exactly.
- **03b5662, harness.** aisle-sheet checks that the pill has no aria-label and that its hint reads "Change the aisle". It also checks the title: the name computes to rgb(44, 26, 14), the rest to rgb(138, 122, 96), one font size.

**Tests:**
- Jest: 1776/1776 after the aria commit, 1777/1777 after the title, each in all four modes. App.js lints clean; both builds pass with CI=true.
- One-add, mapped walks: 13/13 PASS.
  - sheet-frame:phone 47/47
  - picker-frame:phone 8/8
  - vf-head 12/12
  - meal-head 10/10
  - item-head 10/10
  - sheet-keyboard 28/28
  - feeder-rail 17/17
  - rail-swipe 10/10
  - **aisle-sheet 20/20** (the two new checks)
  - rail-desktop 12/12
  - return-add 20/20
  - search-rank 17/17
  - view-filter 18/18
- Events, mapped walks: list-scroll 18/18, header-top 18/18, checkoff-jump 15/15.
- No reruns. All four houses' read-backs were clean.

**For Dan's phone walk:**
- In the chooser, the item's name reads darker than "Add" / "to".
- With VoiceOver on, the pill reads its aisle name, then "Change the aisle".
