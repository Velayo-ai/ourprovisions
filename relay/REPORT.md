Reported: 2026-12-08 22:35 ET · dev 82ce5ba · main 5bbb4da · re: env check + others rerun on da5c329 (Dan, in Claude Code) — corrects 62466ff

# The fix set da5c329 is green on the desktop, apart from one meal-auto-add read under load: others 20/20

## Correction to 62466ff
- **62466ff was wrong to say "`OP_USER_A2_*` missing."** The A2 lines were already in `.env.test.local`.
- **Why I missed them:** my name check matched `[A-Z_]+=`, which can't match the digit in `A2`. My grep anchored at `^OP_USER_A2_`, but every line in the file starts with whitespace.
- **The real cause of others' crash** is a harness bug that shows only on a local target (below).

## Env file (names only, parsed exactly as lib.js `env()` reads it)
- **13 names:**
  - OP_TEST_EMAIL, OP_TEST_PASSWORD
  - OP_USER_A_EMAIL, OP_USER_A_PASSWORD, OP_USER_B_EMAIL, OP_USER_B_PASSWORD, OP_USER_C_EMAIL, OP_USER_C_PASSWORD, OP_USER_D_EMAIL, OP_USER_D_PASSWORD
  - OP_USER_A2_EMAIL (line 11), OP_USER_A2_PASSWORD (line 12)
  - CLERK_DEV_SECRET_KEY (line 13, a dev `sk_test_` key, as the events walks require)
- **Format:**
  - Every value is non-empty.
  - There are no duplicates, no BOM, and no quotes around values.
  - The line endings are CRLF, which lib.js handles.
- **Every line starts with whitespace.** lib.js trims the name, so all 13 read correctly. They're not "no leading spaces"; removing them is optional tidying.
- Re-copied `.env.test.local` and `.env.local` into `wt-fixset`. The hashes now match the main tree (the old copy predated CLERK_DEV_SECRET_KEY).

## The real cause of the others crash: a harness bug that hits only local targets
- **What happens:**
  1. `local/others.js` `openPair` spawns `signin.js` without `-r ./local/use-local.js`.
  2. `signin.js` signs in at `lib.DEV_URL`, which only use-local points at localhost.
  3. So on `--target local`, the pair (A2, `profile-pair-w1`, :9361) is signed in on dev.ourprovisions.velayo.ai, while the walk opens localhost:3000.
  4. A pair profile with no localhost session then reads `Clerk.user.id` on a signed-out page.
- **Why it showed now:** the desktop's pair profile had no localhost session. Clerk's Device Trust asked "new device" when I signed it in, which confirms it.
- **Workaround, no code change:** signed A2 in on localhost by hand in the pair's own profile (`node -r ./local/use-local.js signin.js` with the pair's port and profile).

## others on da5c329, alone: **20/20 ALL PASS**
- The second member's add arrives with the glow, "Added by Harness" and "New", and no toast.
- Removals:
  - a removal fades as a struck-through ghost, "Harness removed this";
  - your own removal on another device leaves no ghost;
  - the away line reads "Harness removed Bananas", or "removed 3 · see" with the names listed.
- The check-off shows "✓ Harness" in the In cart tray.
- Wrap up drops are recorded `deleted_via = 'wrap_up'` and get no line or ghost; `get_list_removals` leaves them out.
- The final read-back is 4/4 clean. Jest is 1513/1513 with one add off and on.
- **This was not a retry of failed checks.** The earlier runs never reached a check (the pair was never signed in); with the setup done, every check passed on its first run.
- **The Mac's 9/20** (the second member's changes never arriving) didn't reproduce here.

## Close mode on da5c329, overall
- **The pooled full set: 36/38.**
- **others:** an infra crash, with no check reached. Now 20/20 alone, after the pair's localhost sign-in.
- **meal-auto-add:** 30/31 pooled, 31/31 alone.
  - **The failure:** the un-plan C check read the server a fixed 3.5 s after the tap and caught the shared rows not yet decremented.
  - The first run stays a FAIL on the record.
  - The set doesn't touch un-plan, and it passed alone and on the Mac. **Logged as a walk follow-up, not a blocker** (below).
- **Everything else** passed first time in both views, with no retries.
- **Rollback target: dpl_8HL2z56z3Eb5JbxCoLWs9JaPT7ss** (main 5bbb4da, the current Production deployment).
- **The pre-push deployed-build checks are done** (62466ff): the bundle markers on the exact build, prod's schema (no 097; 4a42cdb fails quiet), and the rollback target.
- **The post-push checks follow the push:** READY, the served bundle and version tag, the markers, a signed-out prod smoke check.

## Walk follow-ups (logged)
1. **meal-auto-add, "un-plan C"**: replace the fixed `sleep(3500)` and its single server read with a poll for the expected state (lib.funcMs). Separately: should a slow un-plan under load be an app fix, as meal confirmation was? It wants a timing walk like meal-confirm-timing.
2. **others.js `openPair` on local targets**: start `signin.js` with use-local when the target is local, or sign in at BASE. Until then, a local run needs the pair signed in on localhost by hand.

## Asked
"Push the fix set to main (prod)?"
