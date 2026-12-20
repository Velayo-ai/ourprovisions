Reported: 2026-12-20 02:41 ET · dev 5da5836 (local b9fdd47, 5 unpushed) · main 5271d0d · re: No read may silently drop rows: fix This Week's placements read, audit every read for the 1,000-row cap, keep Harness A as the aged house · prompt ff32fda

**Before starting:** `git log origin/dev..dev` was empty; the two Bakery icon commits were already on dev.

**Summary:** all five commits are on local dev, not pushed. Jest passes in all four modes, and A now passes the timing walks it used to fail.

## The commits (local, unpushed)
| commit | what |
|---|---|
| f9be620 | `lib/readCap.js`: the shared guard. Covered by 11 Jest tests. |
| d05a22b | **1. This Week's placements read.** Its own commit. |
| 65a0404 | **2. The audit:** the guard wired into 14 reads, plus one trivial fix. |
| 555c375 | **3. Harness A is the aged house on purpose** (harness README + houses.json). |
| b9fdd47 | **walkmap.json:** the new libs are mapped and escalate as data paths. |

## 1. Placements read (d05a22b)
- **What the server sends now:** open placements (not cooked, not skipped) on live meals (`meals!inner`, `deleted_at is null`), plus placements cooked in the last 24 h. All filtering is on the server, in `lib/placementsRead.js`. Skipped rows and older cooks stay on the server.
- **Why keep the last day's cooks:**
  - They carry the ✓ Cooked afterglow, which reads `placements[id].cookedAt`.
  - They are how the 2 s poll notices a partner's cook (`cookChanged` reloads the cook log).
  - Before this, both came from the closed rows.
- **It can't reach the cap by design:** it returns at most the board plus a day's cooks.
- **It is paged anyway,** in meal_id order through `readAllPages`, so a reply of exactly 1,000 rows is never taken as complete.
  - If it ever fills 20 pages, it sends a `read_truncated` span.
  - The board then merges what came back and drops nothing.
- **Index:** no new index is needed. The plan drives from `idx_meals_household` (live meals) and `meal_placements_pkey`. I measured about 5 ms of DB time on both A and B under RLS, compared with 47–54 ms on A and 12.6 ms on B for the old read.
- **Screens that still need a closed placement:** one. The recipe view's plan anchor reads a closed placement's `planned_at` (it fell back to the last cook before 063).
  - It now has its own read in App.js: one row by key (`meal_placements` where household and meal match, `maybeSingle`). It returns at most one row, so it doesn't need paging.
  - The tags wait for it, as they already wait for the cook reduce.
  - If a card is closed while the view is open, the view keeps the last planned_at it saw, so the anchor doesn't flicker.
  - Nothing else uses closed rows. History, logbook and stats read `meal_cooks`, not placements.
- **Sort order:** `appendPlacement` now takes max+1 over the open rows and the last day's cooks. A new card still lands after every open card. The server-side fallback (max over all rows) is never lower, so planning order is kept across devices.
- **Jest (`lib/placementsRead.test.js`):**
  - the exact filter chain;
  - a reply of exactly 1,000 rows triggers the next page;
  - 1,127 rows come back whole;
  - `loadPlacements` is the read's only caller and treats a truncated read as a merge;
  - every other `meal_placements` read in the app is `maybeSingle`.

**Before and after, measured as each house's signed-in user (REST median of 15; the browser's own 2 s poll on Home):**

| house | old read: rows / bytes / REST | new read: rows / bytes / REST | browser poll, old build (12-19) → new build |
|---|---|---|---|
| A | 1,000 of 1,127 (206, cut) / 195 KB / 168 ms | 0 / 2 B / 66 ms | 149 ms → **82 ms** |
| B | 289 / 56 KB / 79 ms | 0 / 2 B / 52 ms | 83 ms → 86 ms |
| C | 143 / 28 KB / 70 ms | 0 / 2 B / 55 ms | 70 ms → 90 ms |
| D | 236 / 46 KB / 75 ms | 0 / 2 B / 57 ms | 72 ms → 80 ms |

A's poll now costs the same as B's. The old read still returns 1,000 rows on A because it's measured directly, for comparison; the app no longer sends it.

## 2. The audit: every read in src/ that returns rows
- **What I covered:** 56 table reads, plus 8 RPCs that return row sets. Single-row reads (`maybeSingle`, `single`, `limit(1)`) and writes are left out of the table.
- **The cap applies to top-level rows only.** The project's max-rows on dev is 1,000 (`206 0-999/1127`, 2026-12-19); prod is assumed to be on the Supabase default, also 1,000. Embedded child rows (e.g. a meal's ingredients) aren't capped.
- **Growth rates** come from prod's busiest household, which is 0.73 years old (read-only query): 204 custom items, 701 list events, 89 trips, 6 cooks, 5 photos, 13 live meals, 24 live list rows.

| read (where) | table, filter | most rows for one household after years | can hit the cap? | done |
|---|---|---|---|---|
| This Week placements (hook `loadPlacements`) | meal_placements: open plus 24 h cooks, live meals | the board (≈10–30) | no, by design | **fixed (1)**, paged + guard |
| meals (hook `fetchMeals`) | meals: live, every kind; ingredients embedded | the recipe library (prod max 13) | not in practice; nothing enforces a bound | guard; **trivial fix: the embed now filters `meal_ingredients.deleted_at is null` on the server** |
| meal_ingredients per meal (hook ×2) | live, one meal | that meal's ingredients | no | — |
| meal_cooks (hook `loadCooks`) | all cooks, newest first, `.limit(1000)` | every cook ever: 1,000 after ~4 years of daily cooking | **yes**, against its own limit; a cut drops the oldest cooks' counts and "made before" | guard (1000); **proposal P5** |
| meal_cooks for one meal (App recipe view; lib/cooks resolveCookId) | one meal | that meal's cooks | no | — |
| meal_photos (hook) | live, newest first | one per cook photo, growing with cooks | **yes**, over years; a cut drops the oldest | guard; **proposal P4** |
| meal_cook_ratings (hook) | `.in(cook ids)` | ids × members | no | — |
| meal_gifts (hook) | one meal, not revoked | a few | no | — |
| list_item_meals provenance (hook) | links on live list items to live meals | the list | no | — |
| list_item_meals per meal (App recipe; lib/mealLinks ×2) | one meal's links, archived included (one list row per item) | that meal's ingredients | no | — |
| catalog_items, global (hook ×3: load, join, refresh) | the seed, live | prod 50, dev 38 | only if the seed passes 1,000 | guard |
| catalog_items, custom (hook ×3) | the household's own, live | **prod 204 after 0.73 y, so about 1,000 in ~3.5 years** | **yes** | guard; **proposal P3** |
| catalog_items `.in(ids)` (hook) | the ids passed | ids | no | — |
| user_hidden_items (hook) | per user | at most the catalog | only with the catalog | guard |
| household_staples (hook) | per household | at most the catalog (prod max 15) | only with the catalog | guard |
| household_item_photos (hook) | live | at most the catalog | only with the catalog | guard |
| household_categories (hook) | per household | tens | no | — |
| category_avg_prices (hook) | per category | about 7 | no | — |
| get_list_items_for_household(s) RPC (hook poll) | live list rows (one row per item, so at most the catalog), for up to 10 places | prod max 24 | only if a list passes 1,000 | guard (also stands in for the wrap-up's pending-id reads, which have the same bound) |
| list_items pending (hook ×3, wrap-up) | pending, live | the list | no (same bound as the list) | — |
| list_item_events, checked-by (hook) | `.in(bought ids)`, newest first, `.limit(500)` | that trip's checks, plus older events of those items | against its own limit, rarely: newest first, so a cut drops older events | guard (500) |
| list_item_events, recipe view (App) | one meal's linked items, newest first, `.limit(500)` | every check of those items ever: prod rate ~960 a year per household, so a meal made often passes 500 in ~1 year | **yes**, against its own limit | guard (500); **proposal P6** |
| list_item_contributors (hook) | `.in(live list ids)` | list × members (prod max 16) | no | — |
| get_list_removals RPC (hook) | 30-day window, `limit 200` | items removed in a month | against its own limit, rarely | guard (200) |
| provision_cycles, last trip for the Home place cards (App) | closed trips across the user's places, newest first, `.limit(200)` | **A has 788 trips** | **yes**: a place with 200+ trips newer than another place's last trip hides that place's last-shopped date | guard (200); **proposal P7** |
| provision_cycles open (hook ×5) | open, `limit(1)` | 1 | no | — |
| shopping_sessions open / recent store names (hook) | open; store names `limit 50` | a few / top 50 by design | no (the 50 is an intentional "recent stores" list) | — |
| asks + shelf items (hook) | live asks | tens | no | — |
| household / user / members / profiles / contributor names / my households / place loss | small sets | under 20 | no | — |

**One trivial fix, as the prompt allowed:** the meals read now filters its ingredient embed to live rows on the server (`.is("meal_ingredients.deleted_at", null)`, a one-line live-row filter). It has two effects:
- Soft-deleted ingredients no longer travel (prod's worst household had 93).
- The ingredient lookup can now use the existing partial index `idx_meal_ingredients_meal`. EXPLAIN shows an Index Scan where it was a Seq Scan.
- The client-side filter stays as a belt.

**The guard:** `assertNotTruncated(rows, limit, read)` in `lib/readCap.js`.
- When a reply fills its limit, it sends one `read_truncated` span carrying `read` (a fixed name) and `limit`. It never carries a household id, a name or a row.
- It is wired into the 14 reads marked "guard" above, each at its own limit (1,000, or the read's own `.limit(n)`: 500 or 200).
- `src/readAudit.test.js` pins that list, the limits and the embed filter.

## 3. Harness A: the aged house, kept
- **Nothing was purged or rebuilt.** At 2026-12-19 A held 1,127 placements, all closed, 1,276 meals made and deleted, and 788 trips. The harness README and `houses.json` (an `aged` note) now say a fail on A and not on B–D is a finding about aged households: rerun it on A, never skip A.
- **On the one-add build of b9fdd47, each walk run alone with a fresh reset:**

| walk | A #1 | A #2 | A #3 | B (same build) | C (same build) |
|---|---|---|---|---|---|
| meal-auto-add | 36/36 · 254 s | 36/36 · 252 s | 36/36 · 254 s | 36/36 · 250 s | 36/36 · 251 s |
| meal-confirm-timing | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 |
| slow network: Save → ✓ | 504 ms | 492 ms | 496 ms | 496 ms | 506 ms |
| slow network: Add to list → toast | 473 ms | 460 ms | 476 ms | 464 ms | 488 ms |
| race: ✓ before its writes land | 126 ms | 127 ms | 114 ms | 174 ms | 171 ms |

On 12-19, on the old build, A failed meal-auto-add (32/36) and meal-confirm-timing (10/13). A now matches B and C.

## 4. Proposals only: no migration written
- **P1. Run the membership check once per query, not once per row** (RLS; would need a migration).
  - Today `meal_placements_select` and the other household policies call `is_member_of(household_id)` on every row. It is a SECURITY DEFINER SQL function with two EXISTS subqueries, so it isn't inlined.
  - The idea: a STABLE function returning the caller's household ids, used as `household_id in (select my_household_ids())`. That runs once per query as an InitPlan.
  - **Expected gain:**
    - Measured on the old placements read: about 45 ms of A's 47–54 ms, and about 11 ms of B's 12.6 ms (about 40 µs per row).
    - After change 1 the placements read touches only the board's rows: about 5 ms on both, so the gain there is under 1 ms on A and B.
    - What's left to gain is on the reads that grow: about 40 ms per 1,000 rows (custom catalog, photos, events).
    - Today those are nearly empty on A and B at rest, so ≈ 0–1 ms.
  - **My recommendation:** not worth an RLS change now. Revisit when a guarded read's rows grow, and measure first.
- **P2. A full index for the ingredient lookup:** no longer needed. The embed filter (above) lets the existing partial index serve it: an Index Scan instead of a Seq Scan, today about 1 ms either way on 3.4k rows. The gain grows with every household's ingredients, and it's already taken without a migration.
- **P3. Custom catalog: page it.** Use `readAllPages`, ordered by id, in all three places. It's mechanical, but it's paging, so it's yours to approve. This is the first read a real household will hit: at prod's top rate, in about 3.5 years.
- **P4. meal_photos: page it, or read per meal or per visible screen.** A design choice.
- **P5. meal_cooks: replace the 1,000 raw rows with a per-meal summary** (count + last cooked, an RPC or a view). The code's own comment already names this.
- **P6. Recipe-view events: filter to the anchor's window** (`created_at >=` the earliest window start) instead of the newest 500.
- **P7. Home's last trip per place: one row per place** (an RPC with `distinct on (household_id)`, or one `limit 1` read per place) instead of the newest 200 across places.

## 5. Tests
- **Jest:** 109/109 suites and 1,849/1,849 tests in all four modes (none / Ask / one-add / events). That includes the new readCap (11), placementsRead (7) and readAudit (17) tests.
- **Why the full set:** tier.js `--base 5da5836 --head b9fdd47` escalates incubate to the FULL SET because `src/lib/placementsRead.js` and `src/lib/readCap.js` are data / sync paths (`policy.incubateEscalate.files`, mapped this round). The prompt also asked for it: the placements read is the poll's data path.
- **Walk counts against the plan:** one-add 50, flag-off 30, events 18, so 98 walks, matching the plan (50 / 30 / 18).
- **The full set, on local builds of b9fdd47, both views:**

  | build (bundle) | result |
  |---|---|
  | one-add (main.417ef8aa.js) | **50/50 PASS** (21 min, 4 workers) |
  | flag-off: one add off, Ask on (main.a70c293e.js) | **30/30 PASS** |
  | events (main.24345027.js) | **17/18 → 18/18** after one labelled rerun |

- **The events failure:** household-events-walk on the phone view, on A, was 118/119. The failing check was "combined: no row flipped back (offline, through the reconnect, after)", where Butter flipped after the reconnect.
  - The labelled rerun passed 119/119 in both views.
  - This is the offline check-off path. This change only adds no-op guard calls near it, so I'm noting it as a flake and not chasing it. It's the first time it shows in a relay report.
- **My mistake on flag-off:** my first flag-off build had Ask off, but the harness's flag-off is "one add off, **Ask on**" (nightly.sh). That run's 9 failures were Ask walks finding no Ask; I rebuilt and the set passed 30/30. The 12-19 flag-off picker-frame run (relay 7f424ad) used the same wrong build, so its 8/8 was on Ask off.
- **The aged runs** (above): 10/10.
- **The preview pass** of the full set runs after the push, on your yes.

## Asking
Push dev 5da5836..b9fdd47 (f9be620, d05a22b, 65a0404, 555c375, b9fdd47)? Main and prod stay untouched.
