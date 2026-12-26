Reported: 2026-12-26 00:23 ET · dev d23006d · main a15a8b7 · re: category name field 16 px with prices off; list of other fields under 16 px

**Pushed to dev (d23006d), without asking, under the look-and-feel rules.** The name field on New category and Edit category is 16 px or more with prices on or off. Build green; 26 tests green (the category sheet and the shared card). No walks. Tests ran one at a time at low priority; the overnight release tests were not touched.

**Other fields under 16 px at the normal text size (nothing changed)**

| Where | Field | Size |
|---|---|---|
| New item | Item, Price for one | 15.2 |
| Edit item | Item, Price for one, Category list | 15.2 |
| New place | Place | 15.2 |
| New ask / Edit ask | Who's picking?, What are they picking?, Find or add an item | 15.2 |
| Meal sheet | Meal, where the recipe came from, ingredient search, recipe steps | 15.2 |
| Delete category | "Move them to" list | 15.2 |
| Edit place / Edit event | Place / Event | 15.2 |
| Galley | the ask box | 15 |
| Meal library | Search our meals | 15 |
| Browse | Search your catalog | 15 |
| Store question | Store | 15 |
| No-shop note | the text line (Where to?) | 15 |
| Give a meal | the note | 14 |
| Welcome | Place | 15 |
| Welcome | Invite link or code | 14 |

Only at the smallest text size: the add sheet's and meals feeder's search (15.3), the name in Profile (14.4). Browse's inline price is 13.1 but nothing opens it any more.

Note: the page's viewport tag has maximum-scale=1, which normally stops iOS zooming into small fields. So these may not zoom today; the iPhone decides.
Most are one shared style (.modal-input), so one line would fix them; the other styles need a line each.
