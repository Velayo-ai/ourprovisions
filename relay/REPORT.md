Reported: 2026-12-13 00:54 ET · dev 9bae067 · main 8387958 · re: Promote the Places sheet change (dev 9bae067) to prod ahead of the full set (pasted prompt)

## The Places sheet change is live on prod: waiting for Dan's iPhone check

**Dan's call:** promote ahead of the full set. Only the Events set (prod's build) ran first. Tonight's nightly covers One add and flag-off on 9bae067.

**Step 1, the Events full set on 9bae067** (local Events build, both views, one run, runner `promote-sheet`): **13/13 PASS** in 15.0 min.
- Jest 1619/1619, Events off and on.
- events-walk 52/52 ×2 · household-events-walk 110/110 ×2 · list-scroll 18/18 · header-top 18/18 + 19/19 · checkoff-jump 15/15 ×2 · wagon ALL PASS ×2 · ask-offline 31/31 ×2.
- Harness D ran four of the walks after this morning's re-sign-in.

**Step 2, the commit:** `8387958` (838795852bebea6e831d2655d368cb7f87c6e494) = `git commit-tree 9bae067^{tree} -p 67585c7`.
- `git diff 9bae067 8387958`: empty (0 bytes).
- `git diff --stat 67585c7 8387958 -- . ':!docs' ':!tools'`: src/App.js only (2 insertions, 3 deletions).
- No migration, no env or flag change.

**Step 3, the push** (Dan's go): `git push origin 8387958:main`, a fast-forward with no force.

| head | before | after |
|---|---|---|
| main | 67585c7 | **8387958** |
| dev | 9bae067 | 9bae067 |

**Step 4, the deployed-build checks:**
- **dpl_B453C6beobRtNVDHHjJ5mhNL4xMu** (8387958, production, READY) serves ourprovisions.velayo.ai as **main.5b7f6c4d.js**. The bundle embeds 8387958.
- The change is in the bundle: a place tap is `onSwitch:()=>{Q(e.id)}` (no close); Create is `await J(),Q(t),Fl(!1),zl("")` (refresh, switch, reset the field; no close).
- The wagon fix is still present (1 match).
- Flags unchanged: op-ask:on, op-one-add:on, op-events:on, op-where-bar:on; Supabase parpauldmbetptkmdwbd (prod).
- The Production env entries are unchanged, none edited today: ASK DUS4ySH8, ONE_ADD SU0wdhYn, EVENTS ZfirT3V8, WHERE_BAR SVg93O8q.
- **Instant Rollback:** dpl_GbitXWgV11mhBniWnTqhmD9a3SPg (67585c7, main.12530a19.js), READY and a rollback candidate.
- No prod data writes and no harness walks on prod.

**Stopped** for Dan's iPhone check on prod, from the home-screen app after a reload:
- Places → tap a household: it switches, the sheet stays open, and Members and Invite show below.
- Invite without reopening the sheet. The X closes it.

**Pending:** tonight's nightly, One add and flag-off on 9bae067.
