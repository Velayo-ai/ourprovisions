Reported: 2026-12-23 04:48 ET · dev 3b73f95 · main e5a98c8 · re: prompt 17adf35 part 3, account deletion begins · prompt 17adf35

# Part 3: account deletion. Drafted, stopped for Dan.

**Nothing touched a database, and no account was deleted anywhere.**
- The spec is filed on dev (27bd85a), as it stands on handoff 63edf57, which adds the no-email path.
- Migration **103** (102 is trip_records), its rollback and its proofs are written. They're committed only on the local branch `acctdel/103-draft` (ec8fb0f), not on dev and not pushed.
- All three parse with the Postgres parser, run offline: 41, 18 and 139 statements.
- The plpgsql bodies are first checked when the proofs create them. **The proofs have not run.**

## What the code says against the spec

I read migrations 000–102, src/ and the Edge Functions. The spec's "what the code says today" holds. These go against it or are missing from it:

1. **The migration number:** the spec says 102. Next free is 103.
2. **The no-coming-back guard has a side door.** The `users_insert` / `users_insert_own` policies let a signed-in client insert its own users row directly (000:1291). A guard inside bootstrap_new_user alone is not enough. 103 puts it on the table as a trigger, which covers both paths.
3. **A live hole, on prod too:** any member can make themselves owner today.
   - households_update only checks membership (005), and authenticated holds UPDATE on the table.
   - The lock trigger (096) doesn't cover created_by.
   - delete_household trusts created_by, so a member could PATCH created_by and then delete the place.
   - 103 adds created_by to the lock. It could ship alone, ahead of deletion, as a tiny migration. Dan's call.
4. **"Owner" means two things:**
   - households.created_by: delete_household, get_place_loss, household events.
   - role='owner': leave_household, remove_member.
   - Nothing keeps them in step. 103 moves both together through one function, and a proof counts real places where they disagree.
5. **gift-photos is filed by gift id** (`{gift_id}/…`), not by household folder. A6's "listed by the household's folder" misses those files, so 103 lists each gift's folder.
6. **A purge reaches into other places:**
   - Other households' gift receipts cascade with the giver's gifts.
   - A hosted event's check-offs point at the host's sessions.
   - `brought_back_from`, other people's hidden-item rows, and old pre-092 cross-place custom items.
   - "Every other household's counts unchanged" can't hold for receipts as the foreign keys stand (D2).
7. **user_hidden_items is keyed by clerk_id, not user id.** It has to go before the Clerk id is replaced; 103 does that.
8. **storage.objects.owner_id holds the uploader's Clerk id,** including in places that carry on. 103 clears it (D5). The preflight refuses to run if postgres can't update that table.
9. **A4 vs A6:** a household event purged with its host can still have guests, and A6's guard refuses any place with a live member (D1).
10. **A5's table leaves out about 17 user columns.** Among them: velayo_crews.created_by, invited_by, accepted_by, and other people's referred_by pointing at the person. The proofs now list every foreign key to users and households and fail on a new one.
11. **102 vs A5 on trips:** the prompt settles it. wrapped_by is cleared, and a purged solo place takes its records.
12. **`fva` is not confirmed.** The app's token comes from the Clerk JWT template "supabase", and verifyCaller returns only `sub`. Check in the Clerk dashboard that this template carries `fva`, or the function can't enforce the 10-minute recheck.
13. **Device keys:** A10 clears `op_*`, but `activeHouseholdId:<clerkId>` and the sessionStorage invite keys aren't `op_*`. The client has to clear those too.

## What 103 does

- **The outcome of every place is decided in one function**, `account_deletion_plan`. The preview (screen 2) and the deletion both read it, so the screen can't promise something the deletion won't do.
- **Ownership moves only through `household_set_owner`.** It changes role and created_by together, with the place locked. A13's `transfer_household_owner` and A4 both use it.
- **`delete_account_begin` is one transaction:** A7 (when the switch is on), A4, A5, the empty marker, and the account_deletions row. A second request returns the same answer.
- **`purge_household` purges one place per call**, children first. It only takes a place on that deletion's plan, locks it, and refuses while it has a live member with an open account. It returns the storage folders to remove.
- **Two stamp functions** handle the rest:
  - `account_deletion_mark` stamps clerk, objects and complete.
  - `account_deletions_due` is for the daily job. It clears the Clerk id 24 h after completion.
- **trip_records:** wrapped_by is cleared, and a solo place's records go with it.
- **Grants:**
  - The table has none for any client role.
  - `transfer_household_owner` and `account_deletion_preview` are EXECUTE for authenticated only.
  - begin, purge, mark and due are EXECUTE for service_role only.
  - The helpers have no grants at all.

## Decisions for Dan (D1–D7, also in the file's header)

- **D1:** a household event whose host home is purged, but which still has a live guest, becomes standalone with the earliest guest as owner. The spec says it's purged with the host; that would delete a guest's place.
- **D2:** purging a place deletes its gifts, and other households' receipts of those gifts go with them. Their copied meals and photos stay.
- **D3:** a place the person created and soft-deleted earlier is purged even if someone's member row there is still live. The place is already gone for everyone.
- **D4:** if another place still uses this place's custom items (pre-092 data), the purge is refused and nothing is deleted. The daily job reports it; there's no silent loss.
- **D5:** clear storage.objects.owner_id for everything the person uploaded.
- **D6:** with the switch on, gifts of their recipes are revoked and the gift photos removed.
- **D7:** to hand over, the caller must be both created_by and the live owner row.

## The proofs (written, not run)

- **Invented people only:** X is deleted with the switch off and W with it on, across 10 fixture places that cover every A4 case. Everything is rolled back.
- **Read-only against real dev data:** other households' row counts must stay unchanged, and the owner-consistency check (D7).
- **They cover:**
  - grants and foreign-key coverage;
  - the created_by lock;
  - the plan and the preview;
  - hand-over refusals and success;
  - the empty marker;
  - every A5 row;
  - a scan of every text, json and array column for the person's email, name and Clerk id;
  - idempotency;
  - the old Clerk id refused while the same email signs up fresh;
  - the purge guard, its order, and zero rows left;
  - the stamps and the daily job;
  - A7.
- **Not provable in SQL**, so it goes to the Edge Function's dry run: Storage API removal, the Clerk delete, `fva`, kills across transactions, and two connections at once.

## Where the Clerk secret key goes (Dan sets it; its value never goes in chat or git)

- **Secret name `CLERK_SECRET_KEY`, as a Supabase Edge Function secret,** one per project:
  - **dev:** project `zxwtxjjmssykhqrghouf`, with the dev Clerk instance's key (`sk_test_…`, instance many-puma-34);
  - **prod:** project `parpauldmbetptkmdwbd`, with the production Clerk instance's key (`sk_live_…`).
- **Where to set it:** Supabase Dashboard › that project › Edge Functions › Secrets. Or `npx supabase secrets set CLERK_SECRET_KEY=… --project-ref <ref>` in Dan's own terminal.
- **Not in Vercel** (the browser must never have it), and not in any .env file.
- **`CLERK_ISSUER`** is already a project secret wherever meal-suggestion runs. Prod's must name the production instance; the delete-account function reads the same one.
- **Clerk Dashboard:** "Allow users to delete their accounts" stays off (A9).

## Next, each on Dan's go

1. Dan rules on D1–D7, and on whether to ship the created_by lock (item 3) on its own first.
2. Run the proofs on dev with 103 spliced in, rolled back. Fix what they find.
3. Apply 103 on dev and read it back.
4. The Edge Function delete-account with a dry run (counts only). It needs `CLERK_SECRET_KEY` on dev first.
5. The client: Help links (A14, can ship any time), then hand over, then delete.
