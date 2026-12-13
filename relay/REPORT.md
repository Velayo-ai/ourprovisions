Reported: 2026-12-13 01:06 ET · dev 9bae067 · main 8387958 · re: BUILD SPEC_swipe_remove_undo, Step 0 (five checks) · prompt 89b6597

## Swipe-remove Undo: Step 0 answers. None stops the build; one pre-existing gap is flagged. Building now.

1. **The swiped item carries its list_items id: yes.**
   - shoppingList builds each home row from `listRows` (the RPC) with `listItemId: row.id`, `catalogItemId` and `qty: row.quantity`. Never from catalogMap.
   - The swipe passes that same item, so D1's `{ listItemId, householdId: null, catalogItemId, qty }` comes straight off it.

2. **removeListRows' home path vs removeFromList, for one live row: equivalent where it matters.**
   - Both hold (`holdRemoval`), drop the row (`dropRowsOf`), then on success `settleRemoval` and clear the taken ids from quantities and checked.
   - By id vs by catalog id: the same row. list_items has UNIQUE (household_id, catalog_item_id), and also `uq_live_list_item` on live rows, so a household holds one row per item, ever. Both updates guard `deleted_at is null`.
   - The differences:
     - **Offline / no db:** removeFromList rolls back with "Removing items needs signal for now." removeListRows queues it in `op_list_removals` (the point of D6).
     - **Transient, no answer while online:** removeFromList keeps it off and lets the next read decide (`quietTransient("remove")`). removeListRows queues it and replays once. The replay is a no-op if the first send landed: it reads the row and settles if `deleted_at` is set.
     - **Not-in-catalog reload under One add:** that's removeFromList's branch for a row with no catalog id. It doesn't arise for the swipe, because `listRows` rows carry `catalogItemId`. The swipe will refuse quietly if a row ever lacks `listItemId` or `catalogItemId`.
     - **Refused (RLS or other):** both restore the row and set "Could not remove item: …".
     - **The queue belongs to another household** (`q.householdId !== hh.id`): removeListRows restores the row with a console warning and no toast. This is an edge, unchanged from the details sheet.

3. **085's revive clears contributors: yes, for 085.**
   - `adjust_list_item_quantity` on a tombstone runs `delete from list_item_contributors where list_item_id = v_id`, then inserts the adder. That's fixture probe (8); confirmed on dev with pg_get_functiondef.
   - `land_ask_picks` clears them too.
   - **Pre-existing gap, not new:** `add_meal_to_list` revives a tombstone without clearing list_item_contributors (it clears only list_item_meals), and no list_items trigger touches contributors. So a row swiped off and then re-added by a meal keeps its old "Added by".
   - Today's swipe (removeFromList) also keeps contributors, so D4 changes nothing here. Flagged for a later look; not in this build.

4. **Callers:**
   - `removeFromList` (hook) has one caller, App.js's mine-tracking wrapper. That wrapper has two callers: handleSwipeRemove and the "Remove from list?" dialog.
   - After the change, App.js's `removeFromList` wrapper, `removeFromListRaw` (the endedGuard) and the destructured `removeFromList: removeFromListUnguarded` are unused. All three get removed (CI=true), and othersChanges.test.js's two lines on them get updated.
   - The hook's `removeFromList` will have no caller. It stays exported in the hook (no lint failure); reported here as unused.
   - **"Removing items needs signal for now."** (`needsSignalLine("remove")`) is **not** retired. `removeItem` (Browse press-and-hold, App.js:11090) still raises it through `quietTransient("remove")`. Only the swipe stops using it (D7).

5. **mineRef:** the details sheet's `removeLines` sets `mineRef.current.set(catalogItemId, now)` for home rows before `removeListRows`. The swipe does the same, as the old wrapper did.

Also confirmed: the removal flush replays once, oldest first, and drops a removal whose row has `updated_at` newer than the swipe (stale), so D6 holds as written.

Next: the walk (harness commit), then the app change, the full set on the exact commit, and the ask to push dev.
