Reported: 2026-12-12 16:16 ET · dev 81c38e7 · main 67585c7 · re: Promote the wagon swipe fix to prod (steps 1–3) · prompt 96b75cd

## The wagon swipe fix is live on prod: waiting for Dan's iPhone check

**Cause of today's two non-green full sets** (relay 088385a): the Mac's network cable was pulled by accident while cleaning (Dan). It fits the failure windows: 19:54–20:01, ~20:15 and ~20:31 UTC, with resets waiting on Clerk, `fetch failed`, and slow round trips. Not the fix.

**Dan's call:** promote now, and run the full set on dev afterwards, on this Mac, all three builds in one run, after his phone check.

**Step 1, the commit:** `67585c7` (67585c720673ffe496ac8d8a5889e0bdac48be78) = `git commit-tree 81c38e7^{tree} -p 3edb12f`. Its message names 81c38e7, the fix 55309f1 and the cause.
- `git diff 81c38e7 67585c7`: empty (0 bytes).
- `git diff --stat 3edb12f 67585c7 -- . ':!docs' ':!tools'`: src/components/AskRun.js (5 ++++-), src/components/AskRun.test.js (7 +++++++). Nothing else.
- Riding along (ruled): docs and harness 8bc9daa, 240edd7, 7cb0f55, 7d252d8, 81f23e4, 69685cc, 81c38e7.
- No migration, no env or flag change.

**Step 2, the push** (Dan's go): `git push origin 67585c7:main`, a fast-forward with no force.

| head | before | after |
|---|---|---|
| main | 3edb12f | **67585c7** |
| dev | 81c38e7 | 81c38e7 |

**Step 3, the deployed-build checks:**
- **dpl_GbitXWgV11mhBniWnTqhmD9a3SPg** (67585c7, production, READY) serves ourprovisions.velayo.ai as **main.12530a19.js**. The bundle embeds commit 67585c7.
- The fix is in the bundle (the onWagonLost target check, 1 match).
- Flags unchanged: op-ask:on, op-one-add:on, op-events:on, op-where-bar:on; Supabase parpauldmbetptkmdwbd (prod).
- The Production env entries are unchanged: ASK DUS4ySH8, ONE_ADD SU0wdhYn, EVENTS ZfirT3V8, WHERE_BAR SVg93O8q, no edits.
- **Instant Rollback:** dpl_ChFcuZdXPfJr9wWK4F8jdrEmTfY8 (3edb12f, main.17321f52.js), READY and a rollback candidate. Never redeploy an old commit.
- No prod data writes and no harness walks on prod.

**Stopped** for Dan's iPhone check on prod: both carts (Explorer and Shopper), from the home-screen app after a reload. A short swipe springs back, a full swipe sends, and Hold Done still sends.

On "phone check passed": the full set on dev 81c38e7 on this Mac (all three builds, each on its own server, one run), reported here; any failing walk gets its cause named. No rollback without asking Dan.
