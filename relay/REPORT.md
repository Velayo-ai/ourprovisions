Reported: 2026-12-19 14:13 ET · dev 03b5662 (local a69536b, 3 unpushed) · main 5271d0d · re: two small fixes before prod (typed built-in category names; the empty Staples view) · prompt eebfbef

**Status: RED, so not pushed, and prompt 105e71c not started** (Dan: "if anything in the current run is red, don't push and don't start the new prompt; wait for me"). Three local commits on dev; main and prod untouched; no migration.

**1. Typed category names (`2e393a5`)**
- Places that write an item's category:
  - useProvisions `adjustQty`'s insert (`insert_custom_catalog_item`). Its category comes from the + Add pill, the New item grid or the Browse taps, which are always a list's raw name.
  - `createCatalogItem` → `materializePendingIngredients` (`insert_custom_catalog_item`, deferred to Save). This is the MealSheet path.
  - `createCatalogItemNow` (the Ask form; grid only).
  - `lib/itemCategory.js` `.update({ category })` (Edit item; a select of the list).
  - Category rows themselves: `create_household_category` and `rename_household_category` (Manage categories). 101 already refuses built-ins there, on the client too.
- Free text reaches an item's category only through MealSheet:
  - its "Name the new category" field;
  - a Galley, import or gift draft's `ing.category`.
- MealSheet now makes every new item through one `createItem`, which maps the category with `typedCategoryName` (`lib/householdCategories`, beside `isBuiltInCategoryName`).
- The mapping uses the same set and the same key as 101's `lower(btrim(…))`. Examples:
  - "dairy" → Dairy
  - "  bakery & BREAD " → Bakery
  - "OTHER" → Other
  - "Breads" and "Bread & Desserts" pass through unchanged.
  - Inner double spaces aren't collapsed, matching the server.
- Jest:
  - every built-in and its label, in five spellings each;
  - pass-through names and empty input;
  - a MealSheet wiring check: `onCreateCatalogItem` has one call site, `createItem`.

**2. Empty Staples view (`c7d64a7`)**
- With ★ Staples on and nothing to show, the view reads "No staples yet. Tap ★ on anything you always buy." with a "Show everything" link that turns Staples off.
- "+ New item" is hidden in that state, through `emptyNote.noCreate`.
- The copy is fixed text (`STAPLES_EMPTY_NOTE` in `lib/oneAdd`) with no aria-label.
- The one-aisle intersection ("No Dairy staples yet. …") and every other empty state are unchanged.
- Jest: `staplesEmpty.test.js` renders ListPicker for the new state, the plain empty state, the one-aisle state and the non-empty state, plus App's wiring. Two of its tests fail on the old App.js.
- Harness (`a69536b`): rail-rule adds a Staples-alone block with the staples read faked empty, which checks:
  - before the tap: the aisles and "+ New item";
  - after it: the line and link, no "+ New item", not "Nothing here yet.", no aria-label;
  - "Show everything": Staples off, the aisles and "+ New item" back.

**Tests**
- Jest: 104/104 suites and 1787/1787 tests in all four modes. App.js lints clean; the one-add and events builds pass with CI=true.
- **One-add, 23 mapped walks (23 of 23 ran): 21 PASS, 2 FAIL.** rail-rule passed with the new block. The meal walks new-meal, meal-sections, week-card and home-card passed.
  - **meal-confirm-timing** first failed 11/13 ("measured: all three arrived", tBulk null) while four Jest runs were using the CPU. Its labelled rerun on an idle machine passed 13/13.
  - **meal-auto-add** failed 31/36 under load, then 34/36 on its labelled rerun.
    - Still failing: "all on hand" (meal F's card not on This Week about 3 s after Save), then the tidy left 1 open placement.
    - Diagnosis, beyond the labelled rerun:
      - pre-change build (b76b3a2): 36/36;
      - new build with a debug dump: failed (screenshot: F missing from This Week);
      - new build again: 36/36.
    - Overall: 3 fails and 1 pass on the new build, 1 pass on the old.
    - When F was missing, its placement turned up later (the tidy found it open). So the placement is arriving late, not being lost.
    - Nothing changed here runs when a meal is saved with an existing item: Lemons is added by "+ Add", which calls stageItem, not createItem. Even so, 4 runs against 1 is too few to clear the change.
- **Events, 7 mapped walks: 6 PASS, 1 FAIL.**
  - Passed: list-scroll 18/18, header-top 18/18, checkoff-jump 15/15, events-walk 52/52, household-events-walk 119/119, event-delete 12/12.
  - **categories-persist** failed 20/24: row 6, an empty category's delete wasn't gone on the server at read-back, no toast, then a 15 s wait for `.item-picker.open` timed out. The delete path (deleteCategory → deleteHouseholdCategory, categoryWriteError) calls nothing this prompt changed. No rerun yet.
- **Every red today was on worker 1 / Harness A;** the same walks passed on other houses or other runs. That suggests Harness A or dev latency, but it isn't proven.

**Not mapped:** tier.js ran the events smoke set because App.js:173 (the `typedCategory` const beside CATEGORY_LABEL) matches no line rule. walkmap.json isn't updated for it yet.

**Waiting for Dan:** push or not, a rerun of meal-auto-add and categories-persist (on a house other than A, or after a fresh look at A), and whether to start prompt 105e71c.
