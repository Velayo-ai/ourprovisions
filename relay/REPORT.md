Reported: 2026-12-13 14:23 ET · dev 6a8f1ee (local 74e0741) · main 8387958 · re: Promote swipe-Undo (756d034 + A1) to prod (steps 1–3; main pending Dan's go) · prompt b8818b0

# Swipe-Undo promotion: 098 is on prod; main waits for Dan's go

## 1. Walk fixes: 6a8f1ee (harness only; Jest 1628/1628), pushed to dev on Dan's yes
- **household-events-walk E26:** waits for the countdown AND the count line together. The card can show before its count reads the add.
- **wagon H1:** times its tap from when Great picks appears, not from the tub tap. The hold arms 1.5 s after Great picks shows, and a late Great picks made the tap land unarmed. It then waits up to 1.2 s for "Hold to give back" instead of reading it at a fixed 200 ms.

## 2. Full set on 6a8f1ee: GREEN IN ONE RUN
Three local builds, each checked to carry 6a8f1ee and undo_list_removal. Both views; house lock held.

| build | walks | Jest |
|---|---|---|
| Events | 14/14 PASS (household-events-walk and wagon included) | events off 1628/1628 · events on 1628/1628 |
| One add | 43/43 PASS | one add off 1628/1628 · one add on 1628/1628 |
| Flag-off | 30/30 PASS | Ask off 1628/1628 · Ask on 1628/1628 |

## 3. 098 on PROD: applied 2026-12-13 19:22 UTC on Dan's go
- **Route:** the Homebrew CLI 3.5.0, `db query --remote=parpauldmbetptkmdwbd -f --yes`. No link; the repo stays linked to dev (zxwtxjjmssykhqrghouf). The prod connection is read-only (supabase_read_only_user), so it was used for reads only.
- **Prod copy:** the file with its preflight expecting only prod's system id 7606130613603586966. It had no fixture block to strip, and the ledger insert stays commented out.
- **Preflight, read-only, just before** (connection ref confirmed parpauldmbetptkmdwbd):

| check | prod | = dev |
|---|---|---|
| 088 status_changed_at | present | ✓ |
| 090 deleted_by | present | ✓ |
| 091 deleted_via | present | ✓ |
| list_item_meals columns | list_item_id uuid, meal_id uuid, created_at timestamptz, quantity_contributed numeric, add_count integer | ✓ |
| list_items_resurrect_cleanup | 4ec43f535291820e99eb9ce0ffc66880 | ✓ |
| list_items_picked_by_guard | d2f7e0cfee46cb5b90fbae7795c78183 | ✓ |
| list_items_stamp_deleted_by | cc6224af4bc4b8fa511c08bb1f35642b | ✓ |
| list_items_stamp_status_changed_at | ac36b001fc182d8ba1b06c82522135fb | ✓ |
| undo_list_removal | absent | — |

- **Read-back:**
  - which_db 7606130613603586966;
  - body md5 (CR stripped) **fe350857b896f57a597b46dbcef1621f** = dev = the file;
  - ACL exactly `{postgres=X/postgres,authenticated=X/postgres}`;
  - SECURITY DEFINER, search_path=public, owner postgres, one function;
  - the four trigger bodies unchanged (as above).
  - Prod has no ledger, so this read-back is the record.
- **Addendum** in 098's header: commit 74e0741 on dev, **local; not pushed yet**.
- Prod's client (main 8387958) never calls 098.

## 4. Main: prepared, NOT pushed (waiting for Dan's go)
- **Instant Rollback target:** dpl_B453C6beobRtNVDHHjJ5mhNL4xMu (main 8387958, Ready, current Production).
- **Tree-identity commit 6ba6f55** = `commit-tree 74e0741^{tree} -p 8387958`:
  - `git diff 74e0741 6ba6f55` is empty;
  - `git diff --stat 8387958 6ba6f55 -- src` lists exactly the five app files changed in 9bae067..74e0741: App.js, hooks/useProvisions.js, lib/askPicks.js, lib/askPicks.test.js, lib/othersChanges.test.js;
  - riding along, not deployed: migrations/ (3 files) and tools/ (4).
- **Ask:** push dev 74e0741 (the addendum), then `git push origin 6ba6f55:main`, a fast-forward from 8387958.

Not done yet: steps 4–5 (main, the deployed-build checks).
