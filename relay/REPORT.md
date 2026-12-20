Reported: 2026-12-19 23:40 ET · dev b0b66e9 (local 5da5836, 2 unpushed) · main 5271d0d · re: push the toast commits; (1) Bakery's icon (1dbe75c part 3); (2) This Week's load, report only · prompt 1dbe75c

## Pushed: the 4 toast commits
- dev 5b4f1ba..b0b66e9. Deploy dpl_GaHBoJ7Z… is READY; the dev alias serves main.e02fd475.js, which carries b0b66e9 and the toast host.

## (1) Bakery's icon: built locally, not pushed
- **I could not reproduce it.** Dev showed 🍞 on the Bakery chip before this change.
- **The data has no odd spellings of built-ins.** Neither dev nor prod (read-only query) stores a legacy spelling of a built-in category. The bread-like names that do exist are households' own categories ("Breads", "Bread & Desserts", "Baking"), and those correctly show 📦.
- **So the fix is hardening.** 78ab113 replaces the one icon lookup with a single resolver: each built-in maps to its own icon by
  - its raw name, full label or short label ("Bakery", "Bakery & Bread"),
  - in any case or spacing,
  - with or without a leading emoji.

  Own aisles still get 📦.
- **New tests: src/builtInIcons.test.js, 16 tests.** They check every built-in on every surface:
  - New item's grid, Edit item's picker and its read-only line, and ListPicker's aisle heads (rendered);
  - the rail, the Aisles chips and the chooser (pinned in source);
  - "Your categories" lists own categories only;
  - every `categoryGlyph(` call is checked.

  Nine of the 16 fail on the old App.js.
- 5da5836 is a lint fix in that test file.
- **Results:**
  - Jest: 106/106 suites, 1,816/1,816 tests in all four modes.
  - One-add mapped walks: 10/10 PASS (polish, feeder-rail, rail-swipe, aisle-sheet, vf-head, rail-desktop, return-add, search-rank, view-filter, picker-frame).
  - Flag-off picker-frame: 8/8 PASS.
  - Events: no walks map to this change.

## (2) This Week's load: report only, nothing changed

**The main finding is a correctness bug, not just speed.** `loadPlacements` reads every placement the household has ever had, with no filter and no order. PostgREST caps any response at 1,000 rows.
- On Harness A the reply is **206 Partial Content, `0-999/1127`**, ordered by meal_id. supabase-js treats that as success.
- So a placement whose meal_id sorts past the cut never reaches the client. On A today that is about 11% of new meals: the card never shows on This Week / Home, and `appendPlacement` takes its max sort_order from rows it can't fully see.
- This matches A's failed run (meal-auto-add 32/36 on the old build). "Auto Empty" was planned at rank 1,017 of 1,106 by meal_id, past the cut, and the run's two "no ingredients … never Add to list" checks failed on that card.
- The glow FAIL's missing meal ranked about 975 by my count. The cut doesn't clearly explain that check.
- A gets worse every run. Placements are never removed: a deleted meal's placement is closed as skipped and kept forever, and the harness reset leaves them too.

**What each meal or placement read does:**

| read (useProvisions unless noted) | deleted / closed rows? | index | notes |
|---|---|---|---|
| meals + meal_ingredients embed (fetchMeals, 2 s poll on Home/Plan) | Deleted meals: filtered on the server. Deleted ingredients: **sent and dropped on the client** (prod max 93 in one household). | meals: partial (household_id) where deleted_at is null, used | The ingredient lookup by meal_id is a **seq scan**. The only meal_id index is partial (deleted_at is null), and the embed doesn't filter on that column, so the index can't be used. Now ~1 ms over 3.4k rows; it grows with every household's ingredients. |
| meal_placements (loadPlacements, 2 s poll) | **All rows, open and closed, including those on deleted meals.** At rest every row on the harness houses is dead: A 1,127, B 289, C 143, D 236. | pkey (household_id, meal_id), used | Hits the 1,000 cap (above). The client uses closed rows for the next sort_order and for "cook changed" detection, so an open-only filter alone would change behaviour. |
| meal_cooks (loadCooks) | All cooks, including cooks of deleted meals | (household_id, cooked_at desc), used | Explicit `.limit(1000)`, newest first, so a cut drops only the oldest. |
| meal_cooks for one meal (App.js recipe view) | n/a | same index | Fine. |
| meal_photos | deleted_at is null on the server | partial indexes, used | Fine. |
| list_item_meals provenance | Deleted list items and deleted meals filtered on the server | pkey (list_item_id, meal_id) + meal_id | Fine at current sizes. |

**Where A's time goes: RLS, not the index.**
- The `meal_placements_select` policy calls `is_member_of(household_id)` on every row. It is a SECURITY DEFINER SQL function with two EXISTS subqueries, so it isn't inlined and runs once per row.
- DB time for the placements read (EXPLAIN ANALYZE, warm):

  | | under RLS | without RLS |
  |---|---|---|
  | A, 1,127 rows | 47–54 ms | 1–2 ms |
  | B, 285 rows | 12.6 ms | — |

**Measured end to end** (as each house's signed-in user, REST from this machine; median of 15, then the browser's own poll reads over 12 s on Home):

| house | placements rows | bytes | REST median | browser poll median | open-only read | meals read | cooks read |
|---|---|---|---|---|---|---|---|
| A | 1,000 (of 1,127) | 195 KB | 157 ms | 149 ms | 59 ms | 56 ms | 51 ms |
| B | 289 | 56 KB | 82 ms | 83 ms | 48 ms | 54 ms | 57 ms |
| C | 143 | 28 KB | 67 ms | 70 ms | 57 ms | 54 ms | 49 ms |
| D | 236 | 46 KB | 75 ms | 72 ms | 56 ms | 55 ms | 52 ms |

- On A the poll moves about 195 KB every 2 s on Home and Plan.
- The same read filtered to open rows costs what B's does.

**Prod, read-only:** 37 households.
- At most 22 placements in one household (21 closed, 11 on deleted meals).
- At most 20 deleted meals.
- Nobody is near the cap. This is a harness-house problem today, and a real one later: every household's placement rows only grow.

**Ways to fix it (not done, your call):**
- Read open placements only, plus the max sort_order from one ordered `limit 1` read (already written in `appendPlacement`'s fallback).
- Or order the read and page it.
- Make the membership check cheaper. It runs once per row and costs about 45 ms of A's 50; a policy form that checks the household once per query would remove most of that. This touches RLS, so it would need a migration and the full set.
- Give meal_ingredients a full (meal_id) index, or filter the embed on `deleted_at is null`.
- Harness: have reset delete placements on deleted meals in the harness houses, or rebuild A. Until then A's timing walks stay flaky.

## Asking
Push dev b0b66e9..5da5836 (78ab113 the icon resolver, 5da5836 its lint fix)?
