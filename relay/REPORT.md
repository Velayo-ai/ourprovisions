Reported: 2026-12-08 22:18 ET · dev 82ce5ba · main 5bbb4da · re: desktop back after travel — sync, outage leftovers, setup, close mode on promote/fixset-2026-12-07 (da5c329) (pasted by Dan in Claude Code)

# Fix set da5c329: 36/38 on the desktop — not all green, so no prod go asked

**Bottom line:** both failures are explained, and neither comes from the fix set.
- **others** can't start on the desktop: the second member's login (A2) isn't in this machine's `.env.test.local`.
- **meal-auto-add** failed once under load on a fixed 3.5 s read, then passed 31/31 alone. The set doesn't touch that path.

The rule is "all green, then ask", so the push question waits for Dan's call, or for an `others` run after A2's credentials are added.

## Sync
- **Scratch worktrees:** both folders (`wt-1c9e548` = dev, `wt-36d197b` = detached 138f93c) were already gone, because the outage reboot cleared the scratchpad. `git worktree prune` removed both records.
  - Local dev was `80159ee`, already on origin; nothing was unpushed.
  - No local branch is ahead of its upstream, and the main working tree (exp/one-add) was clean.
- Checked out dev and fast-forwarded to **82ce5ba** (= origin/dev).
- Fetched `promote/fixset-2026-12-07` = **da5c329** = main 5bbb4da + 9 commits (main is its ancestor, so a fast-forward).

## Outage leftovers
- **House lock:** nobody holds it. The first read got a 502 from the Supabase API; the retry (infra) read "nobody".
- **Chrome profiles:** no harness Chrome was running. `profile-desk` had a stale `lockfile`, which was removed (no process held it).
- **Nightly task:** no stuck run; state Ready. Last run 12-07 02:30 (result 0). The 12-08 run was missed (1 missed run). **Next run: 2026-12-09 02:30 ET, tonight.**

## Setup
- **`CLERK_DEV_SECRET_KEY` is MISSING** from `.env.test.local` (checked by name only). The events walks (events-walk, household-events-walk) need it. They aren't in the fix set's run, so it didn't block this one.
- **`OP_USER_A2_EMAIL` / `OP_USER_A2_PASSWORD` are MISSING too.** This is the cause of the `others` failure below.
  - The file has TEST and A–D only. dev's README expects ten `OP_USER_` lines, including A2.
- **Supabase CLI:** logged in (lists both projects) and linked to dev `zxwtxjjmssykhqrghouf`.

## Close mode on da5c329 (the desktop, the fix set's own harness, no copied files)

**The setup:**
- A detached worktree at da5c329. It borrows node_modules and the signed-in harness profiles from the main tree through junctions, with the gitignored env files and the CLI link copied in. The tracked tree is untouched.
- A local build with prod's flags: Ask on, one add on, Events unset. It produces `main.9b518cf2.js`, served on :3000.
- `node tier.js --full --build one-add --target local --run`: Jest with one add off and on, then the 38-walk one-add set in both views on 4 workers.

**Bundle markers on the exact build:**

| Marker | Count |
|---|---|
| `op-one-add:on` | 1 |
| `op-ask:on` | 1 |
| `op-events:on` | 0 |
| "WELCOME ABOARD" | 0 |
| `list_welcome_dismissed` | 0 |
| version tag da5c329 | present |

**Results:**

| Check | Result |
|---|---|
| Jest, one add off | 1513/1513 |
| Jest, one add on | 1513/1513 |
| Full set, 38 walks, 25.5 min | **36 PASS, 2 FAIL** |
| list-scroll (phone) | 10/10 |
| sheet-frame | 42/42 phone + 42/42 desktop |
| meal-confirm-timing | 13/13 |
| wagon, ask-offline, shop-burst, undo-loop, picker-frame, polish | all PASS, both views |
| one-add | 35/35 |
| sync-order | 9/9 |
| Final read-backs | 4/4 clean (both runs) |
| Retries | none of any kind |

**FAIL 1 — others (1/2):** "the walk ran to the end — Cannot read properties of null (reading 'id')". It never reached a check. A diagnosis rerun, alone, failed the same way.
- **Cause:** `openPair` reads `Clerk.user.id` in the second member's Chrome (pair A2, `profile-pair-w1`). That profile's session didn't survive the days away. `signin.js` can't sign it back in, because A2's credentials aren't in this machine's `.env.test.local`.
- It's a harness setup gap on the desktop, not the app. The Mac's 9/20 (the second member's changes never arriving) is a different failure.
- **So "others" is untested on the desktop for this set.** Fix: add the A2 lines from Bitwarden, then rerun:
  `node tier.js --full --build one-add --target local --run --only others`

**FAIL 2 — meal-auto-add (30/31) on the pooled run:** "un-plan C: only C's own unchecked item leaves — Apples; Bananas (B) and Carrots (the person) stay, at 1". It read `{"Carrots":2,"Bananas":2}`.
- **What happened:** C's own row (Apples) was already gone, but the two shared rows weren't decremented yet. The check reads the server a fixed 3.5 s after the tap (`sleep(3500)`), on worker 1, which had to sign in again first.
- **Diagnosis rerun alone: 31/31 ALL PASS.** It also passed on the Mac on da5c329, and 31/31 on 5bbb4da's candidate (12-02).
- **The fix set doesn't touch un-plan.** Its `src` changes are: keyboard lift, the counted scroll lock, the member catch-up, 42501 as a removal signal, the welcome card's removal, the footer.
- **Verdict:** the first run stays a FAIL on the record, and the cause is not the set. Whether a slow un-plan under load needs an app fix (as the meal-confirmation case did) or a walk fix (poll, not sleep) is a separate follow-up, not a promotion blocker. **Dan's call.**

## Deployed-build checks for this promotion
- **Done before the push (read-only):**
  - **Rollback target: dpl_8HL2z56z3Eb5JbxCoLWs9JaPT7ss** (main 5bbb4da, the current Production deployment, rollback candidate). Prod rollback is Vercel Instant Rollback to it, never a redeploy.
  - **Prod schema** (sysid 7606130613603586966):
    - no `get_contributor_names` (097) and no event columns, as the set expects;
    - `get_list_removals` present;
    - no `harness` schema;
    - no migration in the set.
  - **4a42cdb's no-097 path,** read in the code: the name lookup's error returns quietly, attempted only for a contributor this phone doesn't know, at most every 10 s per place. With no `member_count`, the second trigger does nothing. The harness can't exercise this path, because dev has 097.
  - The exact build's flag markers (above).
- **Due after the push, on Dan's go:**
  - the deployment READY;
  - the served bundle, version tag 5bbb4da→new sha, and markers (`op-one-add:on` 1, `op-ask:on` 1, `op-events:on` 0, no welcome copy);
  - a signed-out prod smoke check (read-only, fresh profile).

## State
- dev 82ce5ba (checked out), main 5bbb4da, fix set da5c329. Nothing pushed except this report.
- **The worktree `wt-fixset` and the build are kept for the `others` rerun.**
- The lock is free; no harness Chrome is running.

**Waiting on Dan:** add `OP_USER_A2_*` and `CLERK_DEV_SECRET_KEY` from Bitwarden. Then either rerun `others` and, if it passes, take "Push the fix set to main (prod)?", or rule that it can go now on this run.
