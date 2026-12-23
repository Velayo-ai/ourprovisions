Reported: 2026-12-23 08:48 ET · dev f50643a · main e5a98c8 · re: Dan: ship the created_by lock alone as 103 (dev, then prepare prod and stop); account deletion becomes 104, D1–D7 yes, proofs on dev, don't apply

## 103: the created_by lock, applied on dev and ready for prod

**What it does.** Before 103, any member could PATCH `households.created_by` to themselves. created_by is what Delete and the owner-only checks read. On today's body, proof 2 showed a member making themselves owner of a home.
- 103 adds `created_by` to `households_lock_event_columns`, so a client role gets 42501.
- Nothing else changes: no table, grant or data.
- Definer functions and service_role keep their path.
- The client never writes created_by. It only sends name, budget_goal and the banner columns.

**Dev:**
- The parse check passed.
- Proofs: 18/18 with the body spliced in (rolled back), then 18/18 again after the apply.
  - Members and the owner are refused on a home, a standalone event and a hosted event.
  - The app's three PATCHes still work.
  - The older locks still hold.
  - A non-member reaches no row.
  - service_role and postgres can still move it.
- Applied at 13:38 UTC through the CLI with LF line endings.
- Read back: database 7642734024280108049; body 8b8f9467b4a0a55ebf13cad0480aa486; acl {postgres=X/postgres}; invoker; search_path=""; trigger unchanged.
- Ledger row: 20261223133843 103_created_by_lock.
- The pre-push on f50643a was green:
  - Jest: 1969 in each of 4 modes.
  - Walks: 11/11 (budget-goal 35/35 and others 20/20, against dev with the lock on).
  - The verdict was ASK (migration files only), covered by Dan's go. Pushed 3b73f95..f50643a; the post-push had nothing left to run.

**Prod: prepared, NOT applied. Waiting for Dan's go.**
- Read-only check today (`migrations/103_prodcheck.sql`): prod 7606130613603586966 has 096's body (8ab09ffa…), the same trigger, acl postgres only, and 38 live places.
- The preflight refuses any body except 096's, so 103 applies to prod exactly as on dev.
- The apply: `npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes -f migrations/103_created_by_lock.sql`.
- Then run 103_prodcheck again. Expect body 8b8f9467… and the same owner counts.
- No client deploy goes with it.
- Rollback if needed: `103_rollback.sql` restores 096's body (md5 checked identical).

**Found in real data (read-only, no names).** One home on dev and one on prod predate owner rows: the creator is a live 'member' with no owner row (made 2026-06-28 and 2026-07-13). The app shows nobody there as owner, so nobody sees Delete. This is not the hole being used. I haven't changed it: backfilling the creator to owner would change what that family sees, so it's Dan's call.

## 104: account deletion, proofs on dev, NOT applied

- It's on local branch `acctdel/104-draft`, commit 07f180f. Not pushed.
- **Changes from the 103 draft:**
  - The lock section is removed, since 103 owns it.
  - The preflight requires 103's body.
  - The rollback leaves the lock in place.
  - D1–D7 are marked as ruled ("yes, as recommended").
- **Proofs on dev** (body spliced in, rolled back; invented people only):
  - The first full run gave 45/46.
  - **Found:** proof 18 assumed a fixed purge order. The order is: hosted events first, then the rest in uuid order (random).
  - **Fixed:**
    - The proof now checks the set {E2, E5, H2, H4} and that E5 comes before H2.
    - `account_deletion_state` now keeps the purge order explicitly (with ordinality), not by accident.
    - Two helper bugs in the proofs file itself were fixed first (`= any ((select array_agg…))`).
  - **Then 46/46, twice.** Afterwards: 0 fixture users, no account_deletions table, no 104 functions on dev.
- **D7 on real data:** the proof now allows the old-shape homes above and fails on any other owner mismatch. It passed.

**My mistake:** a failed house-lock acquire didn't stop my command chain, so the two 46/46 proof runs went without the lock, during the pre-push walks (13:44–13:45). Every walk passed, and nothing was left behind. I've noted the fix: gate the whole block on the acquire.

**Still open:**
- Dan's go for 103 on prod.
- When to apply 104 on dev.
- `fva` in the Clerk "supabase" JWT template.
- CLERK_SECRET_KEY, which Dan sets himself as an Edge Function secret per project.
