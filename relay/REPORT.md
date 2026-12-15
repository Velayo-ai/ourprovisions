Reported: 2026-12-14 23:55 ET · dev 02c3a88 · main 67d8019 · re: Promote tonight's three Home changes (dev 02c3a88) to prod · prompt db8826f

**LIVE ON PROD: main 6cb3f51 → 67d8019 (tree = dev 02c3a88), deployment dpl_6vcHSPSwE7NyPKA5c2rtJB3dAzBb, bundle main.d5f079e0.js. Rollback: Vercel Instant Rollback to dpl_DXEg3rqsMbzap3QqaDsr6j2aSVWo (main 6cb3f51).**

**The gate, by Dan's named exception to "green in one run".** Neither run of the full set was all green (relay d4e166a). Dan passed it on these grounds:
- The only failure that reached the screen was checkoff-jump (phone). It checks List scrolling, which 02c3a88's diff doesn't touch, and it passed on the same bundle in run 1.
- The other two failed before reaching the screen: a house reset timed out in one, and a network fetch failed in the other.

| build · bundle | run 1 | rerun 1 (labelled "machine") |
|---|---|---|
| events · main.79ba1809.js | 14/14 | 14/14 |
| one-add · main.cd6eacb0.js | 43/43 | 41/43 (sheet-frame desktop: fetch failed; checkoff-jump phone: webkit undo #2, row drifted 67 px) |
| flag-off · main.b68a21bd.js | 29/30 (shop-burst desktop: reset timed out) | 30/30 |

Jest passed 1700/1700 in every mode of both runs, and the house read-backs were clean after both.

**Step 3 — main.**
- Heads before the push: dev 02c3a88, main 6cb3f51.
- `git push origin 67d8019:main` was a fast-forward, 6cb3f51..67d8019, no force.
- Heads after: dev 02c3a88 (unchanged), main 67d8019.
- `git diff 02c3a88 67d8019` is empty. From 6cb3f51, 8 src files changed (+249 −25): App.js, lib/events.js, rum.js and their tests. Nothing in supabase/ or migrations/.

**Step 4 — checks on the deployed build.**
- **Deployment:** dpl_6vcHSPSwE7NyPKA5c2rtJB3dAzBb is READY (built in 35 s) and holds ourprovisions.velayo.ai. The live page serves main.d5f079e0.js (2,241,361 bytes).
- **Markers in the bundle:**
  - " instead" ✓, "Swap meals" ×1, "more event" ×1, "on the plan" ×1, `deck-switch-measure` ✓.
  - The prod click-text mask `.deck-switch-title` is present.
  - "Change meal" ×0. The build stamp reads 67d8019, the commit Vercel built.
- **Flags unchanged:** `op-ask:on`, `op-one-add:on`, `op-events:on`, `op-where-bar:on` in the bundle. The Production entries are untouched: Ask DUS4ySH8…, One add SU0wdhYn…, Events ZfirT3V8…, WHERE_BAR SVg93O8q…, all last edited 12-12 or earlier.
- **Rollback:** dpl_DXEg3rqsMbzap3QqaDsr6j2aSVWo (6cb3f51) is READY and isRollbackCandidate is true.
- **No prod data writes:** no SQL, no migration, no env change.

**Next:**
- Dan's phone check on prod:
  - the countdown card's "Add to the list" opens the add picker;
  - "n more event(s)";
  - On Deck's "{meal 2} instead", with "Swap meals" when it doesn't fit.
- After tonight's nightly (02:30 ET), checkoff-jump (phone) runs 5× on a 6cb3f51 build and 5× on 02c3a88, alone on the machine, and both miss rates go on the relay.
