Reported: 2026-11-28 18:03 ET · dev 1c9e548 · main e93b265 · re: both View & filter sheets — no list/grid choice, one ORGANIZE label, Meals type chips as aisle chips with no All, no + New meal · prompt: none (asked directly in Claude Code)

# Done on exp/one-add (255c4b2), as its own push after the Home one (d356962, relay b3282ef), which had already gone out. The preview rebuilt and the full harness set passes on it. dev and main are unchanged.

## The change (flag on; flag off unchanged)
- **Both sheets:** the list/grid choice is gone ("Show items as" / "Show meals as", "A list · A grid"); the toolbar toggles it. The first section is one label, ORGANIZE, in the sheet's section-label style.
  - **List:** By category / A–Z. With the flag on, the card reads "A–Z" instead of "Alphabetically", to match Meals. Flag off keeps "Organize items" / "Alphabetically".
  - **Meals:** By type / A–Z.
  - **Applying:** a pick applies at once, as before.
- **Meals sheet:**
  - **Type chips:** they use the List sheet's aisle-chip style (`cat-pill`, glyph + name, the same "on" state). There's no "All" chip; none selected means all.
  - **Picking:** a tap picks one type and a second tap clears it. It stays one type at a time, the rail's rule.
  - **Manage:** the section and its "+ New meal" are gone. That was the section's only item, so the sheet is now Organize → Filter (From, History, Type) → Clear / Show N meals. "+ New meal" stays in the feeder itself.
- **The List sheet's Filter and Manage sections are unchanged.**
- **Screenshots:** `qa/one-add/sheet-list.png` and `qa/one-add/sheet-meals.png` (local, untracked).

## Harness
- **`local/view-filter.js` (new, 10/10):**
  - **List:** no list/grid choice; the first label ORGANIZE (uppercase) with By category / A–Z; then Filter and Manage; A–Z applies at once.
  - **Meals,** on faked reads (8 meals, all eight types; writes aborted):
    - no list/grid choice; ORGANIZE with By type / A–Z; no Manage and no "+ New meal";
    - the type chips have exactly the List sheet's aisle-chip class, with a glyph, one per type, no "All", none selected;
    - a tap on Lunch turns it on and "Show" counts 1 of 8; a second tap clears it and the count is back to 8.
- **Updated:** `one-add`'s sheet shapes (List: Organize → Filter → Manage; Meals: Organize → Filter) and `meal-sections`' wording ("Organize offers By type / A–Z").
- **Jest:** the Meals sheet render (order, no grid/list, no Manage or New meal, chip markup, picked state) and the List sheet's source (the ORGANIZE label, "A–Z", the flag-off label kept).

## Tests
- **Jest:** 1422/1422 with the flag off, and 1422/1422 with it on.
- **Push:** exp/one-add only, d356962 → 255c4b2 (one commit).
  - **git ls-remote before:** dev 1c9e548, main e93b265.
  - **After:** dev 1c9e548, main e93b265, both unchanged.
- **Preview:** `dpl_BvHqu1oQTVWPagH1BJmdbVsM91bG`, READY, built from 255c4b2.
  - Bundle `main.e176e011.js`.
  - The app on the alias shows the build tag "dev · 255c4b2".

**Full harness set on the preview:**

| Check | Result |
|---|---|
| view-filter | 10/10 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| rail-swipe | 10/10 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 24/24 |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | 4/4 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| picker-frame | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |

- **one-add's Meals sheet step** is skipped there because the test house has no meals. `view-filter` covers that sheet on faked reads.
- **Test house read back afterwards:** 0 live list rows, 0 live meals, 0 open placements, 0 custom catalog items, 0 open shopping sessions.
