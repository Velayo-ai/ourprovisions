Reported: 2026-12-18 00:08 ET · dev 0d0c996 · main 5271d0d · re: BUILD SPEC_household_categories (migration 100) on dev · prompt 5ad43b1

# BUILD SPEC_household_categories: migration 100 on dev, client built, NOT PUSHED

Five local commits on dev, on top of origin/dev b362857. Nothing is pushed yet; Dan's yes comes first. Main (5271d0d) and prod are untouched. The prod copy of 100 is written but not applied.

## Before anything
- **The prompt is stale on two points.** Design handoff 981d748 is already merged, by SESSION END commit b362857, and that commit is on origin/dev. So dev starts at b362857, not eaa1429. `git log origin/dev..dev` was empty at the start. SESSION END was not run.
- The spec is already filed at docs/specs/active/SPEC_household_categories.md, identical to handoff 9e90117. The airlock is clear.
- Both Supabase MCP servers timed out all session, so every database read went through the CLI. Dev was read with `db query --linked`, prod with `--remote` (read-only SELECTs).

## Step 0 (read-only, dev and prod): no stop
1. **Raw names.** The standard set is CATEGORY_ORDER: Produce, Meat & Seafood, Dairy, Pantry, Beverages, Household, Bakery. "Bakery & Bread" is only the label on screen. "Other" is built in (one add).
2. **Seed items.** No seed item is in a non-standard category on either database. Dev has no Bakery seed item at all; prod has 4.
3. **Backfill.** Dev: 11 rows in 6 households. Prod: 25 rows in 5 households (expected when prod is applied). Neither database has case variants, null or untrimmed names, names over 40 characters, or emoji names.
4. **Readers.** Every reader of the category list was traced: the rail, the Staples filter, Ask's category blocks, search, the pickers, the quick-add chooser, landscape, View & filter's Aisles and Your categories, MealSheet, New item, Ask create, Edit item and the delete move picker. They now all read one list.
5. **Writers.** On the client: the insert_custom_catalog_item RPC, App's rename (an update plus the global-copy insert), deleteCategory.js and itemCategory.js. In SQL: insert_custom_catalog_item and delete_household. All of them are plain table writes, so the trigger covers every one. catalog_items had no triggers before 100.
6. **Migration number.** The next one is 100.
7. **Lock.** The household lock is 085's `pg_advisory_xact_lock(hashtext(household_id::text))`.
8. **The 11-06 case.** "My Test Household" on dev has only Pantry, Produce and Test items, and dev has no Bakery seed. The old list was built only from items, so an empty standard category disappeared from the rail, Aisles, the quick-add chooser, New item, MealSheet, Ask create and the move picker. Edit item always had the standard set.
9. **Quick-add chip.** The chip appears only from 3 typed characters, so "Hh" gets no chip. guessAisle falls back to Other when the typed text shares no 3-letter word with an item name. A category's own name is not part of the guess. This is not changed here.

## Migration 100 (commit c32fc86), applied on dev
- **Files:** 100_household_categories.sql, 100_household_categories_prod.sql (preflight requires prod's system id 7606130613603586966; NOT APPLIED), 100_rollback.sql and 100_proofs.sql.
- **Parse check:** body plus rollback on dev, rolled back cleanly (11 rows backfilled, table gone afterwards).
- **Proofs:** 53/53 before the apply and 53/53 after. They cover a non-member getting 42501 and zero rows (row 10), refused standard and duplicate names, the case match, rename and delete moving items, and the trigger registering names.
- **Applied:** 2026-12-18 03:39 UTC, with the house lock held. Ledger row 20261218033903 100_household_categories.
- **Read-back:**
  - Table grants: exactly authenticated = SELECT.
  - RLS is on, with one policy (SELECT where the reader is a member).
  - Each of the 3 RPCs: authenticated = EXECUTE, SECURITY DEFINER, search_path ''.
  - The helper and trigger functions are granted to nobody.
  - The trigger is present.
  - 11 rows in 6 households; no item category is missing from the table.
- **md5 (CR stripped), each matching the file:**
  - is_standard_category f3bb045f…
  - create 5fac1e41…
  - rename 7014d048…
  - delete b2576e6a…
  - register 7e0cf628…
- **One addition beyond the spec:** the trigger also fires on `UPDATE OF deleted_at`, so an item restored from a soft delete registers its category again.

## Client (commit 4277f7c)
- **One list.** It is built by buildCategoryList: the standard set always, then Other (one add), then the household's own categories A to Z. It is read from household_categories at boot and on every catalog poll. The prune effect and the item-derived householdCategories state are gone.
- **Writes.** Create, rename and delete go through the RPCs. Create is optimistic and rolls back on error, with a store guard so a stale poll can't overwrite it. Making a category offline shows "Making categories needs signal for now."
- **Your categories.** An empty row reads "0 items · + Add item", and the link opens New item with that category picked. Trashing an empty category deletes it at once, with the toast "Category deleted" and Undo. Trashing a category that has items still opens the move picker.
- **Edit item's picker** offers the full list.
- **Removed because only the deleted code used them** (CI=true would fail the build on them): `setCatalogMap`, `refreshCatalog` and `_clerkId` from App's useProvisions destructure, and `runCategoryDelete` in deleteCategory.js. One exhaustive-deps disable, with a comment, on refreshCatalog in useProvisions.
- **Privacy.** No category name goes into an aria-label, an option value or a span. The link and the toast use fixed text.
- Nothing from SPEC_manage_categories or the Ask work is bundled.

## Tests
- **Jest**, all four modes (none / Ask / Ask+OneAdd / Ask+OneAdd+Events): 1767/1767 each. New: householdCategories.test.js covers the H2 list, the optimistic create and its roll-back, the stale poll, the empty-delete Undo, privacy, the wiring and the RPC arguments. Source-text tests that pinned the old wiring were updated.
- **New walk, categories-persist (two sessions):** commits 231bf68 and 0b485b5. It is mapped in walkmap.json (one-add and events builds, and the categories rule). The harness reset now also clears a house's saved categories.
- **Full set, local builds, both views, house lock held (4 workers):**
  - **events:** 17 walks, 15 PASS. household-events-walk (phone) and checkoff-jump (desktop) failed once and passed their one labelled rerun (119/119 and 15/15). Both failures were timing; neither touches categories.
  - **one-add:** 49 walks, 47 PASS.
    - rail-rule failed **because of this change**: the walk picked the empty Bakery aisle as its "aisle with no staples", and an empty Bakery is now listed, as the spec intends. The walk was fixed to pick an aisle that has items (commit 0d0c996, harness only), and its rerun passed 12/12.
    - shop-burst (desktop) was one off on the Undo-all count once; its labelled rerun PASSED.
  - **flag-off:** 30/30 PASS.
  - The final resets all PASS, with saved categories at 0 in every house.

## Done-when pre-walk (harness, local events build, two sessions)
| # | Row | Result |
|---|---|---|
| 1 | Create Test2, close and reopen, reload: still there, "0 items", in the chips and in the chooser | PASS |
| 2 | Created on A, shows on B | PASS. B saw it at 0 s, but on a fresh load; row 8 is the one that proves the poll |
| 3 | Edit item offers Test2; saving there makes it read "1 item" | PASS |
| 4 | Move the last item out: Test2 stays at "0 items" | PASS |
| 5 | "+ Add item" opens New item with Test2 picked | PASS |
| 6 | Trash the empty Test2, then Undo: gone, then back ("Category deleted · UNDO") | PASS |
| 7 | Trash a category with items: the move picker is required, the items land in the target, none deleted | PASS |
| 8 | Rename on A: B shows the new name with its items (9 s, via the poll) | PASS |
| 9 | "test2" next to "Test2": no duplicate; "Dairy" is refused | PASS |
| 9a | With no Bakery item: quick-add chooser, Edit item and New item each offer the full standard set, then the household's own A to Z | PASS |
| 10 | A non-member gets 42501 and zero rows | PASS (proofs) |

**Left for Dan's phone walk:** the look of the "0 items · + Add item" line and the Undo toast, and row 2 with two real phones.

## Open
- **"Bakery & Bread" as a custom name.** Only the raw "Bakery" is refused, as the spec says, so "Bakery & Bread" could be saved next to the standard "Bakery & Bread" label. Refuse it too? Not done.
- **Prod.** 100 is not applied there. The prod copy is ready (preflight on prod's system id, no ledger line); expect 25 rows in 5 households.
- The next migration is 101.

## Push
`git log origin/dev..dev`: c32fc86, 4277f7c, 231bf68, 0b485b5, 0d0c996. Waiting for Dan's yes to push dev.
