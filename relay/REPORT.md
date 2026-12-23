Reported: 2026-12-23 14:51 ET · dev 1b7ee9d · main e5a98c8 · re: prompt 76dedf5 part 1 (104, the design review's six fixes) · prompt 76dedf5

**Part 1 done. 104 now has the six fixes; proofs 75/75 on dev, rolled back. NOT applied.**
Local commits on acctdel/104-draft (bee0477, 59975e4, 3769717), not pushed yet (see the bottom).

**The fixes in 104**
1. **Lock before planning.**
   - delete_account_begin locks every place the person is in or created, plus the events those host, in id order. Then it locks their own users row, then plans.
   - Places come before the users row, so a second deletion never holds its row while waiting (the first may update it: referred_by).
2. **Nobody left without an owner.**
   - Every open invite to a place being purged closes, whoever made it.
   - A purge that finds a live member hands the place to the earliest-joined member through household_set_owner, and takes it off the purge list.
   - A hosted event whose host gained a member: the host is handed over and the event follows it. I added this case; the review didn't name it.
3. **Never delete a place the screen didn't show.**
   - delete_account_begin(p_clerk_id, p_delete_content, **p_purge_shown uuid[]**).
   - Any other purge refuses with **OPD01** and changes nothing. Fewer is fine.
4. **One stuck place doesn't hold up the rest.**
   - A D4 place (or a host whose events are all stuck) goes into a new places_stuck column. This is not an error, so it commits.
   - purged_at is set once every place is done or stuck, so objects, complete and clerk_id's 24 h clearing go on.
   - State reports places_stuck. The daily job keeps returning the deletion until it's resolved, then the next try purges it.
   - Two internal helpers, account_deletion_settle and account_deletion_stick, granted to nobody.
5. **Switch on: the header photo goes** when storage owner_id is theirs (read before D5). Its path joins the objects, and the place's photo resets (null, 50, 50, 100).
6. **An empty crew goes.** households.crew_id is cleared, then its member rows and the crew are deleted.
- **Also added:** account_deletion_dry_run(clerk_id), service_role only, for the Edge Function's dry run. It returns counts by outcome, the switch and "already deleting", and writes nothing. No other service-role path reads a plan without starting the deletion.

**Proofs: 75/75 on dev, rolled back.**
- New checks:
  - **Fix 3:** a screen that missed H4 gets OPD01, with nothing changed. The real call passes an extra place (H1), and that's fine.
  - **Fix 2:** Y's invite to E2 is closed. A late member gets E2. A host that gained Y is handed over, and its event follows.
  - **Fix 4:** stuck, then stamped and still reported. The guard holds within 24 h, and clerk_id clears after 24 h while the place is still stuck. Once resolved, the place purges and the daily job goes quiet.
  - **Fix 5:** with the switch on, H1's photo resets and is listed for removal. With the switch off, X's photo on H3 stays.
  - **Fix 6:** C1 is gone and H3 lets go of it; C2 stays.
  - **Fix 1:** shown as an outcome only (M, then K: H6 handed over, then purged). One session can't run two deletions at once.
  - **The dry run:** counts, service role only, writes nothing.
- The first full run caught one real slip in my fix 4 (uuid = any((select …)), 42883), which I fixed. Three failures were proof artifacts: they read in the same statement as the change.
- The spec notes the fixes under A8, on the 104 branch.

**Prod, read-only:** D4 would refuse **0 of 38** live places today.

**The fva question.** Read from Harness A's real tokens on dev, claim names only:
- The **"supabase" template carries no fva**. Its claims: app_metadata aud azp email exp iat iss jti nbf role sub user_metadata.
- **Clerk's normal session token (v2) does**, for example [621, -1]: minutes since the first factor, and -1 for no second factor.
- **So this call should send the normal session token** (getToken() with no template). The function verifies it itself, RS256 against the issuer allowlist, as meal-suggestion does. A template token has no sid and is refused.

**The Edge Function didn't exist; it's written now** (supabase/functions/delete-account, deno check clean, not deployed).
- It's a dry run by default: counts, whether the recent check passed, and whether CLERK_SECRET_KEY is set. It writes nothing and calls neither Clerk nor Storage.
- A real run needs:
  - fva ≤ 10 min (otherwise 403 check_again);
  - CLERK_SECRET_KEY (otherwise 503 before anything moves);
  - the shown ids (OPD01 → 409 plan_changed).
- A real run goes: begin → Clerk delete (404 = done) → purge each place → remove the objects → objects → complete.

**Waiting on Dan:** applying 104 on dev, deploying the function there, pushing the branch, and the owner backfill on dev.
