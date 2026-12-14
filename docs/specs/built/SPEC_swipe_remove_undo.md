# SPEC — Swipe-to-remove: Undo, offline, no confirmation

**Scope:** OurProvisions
**Status:** Design settled in chat 2026-12-13 01:05 ET (Dan). Built on dev 756d034 (full set green). **Rev 2, 2026-12-13 09:20 ET: Amendment A1 (migration 098).** SHIPPED to prod 2026-12-13: 098 at 19:22 UTC; code as main 6ba6f55 (dpl_BqoqWjDQ…).
**Author:** Design chat → Claude Code
**Supersedes:** R3 (2026-11-03, "a row picked through an Ask always confirms") and the shared-item
confirmation, for swipe-to-remove. Closes the NEXT rows "Undo toast for swipe-to-remove (home list)"
and "Offline remove on the home list's own remove". Re-rules the swipe half of the 2026-11-15 row
"clearAll and Shop's swipe removeFromList leave contributor rows" (D4).

---

## Why

Dan's Events walk on prod (2026-12-12): swipe-to-remove on the home list removes at once, with no way back.
Ruled the same day: **anything you remove or check off can be undone for a few seconds**. An Undo toast
restores the same row; no confirmation dialog (people tap through it, and it slows every intentional remove).
The home list's own remove has also never queued offline: off grid it bounces back with "Removing items needs
signal for now."

**Most of the machinery already exists.** E23's item details sheet removes home rows through
`removeListRows` (off screen at once, sent, or queued on this phone in `op_list_removals`) and puts them back
with `undoListRemoval` (the same row by id, at its quantity, with who added it), under
`showToast(…, { label: "Undo" }, { ms: 6000 })`. The swipe still calls the older `removeFromList`, which has
neither. **This change moves the swipe onto the details sheet's path.** No migration.

---

## Decisions (Dan, 2026-12-13)

| # | Decision | Choice |
|---|---|---|
| D1 | The swipe's remove path | `removeListRows([{ listItemId, householdId: null, catalogItemId, qty }])`, the E23 path. Not `removeFromList`. |
| D2 | Confirmation | **None, anywhere.** The "Remove from list?" dialog (`removeConfirmItem`) retires for swipe-remove, including other people's items and Ask picks. R3 is superseded. The toast carries what the dialog used to say. |
| D3 | The toast | One toast per swipe, 6 s, with **Undo**, matching the details sheet. Copy: **"{Item} off the list"**; when someone else added it, or it came from an Ask, add **" · {verb} by {First}"** with the verb and name `swipeRemoveConfirm` already computes ("added by Helen", "picked by Easton"). Names keep the app's `.op-name` masking wherever toasts render names. |
| D4 | Contributors | **Kept on removal** (as E23 does), so an Undo restores "Added by" / "Picked by". A real re-add later clears them through 085's revive (Step 0 confirms). The 11-15 row's swipe half is ruled *keep*, not *route through `remove_list_item`*. `clearAll` is out of scope. |
| D5 | Online | Sent at once, as today. Undo within the window un-deletes the same row (`deleted_at` null, its quantity) only while it is still removed. Another phone sees it go and come back on its next poll; that is acceptable. |
| D6 | Offline | Queued on this phone (`op_list_removals`), off screen. Undo inside the window takes it out of the queue: **nothing is ever sent**. Without Undo it replays on the next flush, once, only onto a row nobody changed after the swipe (the existing `updated_at` rule). If the connection returns inside the window and the flush sends it, Undo un-deletes it as in D5. Same outcome as the 12-12 wording ("waits until the window closes"), with no new timer. |
| D7 | Off-grid copy | "Removing items needs signal for now." no longer applies to the swipe. Retire it if the swipe was its only caller (Step 0). |
| D8 | Unchanged | Event rows and merged rows still open their details (E23). The ended-event guard (`endedGuard`) still applies. The swipe gesture itself is untouched. |

**Known v1 edge:** two quick swipes give two toasts, and the second replaces the first, so only the latest
remove can be undone from a toast. The earlier remove stands, as an ordinary remove. Revisit only if it bites.

---

## Step 0 — read before building (report on the relay; stop if any answer surprises)

1. The swiped item on the home list carries its `list_items` id (the field the details sheet passes as
   `listItemId`). If not, name where to get it, from the list rows (`listRows`), never `catalogMap`.
2. `removeListRows`' home path (`holdRemoval` + `dropRowsOf` + the settle) is equivalent to `removeFromList`'s
   hold, settle and release for one live row. Name any difference, e.g. `removeFromList`'s
   not-in-catalog reload under One add, or the `quietTransient("remove")` path.
3. 085's revive on a re-add clears the row's old contributors (fixture probe 8), so D4 holds.
4. Every caller of `removeFromList` and of `offlineMode.remove` / "Removing items needs signal for now."
   After the change, App.js's `removeFromList` wrappers may be unused: `CI=true` fails on unused vars.
   Report each and remove only what is truly unused. The hook's `removeFromList` stays if anything else calls it.
5. `mineRef` (others-changes suppression): the details sheet marks home rows as mine before removing. The swipe does the same.

---

## Build

- `handleSwipeRemove`: an event / merged row → details, unchanged. Otherwise: mark it mine, call `removeListRows`
  with the one row, then `showToast(copy, { label: "Undo", onClick: () => undoListRemoval(recs) }, { ms: 6000 })`.
- Delete the `removeConfirmItem` state and dialog, and `swipeRemoveConfirm`'s confirm *decision*. Keep its verb
  and name for the toast copy (rename it if "confirm" no longer fits; say so).
- Through the ended-event guard, as the old path was.
- One commit for the app change, and one for the walks (harness) before it.

## Tests

**Escalates to the full set per prompt** (Incubate: the offline queue is a `policy.shared` data path).
Jest in every mode, plus a walk, phone view with **real touch** (`lib.touchDrag`), two sessions:

1. Online: swipe your own item → toast "{Item} off the list", gone on screen and, after a poll, on session B.
   Undo → the **same row id** back at its quantity, its "Added by" intact, and back on session B.
2. Online: swipe B's item → **no dialog**; the toast says "· added by {B}". Let it expire → stays removed on both.
3. Offline (A): swipe → gone, toast. Undo → back, and **no `list_items` write** in A's network log once it reconnects.
4. Offline (A): swipe, no Undo, reconnect → removed on the server; B sees it go.
5. Offline (A): swipe; B changes that row's quantity; A reconnects → **not removed** (stale); the row shows B's quantity.
6. An Ask pick → no dialog; the toast says "· picked by {kid}".
7. An event row / merged row → still opens its details (unchanged).
Update or retire any walk that expects the "Remove from list?" dialog. Map the walk in `walkmap.json`.

## Phone walk (Dan, dev)
Swipe your own item, then Undo; swipe Helen's item (no dialog, the toast names her); airplane mode: swipe,
Undo, then swipe again, wait, and back online (gone on the other phone).

## Promotion
Its own, after Dan's phone walk: the full set green in one run, a tree-identity commit on main's head, Dan's go.
Rollback is an Instant Rollback to the prior deployment. A removal still queued on a phone is safe across it:
prod's code since Events already reads `op_list_removals`.

---

## Amendment A1 (2026-12-13 09:20 ET): an Undo is not a revive (migration 098 `undo_list_removal`)

**Found on Dan's phone walk (dev 756d034):** swipe Bananas ("Added by Cisco · Picked by Easton"), tap Undo,
and it comes back as "Added by Cisco". "Picked by Easton" is gone.

**Cause (server, not the swipe):** `undoListRemoval` un-deletes with a direct `update … set deleted_at = null`.
That is the deleted → live edge, so `trg_list_items_resurrect` (026, extended in 077) fires and treats it as a
new need:
(a) `DELETE FROM list_item_meals` (the meal links: "for Pancakes", and the meal's claim on the row);
(b) re-homes `cycle_id`;
(c) `picked_by_labels := null`.
Contributors survive (they're another table), so "Added by" comes back.
**The details sheet's Undo (E23, on prod since 12-11) has the same bug.** The client can't put the labels
back: `trg_list_items_picked_by_guard` raises on any client write to them.

**The rule stays:** a revive (re-add, meal add, Ask landing, roll-forward) starts clean (★ "Per-row attribution
dies with the row"). **New, beside it: ★ an Undo is not a revive.** Taking back your own remove within moments
restores the row exactly as it was: quantity, contributors, pick labels and meal links.

**098 — `undo_list_removal(p_list_item_id uuid, p_household_id uuid, p_quantity integer) returns boolean`.**
SECURITY DEFINER, `search_path` pinned, one transaction:
1. `is_member_of(p_household_id)`, else 42501.
2. The row exists on `p_household_id`, `deleted_at is not null`, **`deleted_by` = the caller** (090), and
   `deleted_at > now() - interval '10 minutes'`. Otherwise return **false** and change nothing: already back,
   someone else's remove, or too late (that is a re-add's job).
3. Snapshot `picked_by_labels` and the row's `list_item_meals` rows (every column).
4. `update list_items set deleted_at = null, quantity = greatest(1, p_quantity) where id = … and deleted_at is not null`.
   The resurrect trigger runs unchanged: it clears both, re-homes `cycle_id` (the current trip, which is right),
   and 090 clears `deleted_by`.
5. Restore `picked_by_labels` from the snapshot (as the function owner, so the guard passes), and re-insert the
   snapshot's `list_item_meals` rows, skipping any whose meal or placement is gone.
6. Return true.
**No trigger body changes.** Grants: revoke from public, anon, authenticated, service_role, then EXECUTE to
authenticated; read back exactly. Include a rollback file, proofs (a fixture, rolled back) and the CRLF-safe md5
read-back. Proofs:
- a picked row with a meal link round-trips (both back, quantity back, same id);
- someone else's remove → false, unchanged;
- 11 minutes old → false;
- not a member → 42501;
- a live row → false;
- a revive through `insert_list_item` still clears both (the rule holds).

**Client:** `undoListRemoval` calls `undo_list_removal` in place of the direct update, for home rows and event
rows (each on its own household_id). False → the existing "Couldn't put it back" path, then reload. The queued
(never sent) branch is unchanged: nothing reached the server.

**Order:** 098 on dev → proofs → client on dev → walks → Dan's phone check → **098 on prod (his go) → then the
code promotion.** Older clients keep the direct update (and the bug) until they reload. 098 changes nothing for them.

**Tests (add to the swipe-undo walk):**
- case 1b: an Ask-picked row → swipe → Undo → "Picked by" back;
- case 1c: a meal-added row → swipe → Undo → its meal line ("for …") back;
- a details-sheet Remove → Undo, the same two.
It escalates (migration): the full set, both views, one run.
