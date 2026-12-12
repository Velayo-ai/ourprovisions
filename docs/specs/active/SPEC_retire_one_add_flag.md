# SPEC_retire_one_add_flag.md: One add is permanent; retire its switch

*Design chat, 2026-12-10 (Dan). Status: **decided, not built**, queued after Events reaches prod. Destination: `docs/specs/active/`.*

## Decision
- **One add is the app.** Delete `REACT_APP_FEATURE_ONE_ADD` and every flag-off path it guards.
- **Prod rollback is Vercel Instant Rollback** to an existing deployment. CLAUDE.md already names it, and it's now the only rollback: no more "flag off + redeploy" for One add.

## Why
- Dan, 12-10, on localhost during close mode: the flag-off build "looked like a major defect, not a rollback". Its + Add (the A–Z "Type, or scroll and tap" picker) and the separate BROWSE tab aren't what people last used. So switching One add off would not bring back a familiar app.
- Every change since 12-02 is built and tested on One add. The flag-off path is only checked for not breaking, never for looking right, so it drifts.
- One add has been live on prod since 2026-12-02, and Dan walked it as "perfect". Ask's and Events' flags are unaffected.
- **Cost today:** every close mode runs the flag-off set (30 walks, ~15 min plus reruns), and every change must work two ways.

## Scope
1. **Code:** remove ONE_ADD_ENABLED and the branches it chooses between. Keep the One add side and delete the other: the old picker, the separate Browse tab path, flag-off-only hints and copy, and any `if (!ONE_ADD_ENABLED)` code.
   - Grep `ONE_ADD_ENABLED`, `REACT_APP_FEATURE_ONE_ADD`, `op-one-add` and `featureFlags.js`.
   - Keep the `op-one-add` bundle marker until the promotion has been checked, then drop it.
2. **Tests:** Jest's "one add off" modes go. tier.js's `flag-off` build and its set go, and the `one-add` build becomes the baseline.
   - walkmap.json entries that exist only for flag-off are removed or folded.
   - Walks that branch on the flag keep the One add branch.
3. **Vercel:** after the code that reads the variable is on prod, delete the `REACT_APP_FEATURE_ONE_ADD` entries (Production `SU0wdhYncsNht1uq`, and Dev/Preview), with Dan's yes, and read them back.
4. **Docs:**
   - CLAUDE.md Run policy: the three builds become two (One add + Events while Events has a flag).
   - The prod rollback line names Instant Rollback only for One add.
   - ARCHITECTURE: feature flags.
5. **Not in scope:** the Ask flag (`REACT_APP_FEATURE_ASK`, live since 11-16) and the where-bar flag. Dan may retire Ask the same way later; ask him once this lands.

## Order and checks
- **After Events is on prod,** so the two don't tangle. Its own round, in close mode on the exact commit, and a normal promotion.
- **Before deleting:**
  - screenshot + Add, the List and Home on the current prod (One add on);
  - after the change, the same screens on the preview must match.
  - With One add on there must be no visible difference. The proof is the One add full set green plus that comparison.
- **The rollback target** for that promotion is the deployment just before it, by Instant Rollback.
