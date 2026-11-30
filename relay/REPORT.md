Reported: 2026-11-30 02:53 ET · dev c6e7f54 · main 138f93c · re: SPEC_parallel_testing Phase 2 (Dan's OK)

**Phase 2 is built and proven: the full one-add set (32 walk-views) on 4 workers runs in 12–13.5 min, against about 75 serially.**
- **Clean runs:** two fully clean runs, 3 and 5.
- **Read-back:** the final read-back was clean on all four houses in every run.
- **Isolation:** a wrong OP_HOUSE is refused before any write.
- **Where the work is:** commit 5a0af49 on exp/one-add, **local only, not pushed** (no push was asked for).
- **Cody Test House:** kept, not retired.

## 0. The 9 uncommitted changes: STASHED

- **What they were:** 9 untracked PNGs in qa/one-add/ (2026-11-28/29).
- **Where they came from:** local/meal-auto-add.js wrote its screenshots there, into the repo tree. Confirmed when run 1 died writing qa/one-add/week-bulk.png after the folder was stashed.
- **Kept:** `stash@{0}` ("qa/one-add screenshots (9 PNGs …)"), recoverable. Not committed (qa/ holds text artifacts only, and the walks regenerate them).
- **Fixed at the source:** meal-auto-add now writes to tools/harness/out/one-add (gitignored).

**.env.test.local:** at the repo root, gitignored (.gitignore line 19) and untracked. Its 10 keys (OP_TEST_*, OP_USER_A…D and A2 _EMAIL / _PASSWORD) were confirmed by name only. No value was printed, logged or screenshotted. signin.js masks any email address in what it logs: Clerk's device-trust text names the address, so that log line reads "<email>".

## 1. The houses, made the app's own way (dev only)

| House | id | Owner | Members |
|---|---|---|---|
| Harness A | bed555d7… | harness-a | harness-a + harness-a2 |
| Harness B | c5efe7a7… | harness-b | 1 |
| Harness C | 8a80f811… | harness-c | 1 |
| Harness D | 83258dab… | harness-d | 1 |
| Cody Test House | 54787c33… | the dev test account | (recorded, untouched) |

- **B, C, D:** each user's first sign-in showed the app's welcome sheet, and it named the place.
- **A, and a mistake of mine, repaired:** harness-a's first sign-in ran before signin.js knew its house, so the welcome sheet got signin.js's default name, "Cody Test House".
  - It was a separate household. Row-level security keeps each account to its own places, so nothing touched the legacy house.
  - I recorded the legacy id first, then renamed harness-a's place to "Harness A" through Edit place.
  - signin.js now names a harness user's place from OP_HOUSE and refuses to run without it.
- **The pair:** harness-a2's first ever visit was an invite link that Harness A's owner minted in the app (Manage place → Invite aboard). The bootstrap joined it to Harness A. Read back: its only place is Harness A, which has 2 members. The code was kept in a gitignored file, never printed, and deleted after use.
- **Seed:** house-seed.json was dumped from Cody Test House by local/dump-seed.js: the standing asks Test (pick 2), Wagon (pick 4), Kid (simple, pick 1) and Five (pick 5) with their shelves, plus 38 staples, all global items.
  - local/seed-house.js writes them through create_ask and the household_staples insert, as the house's owner.
  - All four houses read back identical. A re-run changes nothing, and Cody Test House is refused as a target.

## 2. Isolation: OP_HOUSE, the refuse-to-stray guard, assertHouse

- **houses.json** lists every house the harness may touch, by name and id (ids, not secrets).
- **local/reset-state.js** REFUSES (exit 4, "reset: REFUSED …") before any write:
  - an OP_HOUSE that isn't in houses.json, before a browser is even attached;
  - a name that resolves, for the signed-in account, to anything other than houses.json's id.
- **The house check ("assertHouse"):** after a clean reset, it pins the app to the house (the app's own remembered key), reloads, and requires the header to show that house, before the walk starts. It lives in the reset, which runs first in every walk's attempt, rather than in 35 walk files.

**Proven (spec Verify 2):**
- `OP_HOUSE="Smith Family"` → "reset: REFUSED … not a harness house … nothing touched", exit 4.
- harness-b's browser told to reset Harness A → "reset: REFUSED 'Harness A' as this account sees it is nothing, not houses.json's bed555d7… — nothing touched", exit 4.
- All five houses reset PASS, with the header confirmed ("HARNESS A" ✓ and so on).

## 3. others.js with the real pair

- **With a pair** (the pool gives it one on Harness A): the other member is harness-a2 in its own Chrome, and the walk expects its name as the app shows it ("Harness", from the member profiles).
- **The one read still rewritten:** Butter's "older row" (deleted_by null), which can't be produced for real.
- **Without a pair:** the old rewritten "Paige" (Cody Test House).
- **Result:** 20/20 on a single run, and in every pool run.

**The "arrival flake" is fixed in the walk.** With the real pair, the first live arrival failed the same way as before, so the rewrite was never the cause. The walk looked too late: the add's own steps take ~2.5 s after the tap, and "Added by" shows for 4 s. The observer now records the marks every 50 ms from before the add, and the check reads what it saw. Since then: pass every time.

## 4. The pool: tier.js --workers 4 [--final-reset]

- **Per worker:** its own house and user from houses.json, a phone Chrome (:934w, profile-w<w>), a desktop Chrome (:935w, profile-desk-w<w>) and, on Harness A, the pair's Chrome (:9361). Each profile signs itself in as its user on first use.
- **Queue:** longest walks first; others only on the pair's worker.
- **Report:** one table (walk, worker · house, Chrome, result, retry, time), plus a reset per house at the end.

## 5. The proof: the full one-add set on 4 workers (exp preview dd8fef3, every walk from its own house's reset)

| Run | Time | Result | Final read-back (A–D) | Notes |
|---|---|---|---|---|
| 1 | 12.0 min | 30/32 | all PASS | two harness problems, fixed (below) |
| 2 | 12.0 min | 31/32 | all PASS | the toolbar again, fixed for good (below) |
| **3** | **13.5 min** | **32/32** | **all PASS** | one infra retry, labelled: feeder-rail on Harness D, "PASS on retry (infra: net::ERR_SSL_PROTOCOL_ERROR)" in its reset |
| 4 | 12.0 min | 31/32 | all PASS | wagon · phone on Harness C, see below |
| **5** | **12.0 min** | **32/32** | **all PASS** | |

- **Run 1's two problems:**
  - meal-auto-add died writing into the stashed qa/one-add/ (fixed: it writes to out/).
  - sheet-frame · phone on Harness D: the Vercel preview's injected `<vercel-live-feedback>` toolbar covered the Give sheet's Close. It's hosting chrome, not the app.
- **Run 2's toolbar fix:** it is injected again after load, so it's now hidden by a style on every document and removed before each measurement. Its sheet-frame · phone then passed 21/21 on Harness D alone.
- **Run 4's wagon · phone on Harness C:** it printed 3 PASS checks, then its 6 s wait for `.ask-finale` ran out under 4 parallel Chromes. It printed checks, so by rule it wasn't retried.
  - Alone on Harness C it passed twice (30 checks each).
  - **OPEN, load timing in the walk:** the 6 s finale wait is tight with 4 workers. I didn't lengthen it: a longer wait could hide a real slowdown. Dan's call.
- **Legacy Cody Test House, read dry after the runs:** untouched. 0 trips, rows, meals and custom items; asks Five, Kid, Test, Wagon. It wasn't in the pool.

**Spec Verify 2:**
- the full set on 4 workers takes about a quarter of today's time or less (12–13.5 min against about 75);
- every walk starts from its own house's reset;
- the final read-back is clean on all four houses, in all 5 runs;
- a deliberate wrong OP_HOUSE refuses to reset.

## Notes

- **The harness Chromes are not the app:** headless Chrome 158 still needs the desktop flags (the earlier relay). Each worker has its own desktop profile.
- **Tooling commits:** e62385c and dd8fef3 are on exp/one-add (pushed earlier); **5a0af49 (Phase 2) is local only.** The heads stand: dev c6e7f54, exp/one-add dd8fef3, main 138f93c.
- **Not done (as instructed):** Cody Test House is not retired.
- **Still open:**
  - wagon's finale wait under load (above);
  - landscape-tip's desktop steps (no media guard);
  - the shop-burst Undo-all miss (blocks one add's prod promotion);
  - Dan's desktop check of the prod hotfix.

**Stopped.**
