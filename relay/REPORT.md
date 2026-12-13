Reported: 2026-12-13 12:37 ET · dev 96b3f06 · main 8387958 · re: Swipe-Undo A1 — migration 098 undo_list_removal (an Undo is not a revive), then the client, on dev · prompt 84072bd

# Swipe-Undo A1: on dev, waiting for Dan's phone check

An Undo now goes through `undo_list_removal` (098) instead of a direct un-delete. "Picked by", a meal's line and the check stamp come back. This holds for home and event rows, from both the swipe and the details sheet. **Nothing is on prod:** 098 on prod and the promotion are a separate prompt.

## Commits (dev 756d034 → 96b3f06, pushed on Dan's yes)
- bb1e284: migration 098, with 098_rollback and 098_proofs.
- b45f79e: harness. swipe-undo gets cases 1b–1e, and walkmap maps undo_list_removal.
- 96b3f06: app. `undoListRemoval` calls the RPC (`rpc('undo_list_removal')`). A false reply takes the existing failure path ("Could not put it back"), releases the hold and reloads.

## Step 1 notes (reported before writing)
- **Wrap-up refusal added:** 090 stamps the Wrap-up caller as `deleted_by`, so a row with `deleted_via` other than 'remove' returns false.
- **Meal links have no placement column:** a link is skipped only when its meal is gone (`deleted_at`).
- **Status stamp:** 088's trigger reset it on the un-delete. On Dan's addition, 098 snapshots `status_changed_at` and writes it back in its own update of that column only. A check queued offline before the remove still lands after an Undo.

## 098 on DEV
- Applied through the MCP database connection, because the CLI binary has an invalid code signature and macOS kills it (exit 137).
- Ref confirmed before the apply: zxwtxjjmssykhqrghouf, sysid 7642734024280108049, running as postgres.
- **Proofs: 20/20** with the body inline, and the fixture rolled back with no rows left behind. They cover:
  - a round trip that brings back Picked by, the meal link, the exact stamp and the contributors, and clears deleted_by;
  - a queued-style check with an older tapAt, which lands;
  - false for: a live row; someone else's remove; a remove 11 minutes old; a Wrap-up removal;
  - a gone meal's link, which is skipped;
  - A2 undoing its own remove;
  - a non-member, refused with 42501;
  - a revive through insert_list_item, which still clears the pick and the link;
  - the guard, which still refuses a client adding a label;
  - the ACL.
- **Read-backs:**
  - CR-stripped md5 fe350857b896f57a597b46dbcef1621f matches the file.
  - Grants are exactly authenticated:EXECUTE and postgres:EXECUTE.
  - The four trigger bodies are unchanged.
  - Ledger row 20261213144126.

## Walks
- **New cases:**
  - 1b: a swipe and Undo brings back "Picked by", on the server and in the row.
  - 1c: a meal's line comes back: the list_item_meals link and "For <meal>".
  - 1d/1e: the details sheet's Remove then Undo on merged event rows (Events build).
- **Old build** (the client at bb1e284, which is the same as 756d034's), Events build: **53/60 FAIL**. The 7 failures are exactly 1b ×2, 1c's server check, 1d ×2 and 1e ×2. 1c's row-text check passed even there, because the client keeps meal names cached; the server check is the one that catches the bug.
- **New build:** 60/60 PASS.

## Full set on 96b3f06 (escalated: a migration)
Jest 1628/1628 in all six modes.

| build | first run | labelled rerun (same builds) |
|---|---|---|
| Events | 12/14 · swipe-undo 60/60 · household-events-walk phone 109/110 (E26) · wagon phone 1 FAILED (H1) | household-events-walk 110/110 both views · wagon ALL PASS both views |
| One add | 43/43 · swipe-undo 44/44 | — |
| Flag-off | 29/30 · wagon phone 1 FAILED (H1) | wagon ALL PASS both views |

The misses look like walk timing, not the Undo change; neither walk uses Undo.
- **E26:** the countdown card still read "Nothing on its list yet" just after an add. The walk waits on the countdown, not the count line.
- **Wagon H1:** a tap showed "Give it back to Harness" instead of "Hold to give back".
- **SLOW note:** ask-offline L201 took 5.2 s against a 0.6 s baseline, on Flag-off.

## Preview (dev.ourprovisions.velayo.ai, bundle main.e0999ea7.js, which contains undo_list_removal)
- **swipe-undo, Events build: 60/60 ALL PASS** (Harness A).
- Harness B and C are signed out at the preview origin (they need node signin.js). This walk doesn't use them.

## Open items, no changes now (Dan files these as NEXT at SESSION END)
- (a) add_meal_to_list keeps old contributors.
- (b) Browse's press-and-hold remove should move onto the same path (Undo, queue).
- (c) The hook's removeFromList is now dead code.
- (d) An Undo of a sent-but-unanswered remove loses to the late original. Fix later: a conditional un-delete after reconnect.
- Reinstall the Supabase CLI so its code signature is valid.

**Stopped for Dan's phone check.** Not done: 098 on prod and the promotion (a separate prompt).
