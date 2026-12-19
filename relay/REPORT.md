Reported: 2026-12-18 19:35 ET · dev 1ff602d · main 5271d0d · re: quick-add's "Add '…' to" chooser: keyboard away, built-in labels in full

# Quick-add aisle chooser: keyboard away, full labels. NOT PUSHED

Three local commits sit on origin/dev 12ebb69. Main and prod are untouched. No migration.

## What changed
- **4e151f0, app:**
  - Tapping the aisle pill blurs the search field (search.inputRef) before the "Add “…” to" sheet opens. The keyboard goes away, the view has the whole screen, and the sheet's title is no longer clipped. The keyboard stays away after a pick or a cancel; a tap on the field brings it back.
  - feeder.aisles uses categoryLabel instead of categoryRailLabel. The sheet now reads "🍞 Bakery & Bread", as New item and Edit item do. The pill on the + Add row uses the same list, so it reads "Bakery & Bread" too. The chip rail keeps the short "Bakery" (CATEGORY_RAIL_SHORT is unchanged).
- **3aa0dd0, harness (aisle-sheet):**
  - The keyboard emulation now drops the keyboard when the field blurs, as iOS does.
  - Part B now expects: the field blurred when the sheet opens, the view full height, and the title wholly visible and unclipped.
  - New checks: the sheet reads "Bakery & Bread" (never the bare "Bakery"), and the rail (before typing) reads "Bakery". A pick leaves the keyboard away.
  - The swipe check runs only when the full-height list overflows; part A, on a short phone, still covers the scroll.
- **1ff602d, test:** aisleIcons.test.js pinned the old categoryRailLabel line; it now pins categoryLabel.

## Tests
- **Jest**, four modes: 1774/1774 each. New: the pill blurs before opening, and the sheet uses the full label while the rail keeps the short one. ESLint is clean, and both builds passed with CI=true.
- **Mapped walks** (tier.js, Incubate, local builds of this head):
  - **one-add:** 14/14 PASS. aisle-sheet 18/18; the full-height list fit without scrolling, so the B swipe check was skipped and part A covered the scroll. Also polish, feeder-rail, rail-swipe, vf-head, rail-desktop, return-add, search-rank, view-filter, picker-frame, sheet-frame, meal-head, item-head and sheet-keyboard.
  - **events:** list-scroll, header-top and checkoff-jump (phone), 3/3 PASS.

## For Dan's phone walk
On a real iPhone: tap the pill and the keyboard should drop with the whole "Add “…” to" title in view. Pick Bakery & Bread, then tap + Add.

## Noted, not changed
The pill's aria-label is "Aisle: <label>. Change the aisle". For a household's own category, that puts its name in an aria-label, which the categories spec's privacy rule doesn't allow. This was already there before this change.

## Push
`git log origin/dev..dev`: 4e151f0, 3aa0dd0, 1ff602d. Waiting for Dan's yes to push dev.
