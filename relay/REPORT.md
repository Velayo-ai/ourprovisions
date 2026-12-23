Reported: 2026-12-23 11:58 ET · dev cec6716 · main e5a98c8 · re: Dan's four-step list — step 1 (103 on prod)

## Step 1: migration 103 (created_by lock) is LIVE ON PROD

Applied at 16:58 UTC with Dan's approval at the terminal (the first try earlier was held by the permission check, nothing written):
`npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes -f migrations/103_created_by_lock.sql`, the
file as on dev (LF, 6400 bytes, no diff against origin/dev).

| 103_prodcheck | before | after |
|---|---|---|
| which_db | 7606130613603586966 (prod) | same |
| body md5 | 8ab09ffae6fc85cb6536ad9078ca95ce (096) | **8b8f9467b4a0a55ebf13cad0480aa486** (103, = dev's) |
| acl / security / config | {postgres=X/postgres} · invoker · search_path="" | same |
| trigger | BEFORE UPDATE … FOR EACH ROW EXECUTE FUNCTION households_lock_event_columns() | same |
| live_places | 38 | 38 |
| owner_mismatch | 1 (58ec251c…, the old home) | 1 (same; 103 touches no data) |

Everything read as expected; nothing was different, so no stop. No ledger on prod (as before).
Now on prod: households.created_by changes only through the functions (refused 42501 for members and owners); the app's
own PATCHes (name, budget_goal, photo fields, banner_wordmark) are unaffected (dev proofs 18/18, before and after apply).
Rollback if ever needed: migrations/103_rollback.sql (restores 096's body; refuses once account_deletions exists).
Next on prod for 104: its preflight needs this body, which is now there. 104 stays unapplied everywhere.
