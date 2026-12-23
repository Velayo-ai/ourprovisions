Reported: 2026-12-23 14:57 ET · dev 1b7ee9d · main e5a98c8 · re: prompt 76dedf5 parts 2 and 3 (Dan: "yes go ahead with all four on dev") · prompt 76dedf5

**1. 104 is applied on dev.**
- The proofs ran again first: 75/75, rolled back.
- Applied through the CLI on dev (identity 7642734024280108049).
- Read-back:
  - account_deletions: no client grant, RLS on, no policy.
  - trg_users_refuse_deleted_clerk is in place.
  - 14 functions, each with its ACL as granted, definer, search_path "".
  - **Every stored body's md5 equals the file's.**
- Ledger 20261223195611 104_account_deletion.
- **Not on prod** (A9 first: the verified off-site dump).

**2. Pushed:** origin/acctdel/104-draft at 6b77bb2 (fixes bee0477, dry-run function 59975e4, Edge Function 3769717, the apply note).

**3. The delete-account Edge Function on dev: a dry run only.**
- Deployed (version 1, ACTIVE, verify_jwt false).
- As Harness A, from inside its signed-in page (the token never left the browser):
  - dry_run → 200: places 665, hand_over 1, leave 0, creator_moves 0, purge 664, content_switch true, already_deleting false, recent_check false (fva 621 min), clerk_key_set false.
  - The default (no dry_run) is the same dry run.
  - The "supabase" template token, no token and a garbage token → 401.
- The SQL cross-check agrees exactly: Harness A's live home (handed over) plus the 664 places it created and soft-deleted in earlier walks (purged, A4/D3).
- No account_deletions row was written. Nothing was deleted, and neither Clerk nor Storage was called.
- **The real run needs CLERK_SECRET_KEY, so I stopped there. Set it yourself (never in chat):**
  - Clerk dashboard → the **dev** instance (many-puma-34) → API keys → **Secret key**.
  - Supabase dashboard → the **dev** project zxwtxjjmssykhqrghouf → **Edge Functions → Secrets** → add CLERK_SECRET_KEY.
  - Or in your own terminal: npx supabase secrets set CLERK_SECRET_KEY=… --project-ref zxwtxjjmssykhqrghouf.
- The function reads it on each call; no redeploy is needed.
- **The fva answer** (relay 9cf5c91): use Clerk's normal session token. The template carries no fva.

**4. The two old homes with no owner: dev done.**
- Dev home 4e753001… (made 2026-06-28): the creator's live member row is now owner. One row, preflight passed.
- Read-back: owner plus 3 members unchanged. Dev overall: **owner_mismatch 0**, 103 live places unchanged.
- Undo, if ever needed: that row back to member.
- **The prod home 58ec251c… waits for your own typed go.** Same script; it picks the place by database identity and refuses unless the shape is exactly as planned.

**Next, not started:**
- The client: screens 2–4, sending the session token and the shown ids, Clerk reverification on check_again.
- The daily job beside the photo sweep (account_deletions_due).
- A real end-to-end run on a throwaway dev account once the key is set.
- 104 to prod after A9's dump.
