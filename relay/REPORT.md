Reported: 2026-12-09 22:49 ET · dev 0e8788e · main 79a8701 · re: details picker + remove · prompt c52f7c3

# Item details: + Add's picker, 0 removes on close, and Remove. On dev (0e8788e), Events flag only

## Commits (dev 37b2f55 → 0e8788e, pushed on Dan's yes; main and prod untouched)

| sha | what |
|---|---|
| fd449d8 | The app: the details sheet with + Add's picker, pending zeros, Remove, the Undo toast, and the offline removal queue (`components/QtyPicker`, `lib/itemDetails` + Jest, `lib/checkQueue` + Jest, useProvisions, App.js). No migration |
| 0e8788e | Harness: household-events-walk proves the picker and the removals; walkmap |

- **Preview:** dpl_B1DBTvKk2MZxj4KmzebWHdZxxvC9, READY. dev.ourprovisions.velayo.ai serves `main.322620a9.js`.
- **Markers:** `0e8788e`, `op-events:on`, `op-one-add:on`, `op-ask:on`, `op-where-bar:on`, and the new code (`data-op-qty-picker`, `op-details-remove`, `op_list_removals:`).
- **Flag off is today's app.** The details sheet only opens on a merged row or an event row, and both exist only with EVENTS_ENABLED. The full flag-off and one-add sets (below) prove it.
  - The one shared change outside the sheet: + Add's on-list stepper is now the `QtyPicker` component. It has the same markup, classes and labels as before; one-add walks it in both views.

## What it does
- **The picker.** Each line of the sheet (a merged row in All, or a lone event row) uses + Add's quantity control, `components/QtyPicker`.
  - It is now one component, used by + Add's picker and by the sheet; nothing is copied.
  - The "×N" label is gone. Each line keeps its list name and "Added by <first name> · <event>".
  - A step other than to 0 saves at once, optimistically, on that list's own row (home: `adjustQty`; event: `adjustEventQty` on the event's household_id).
- **0 is only marked while the sheet is open.** A line taken to 0 reads 0, dimmed and struck through. Nothing is sent, so a 0 raised again is as if it never happened (`lib/itemDetails.stepLine`).
- **On close** (✕, a scrim tap, or a swipe down; the sheet is a `SheetPanel` now), each 0 line's row is removed on its own household_id.
  - It uses the same soft delete the home list and an event's own list use (`deleted_at` by row id), so the row's contributors are kept.
  - Every line at 0 means the item leaves every list.
- **Remove** takes the item off every list in one tap and closes the sheet.
- **The Undo toast** (6 s): "Apples removed" when every list lost it, else "Apples removed from Christmas Eve".
  - Undo un-deletes the same rows (same ids, "Added by" intact), and only while they're still removed.
  - A line zeroed in the sheet comes back at its number from when the sheet opened, so Undo after "2 → 0" restores ×2.
- **A swipe on an event row** opens its details, as a merged row's swipe already did.
- **Unchanged:** Home, the event pill, wrap up, and every list's own remove.

## Offline
- **The prompt's premise didn't hold.** A single row's remove has never queued offline (the known gap), and that is still open for the home list's own remove.
  - So the details got their own **removal queue**: `op_list_removals:<user>:<host>`. It has one entry per removed row (`{hh, cid, qty, at}`) and is cleared with the other queues on sign-out and on a foreign session.
  - A removed row stays hidden while it waits.
  - Back online, each entry replays once on its own household_id, ahead of the check replays.
- **The stale guard.** A queued removal is dropped if the row changed after it was queued (`updated_at > at`), for example a guest re-added or stepped it meanwhile. It is settled without a write if the row is already gone.
- **Undo while offline** cancels the queued entries and shows the rows again. Nothing is sent.

## Proved
- **Jest:** 1595/1595. The new tests:
  - 9 in `lib/itemDetails`: mark, unmark, raise from 0, steps that can't go below 0, the close plan, Remove, the total, and the toast wording;
  - 3 in `lib/checkQueue`: the removal queue's key, validation and clearing.
- **Close mode** (local builds of 0e8788e, the bar on as on dev Preview, both views, 4 workers): **events 9/9** walks, **flag off 30/30**, **one add 41/42 + a labelled rerun**.
  - The miss was meal-confirm-timing, 12/13: on the slow network (+400 ms RTT), "Add to list" → the toast took 604 ms against a 600 ms ceiling, under four workers' load.
  - Rerun alone (labelled): 13/13, 460 ms. That walk doesn't touch this change; it is one of the known load-sensitive ceilings.

| events build walk | result |
|---|---|
| household-events-walk (both views) | 95/95 |
| events-walk (both views) | 52/52 |
| header-top | 23/23 phone, 24/24 desktop |
| checkoff-jump (both views) | 15/15 |
| list-scroll | 18/18 |

- **On the preview (0e8788e):** events-walk 52/52 in both views.
  - household-events-walk passed 95/95 in each view, but never both views in the same run. **Every miss was a network error from this machine to Vercel,** not a failed check of the app.

  | run | phone | desktop |
  |---|---|---|
  | 1 | 1/2: `net::ERR_SSL_PROTOCOL_ERROR` on its first page load; the walk never started | **95/95** |
  | rerun 1 (labelled) | **95/95** | 32/33: TLS error at the reset, then `fetch failed` on the harness's infra retry |
  | rerun 2 (labelled) | **95/95** | 91/92: `ERR_SSL_PROTOCOL_ERROR` loading `#/shop` mid-walk |

  - After rerun 2, all four closing house resets failed the same way (TLS / `fetch failed`). The harness houses are left as the walk left them; every walk starts from a reset, so the next run cleans up. The house lock is released.
  - Between runs, `curl` to the dev URL answered 200 every time (14/14, 0.2–0.6 s). The drops hit Chrome's and Node's connections intermittently.
  - I stopped at two reruns rather than retry the failures away. A clean both-views preview run is still owed and is worth redoing once the network is steady. The same walk passed 95/95 in both views in close mode on the local build.
- **household-events-walk's new checks** (three sessions: A at the house, A2 a host member, Gwen a fresh guest):
  - the merged row's sheet shows a picker on each line, matching + Add's by `data-op-qty-picker` and by shape (the same buttons, labels and number), plus Remove;
  - the event line taken to 0 reads 0, struck, with nothing deleted; raised back to 2 and closed, both rows stay;
  - taken to 0 and closed on the scrim, only the event's row goes (its own household_id). The guest sees it gone, the toast names the event, and Undo brings back the same row ×2;
  - both lines at 0 and closed: both go, and Undo brings both back;
  - Remove: both lists in one tap, then Undo;
  - a lone event row opens the same sheet;
  - offline, a line's removal waits as one entry in the removal queue with the row still live on the server. It lands once when back online, the queue empties, and a re-add by the guest afterwards stays.

**Labelled reruns while building, before the commits (household-events-walk on the events build):**
1. **92/95** in both views. **Walk:** the toast's button reads "UNDO" in `innerText` (CSS upper case), so the walk's toast text kept it. It now strips "undo" in any case.
2. **95/95** in both views. The same in close mode.

## Decisions I made (say if any should change)
1. **Undo un-deletes the same rows,** rather than re-adding them. Re-adding would re-attribute the row to whoever pressed Undo; un-deleting keeps "Added by Gwen".
   - The un-delete runs the existing resurrect trigger, as any re-add of a removed row does, so meal links and pick labels on that row are cleared.
2. **Undo restores a zeroed line at its number from when the sheet opened.** Steps are saved at once, so the last saved number before 0 could be a mid-way one.
3. **The toast lasts 6 s,** longer than the app's usual 4 s for a toast with an action, since it can undo removals from two lists.
4. **A queued removal loses to a later change.** If someone else touched the row while you were offline, their change stands.
5. **The details' removal queue covers only the sheet.** The home list's own single-row remove still doesn't queue offline (the known gap, unchanged here).

## Dan's phone check (dev.ourprovisions.velayo.ai, hard-refresh first)
1. In All, tap Apples ×3 and use the + Add-style pickers on each line.
2. Take Christmas Eve to 0, then back to 2, and close: nothing is removed.
3. Take Christmas Eve to 0 and close: it's gone from the guest's list. Undo brings it back.
4. Tap Remove: it's off both lists.

Nothing to main or prod. Report and stop; no SESSION END.
