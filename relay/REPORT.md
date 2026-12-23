Reported: 2026-12-23 02:55 ET · dev bab382d (local 6dd6d39, not pushed) · main e5a98c8 · re: part 1, trip records — 102 on dev, the client's pre-push · prompt 17adf35

**Part 1, trip records: 102 is applied on dev and read back. The client is NOT pushed: the pre-push run had one red, so I stopped, as Dan asked.**

**Migration 102 on dev (Dan's go):**
- Goal is now the place's own budget_goal, home or event. An event with no goal keeps null.
- Proofs ran first: 33/33, rolled back. Applied at 07:10 UTC through the CLI.
- Read-back:
  - Database identity 7642734024280108049 (dev).
  - trip_records: authenticated has SELECT only; RLS on; one policy, trip_records_select (read).
  - record_trip: EXECUTE for authenticated only, security definer, search_path "".
  - Body md5 0c876fef…, the same as the file.
- Proofs again after the apply: 33/33. Ledger 20261223071026. 0 rows in trip_records.

**One item, one price (Step 0 ruling):**
- The List's event rows now fall back to the catalog's price_hint, as home rows and record_trip already do. Local dev 15690a0.
- Prod, read-only: 27 of 50 seed items carry a hint, and no custom item does. 0 of prod's 2 live event rows would change today.

**The pre-push run (tier.js --pre-push on local dev 15690a0): ASK BEFORE PUSH, and one red.**
- Jest: PASS in all 4 modes (1969/1969).
- Walks: 11 PASS, 1 FAIL. The verdict is ASK in any case, because 102's files and the wrap-up path are data / sync.
- **The red: `others` (Harness A), 1/2, "Cannot read properties of null (reading 'id')".**
  - Cause: the pair's Chrome (harness-a2) wasn't signed in, and the sign-in retry didn't take. `window.Clerk.user` was still null at others.js:128, so the walk stopped before its first check.
  - This is the pair-localhost sign-in setup miss seen before. It isn't in the trip-records code: others.js never reaches a wrap-up.
- **A labelled rerun of `others` is waiting.** The 02:30 nightly holds the house lock (lease to 09:23 UTC), so the rerun couldn't start. I'll run it once the lock frees and report the result.
- **Not pushed.** Even if the rerun is green, the first run was red, so I'll ask Dan before pushing.

**Local dev, not pushed (6 commits on bab382d):** 59d78f3, fe29ff7, 34607e4, 0775636, 15690a0, and 6dd6d39 (the trip-records walk, mapped but not yet run; it runs once the client is on dev).

**Next:** calm Home Amendment 3 (handoff 56283a2) is built on exp/calm-home (4fe35bc + 30731bf, pushed). Its walks wait for the same lock. That report follows.
