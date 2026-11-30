Reported: 2026-11-29 19:48 ET · dev b442419 · main 42f89b4 · re: Experiment → dev with the deleted_by migration, Part 1 (stopped for Dan's go)

**Part 1 is done and waits for "go". Only exp/one-add was pushed (47d4801 → 310b12c, a fast-forward). dev (b442419) and main (42f89b4) didn't move. 090 is on dev only; prod was not touched.**

## 1. Merge dev into exp/one-add: b20c7bb (a merge commit, nothing rebased)

**Each duplicated fix now exists once, in dev's form.** These auto-merged to code identical to dev's, with exp's own one-add additions kept around them:
- frame: dev 1c9e548, exp 7921254;
- wagon: dev bc0c7fd, exp 640b49c;
- idle: dev 5385071, exp 352cddd;
- Undo: dev 27b76d9, exp 693b506.

**Checked one by one:**
- motionTap, canActNow, probeUrl, canReach, pickerOffGrid, setPointerCapture / onWagonLost and the frame media query each appear once.
- shopCheck.js, offlineMode.js, ConnectivityContext.js and AskRun.js equal dev's, except one exp-only constant (UNDO_CAP_ONE_ADD).

**Conflicts and how each was resolved:**
- **src/App.js, the shopCheck import:** kept exp's line, which has UNDO_CAP_ONE_ADD next to motionTap.
- **src/App.js, pickerCreate:** kept exp's `rawCategory` parameter (the feeder's guessed aisle).
- **src/lib/offlineMode.test.js:** took dev's per-build gate count (5 with the feeder's stepper, else 4).
- **tools/harness/lib.js:** kept exp's export list (placeholderFit).
- **tools/harness/shop-burst.js** auto-merged wrongly: the loop block appeared twice and `isOneAdd` was declared twice, which is a syntax error. I took exp's file whole. It is dev's loop plus support for both builds.

**What came in from dev:** dev's docs 73706dd and 258f646. Nothing else changed in the tree.

**Jest after the merge:** 1478/1478 with one-add off and 1478/1478 with it on (Ask on).

## 2. Migration 090 (bc4134d): `migrations/090_list_items_deleted_by.sql` and `090_rollback.sql`

**The column:** `list_items.deleted_by uuid null references users(id)`. The FK is NO ACTION, like added_by, checked_by and asks.deleted_by. Nothing is backfilled.

**Departure from the prompt, flagged:** deleted_by is set by ONE trigger, not inside each function. This follows 087's asks.deleted_by pattern.
- **The trigger:** `trg_list_items_stamp_deleted_by`, BEFORE INSERT OR UPDATE.
  - live → deleted: `get_current_user_id()`, which is null when there's no JWT user;
  - deleted → live (a revive, by any path): null;
  - otherwise: kept, so a client can't rewrite it;
  - INSERT: null, unless the row is inserted already deleted.
- **Why a trigger:** two paths are direct client PATCHes (removeFromList, clearAll), and phones on older JS would never set it themselves. The other paths all end in remove_list_item. With the trigger, no existing function body changed.

**Every path that soft-deletes a list row (read from dev's pg_proc and from src/), all stamped:**
1. remove_list_item.
2. adjust_list_item_quantity at ≤ 0 (it calls remove_list_item).
3. Meal un-plan / takeMealOffList zeroing (lib/mealLinks → adjust −n).
4. delete-meal (deleteMeal → removeMealFromList → takeMealOffList).
5. decrement_meal_from_list (calls remove_list_item).
6. The client's removeFromList, a direct PATCH of deleted_at.
7. The client's clearAll, a bulk PATCH.
8. archive_trip_items at Wrap up. This covers bought rows and the pending rows not rolled over, all stamped as the person wrapping up.
9. delete_household.

delete_custom_catalog_item is not a soft delete: it hard-deletes the item's list rows, so there's nothing to name.

**Revive paths**, all cleared by the same trigger edge: adjust (+), insert_list_item, add_meal_to_list, land_ask_picks, close_cycle, and the client's direct revive.

**The removals read:** `get_list_removals(p_household_id, p_since)` returns (catalog_item_id, name, category, deleted_by, deleted_at).
- **What it returns:** this household's rows still removed, with deleted_at after p_since (24 h if null, never more than 30 days), that were pending when removed, newest first, at most 200.
- **Why pending only:** a bought row archived at Wrap up was bought, not removed.
- **Access:** members only (42501); SECURITY DEFINER, search_path ''; EXECUTE to authenticated only.
- **get_list_items_for_household is unchanged:** it filters out removed rows, so it can't carry deleted_by.

**Apply on dev:** through the CLI, linked to ref zxwtxjjmssykhqrghouf (confirmed; sysid 7642734024280108049).
- A parse check first (rolled back, 0 fixture rows).
- A canary copy wanting 15 fixture checks failed with "090 fixture: 14 checks passed, want 15". That proves the fixture ran.
- Then the real run.
- **The 14 fixture checks cover:** remove_list_item, adjust at 0, a revive, a direct client PATCH, three forgery attempts, a direct revive, archive_trip_items, clearAll, no JWT, insert, the read's filters and remover, p_since and the 30-day floor, and a non-member (42501) / anon with no EXECUTE.

**Read back by object on dev:**

| Object | Result |
|---|---|
| deleted_by column | uuid, nullable, FK to users |
| trigger | on |
| list_items_stamp_deleted_by | 02f326bda9752f2a86cf1ec0dbc9d9d7 · SECURITY DEFINER, search_path "" · no ACL |
| get_list_removals | d87039c4cd65574c7f38835193103a72 · SECURITY DEFINER, search_path "" · authenticated=EXECUTE |
| Both bodies | equal the file's (md5 of the text between the $function$ quotes) |
| list_items ACL | unchanged: authenticated=arwd, postgres=arwdDxtm, service_role=arwdDxtm |
| list_items RLS and policies | RLS on, 4 policies, md5 5eee2395… — unchanged |
| remove_list_item | ad4c6c7b… — unchanged |
| adjust_list_item_quantity | 51141803… — unchanged |
| get_list_items_for_household | a504014b… — unchanged |
| archive_trip_items | 09e2a183… — unchanged |
| stamped_rows | 0 (no backfill) |
| fixture_rows | 0 |

**Ledger:** `20261129235118 090_list_items_deleted_by`, the real apply time, read back as the top row above 089.

**Proof that the app's own writes stamp it:** after others.js ran, every row the walk took off the list carried the test account's id. That covers the feeder's −, the tidy's remove_list_item, and the bought Carrots row.

**Prod: not applied.** The file's header has the prod-apply note: 090 goes before the one-add client. It's safe ahead of any client: flag-off clients never call the read, and the trigger is invisible to them.

## 3. Client (310b12c, flag on; flag off unchanged)

**useProvisions fetchListRemovals:** calls get_list_removals in one-add builds only, and fails quietly to "show nothing".

**Live ghost:** when another member's removal arrives in a poll, the List reads the remover first.
- someone else → the struck-through ghost "{First} removed this", for 3 s;
- my own removal on any device, a null deleted_by, or a failed read → the row just leaves.

**On arrival:** the List reads the removals since this phone last showed it. It keeps other people's removals of rows this phone had shown that are still off the list. They become ONE dismissible line:
- "Paige removed Milk";
- several from one person: "Paige removed 3 · see", where "see" lists them per person;
- several people: joined with " · ";
- an unknown member reads "Someone".

The line goes away on × or on leaving the List, and the next visit starts from the new view.

**Things for Dan to rule on:**
- **"Since this member last viewed the List" is per phone.** It's this phone's own last-view snapshot. A member who looked on another phone in between can be told again here. Making it per person would need a server-side "last viewed" (a further migration). Not done.
- **Leftovers dropped at Wrap up count as removals.** The person who wrapped up is named, e.g. "Dan removed 3 · see". Bought rows never are.

**Code:** lib/othersChanges gains othersRemovals, removedLine and ghostRemover. The retired "Since you were here" helpers go.

**Jest:** 1479/1479 with one-add off and 1479/1479 with it on. A CI=true build with the flag on compiled with no warnings.

## 4. Harness on the preview: dpl_AtzdDpasE4ZEgvXejooEvTiVAHiJ, every walk from a reset

**The build:** READY, main.aa9fda5f.js, build tag "dev · 310b12c". Markers: op-one-add:on ×3, op-ask:on, get_list_removals, "removed this".

**others.js updated.** "Paige" removals are rewritten in the observer's get_list_removals reads. The actor's own removals keep deleted_by as the test account, which is the observer's own removal on a second device.

New checks:
- the named ghost "Paige removed this";
- the own removal on another device → no ghost;
- the arrival line "Paige removed Bananas", with nothing for an own removal or a null one;
- Dismiss;
- no line on the next visit;
- "Paige removed 3 · see", where see lists all three.

Results: 16/16 on a local flag-on build, then 16/16 on the preview (re-run).

**The full set** (first-run results; re-runs below):

| Walk | Result |
|---|---|
| rail-swipe | 10/10 |
| view-filter | 18/18 |
| home-card | 16/16 |
| landscape-tip | 13/13 |
| search-rank | 17/17 |
| return-add | 20/20 |
| meal-auto-add | 31/31 |
| feeder-rail | 17/17 |
| done-count | 7/7 |
| week-card | 6/6 |
| new-meal | 14/14 |
| meal-sections | 15/15 |
| rail-rule | 12/12 |
| results-titles | 9/9 |
| one-add | 35/35 |
| ask-offline · phone | 31/31 |
| ask-offline · desktop | 31/31 |
| wagon · desktop | PASS |
| shop-burst · desktop | PASS |
| Undo-all loop ×10 · phone | PASS, 0 misses |
| Undo-all loop ×10 · desktop | PASS, 0 misses |
| idle-tap | 5/5 |
| picker-frame | 12/12 |
| cold-shop | 4/4 |

**Five first-run FAILs, all re-run from a reset:**
- **rail-desktop, toasts and wagon · phone:** each died before its first check, on `net::ERR_SSL_PROTOCOL_ERROR` loading the preview (no pass/fail line). Re-runs: 12/12, 14/14, PASS.
- **others:** 15/16. Bananas arrived without "Added by Paige". The likeliest cause is the walk's own read rewrite failing in the same window as those SSL errors, which lets the real added_by (the test account) through; the app then correctly treats the row as the observer's own. Re-run: 16/16.
- **shop-burst · phone:** "Undo all puts all 6 back": unchecked 1 → 6, so one row stayed in the cart.
  - Re-runs: 3/3 PASS.
  - A probe of the window just after the collapse (the loop with Undo all at 3.25–4.0 s, 10 loops, a temporary copy deleted after) gave 0 misses.
  - This round: 40 looped bursts plus 3 burst re-runs, 0 misses.
  - **It is still unexplained and stays OPEN. I don't claim it's fixed.** The failing run's per-row log wasn't kept, because runwalk prints only FAIL lines. Re-runs now tee the full log.

**Final reset:** read back PASS. 0 open trips, 0 list rows, 0 meals, 0 placements, 0 custom items, 0 hidden items; asks Five/Kid/Test/Wagon; storage cleared.

**Heads (git ls-remote):**
- before the push: dev b442419, main 42f89b4, exp 47d4801;
- after: dev b442419, main 42f89b4, exp 310b12c.

**Stopped.** Part 2 waits for Dan's "go":
- merge exp/one-add into dev;
- REACT_APP_FEATURE_ONE_ADD=on for Preview on the dev branch only, never Production;
- dev's bundle and prod's unchanged bundle;
- the full set on deployed dev.
