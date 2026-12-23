Reported: 2026-12-23 11:42 ET · dev cec6716 · main e5a98c8 · re: Dan's four-step list (103 on prod; calm ended-event bug; push 104 + owner plan; family news) — step 3

## Step 3: acctdel/104-draft pushed; the owner plan, nothing changed

**Step 1 status (103 on prod): not applied yet.** The check before read exactly as expected: prod (7606130613603586966),
body 8ab09ffae6fc85cb6536ad9078ca95ce (096), acl {postgres=X/postgres}, invoker, search_path="", the trigger unchanged,
38 live places, owner_mismatch 1 (58ec251c…, the old home). My apply call was held by Claude Code's permission check, so
it waits on Dan's OK in the terminal; nothing was written to prod. Steps 2–4 went ahead meanwhile.

**104 branch:** `origin/acctdel/104-draft` = 07f180f, three files on top of f50643a (already on dev):
migrations/104_account_deletion.sql, 104_proofs.sql, 104_rollback.sql. NOT applied anywhere. Its preflight requires
103's body (8b8f9467…), so it can't run on prod before 103. Vercel builds a preview of the branch (app code = f50643a).

**The two homes with no owner** (read-only, 2026-12-23):
- dev 4e753001…, made 2026-06-28: creator 99074ecb… is a live 'member'; 3 other live members, 1 gone; no owner row.
- prod 58ec251c…, made 2026-07-13: creator a83e3603… is a live 'member'; 1 other live member; no owner row.
Both are homes, host no events, and households.created_by already names the creator.

**Plan (one row per database, not run):** set the creator's live member row to role 'owner'.
- Preflight: the database is one of the two (identity); the place is a live home with a creator; it has 0 live owner rows;
  the creator has exactly 1 live 'member' row. Then the update must touch exactly 1 row, or the whole thing aborts.
- households isn't touched (so 103's lock isn't involved); household_members has no triggers.
- Read-back: 103_prodcheck.sql → owner_mismatch 0, mismatches empty, live_places unchanged.
- Undo: the same row back to 'member' (1 row).
- Order: dev first, read back; then prod on Dan's go.

**What changes for those households once the creator is owner** (051 + App.js isHouseholdCreator):
- The creator can no longer Leave the place (they Delete it instead), and nobody can remove them.
- The creator sees the creator's controls: Delete place, and remove-member buttons for the others.
- 104 (when applied) offers them Transfer ownership; deleting their account hands the home over (it already would: A4
  treats created_by as owner).
- The other members see no change.

Draft script: scratchpad owner_backfill_draft.sql (DO block, identity-guarded; shown to Dan in the terminal).
