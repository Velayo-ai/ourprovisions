Reported: 2026-12-06 08:42 ET · dev 3663f0e (origin/dev 8a33f4a) · main 5bbb4da · re: 092 prod + Events slice 1 on dev · prompt c6fa2ac

# Part 1: 092 is on prod (no client change; main doesn't move). Part 2 waits for Dan's go.

1. **Read-only on prod** (system id 7606130613603586966, by `pg_control_system()`): 0 cross-household custom rows in `list_items`, `meal_ingredients` and `household_staples`.
2. **Bodies:** `insert_list_item` bedbc0a3…, `get_list_items_for_household` a504014b… (CR-stripped md5), exactly what 092 was written against. `adjust_list_item_quantity` (511418…) and `is_member_of` (efd2d1…) are identical to dev's. Prod has no pg_net, and no user-defined triggers on the fixture's tables except `list_items`' four, which dev has too.
   - **Ledger:** prod has no `supabase_migrations` schema at all, and 092's ledger insert is commented out (dev only). There is no ledger step on prod.
3. **Dan's go, then apply:**
   - CLI relinked to `parpauldmbetptkmdwbd`; the system id confirmed through the CLI as 7606130613603586966 (postgres).
   - A **parse check first** (the file with commit→rollback): exit 0. Preflight, the change, VERIFY and the fixture all ran; the closing SELECT after the rollback read the old state.
   - **Applied 2026-12-06 13:41 UTC**, exit 0.
4. **Read back by object** (the CLI's closing SELECT, and again independently over the read-only connection):
   - `insert_list_item` **43cb8b68…** and `get_list_items_for_household` **2cea2b96…**, equal to dev's.
   - ACLs: `authenticated=X` plus the owner only (closing SELECT: `authenticated=EXECUTE`).
   - `contributors_visible_to_household` USING: `EXISTS (… list_items li WHERE li.id = list_item_id AND is_member_of(li.household_id))`. It was `true` before.
   - `contributors_insert_own` CHECK: own `user_id` AND `EXISTS (… li.deleted_at IS NULL AND is_member_of(li.household_id))`.
   - `list_items_write` / `list_items_update` CHECK: `is_member_of(household_id) AND EXISTS (catalog_items ci … ci.is_global OR ci.household_id = list_items.household_id)`.
   - 4 + 4 policies. `fixture_rows` 0; no `@fixture.invalid` users or `092-` houses left.
5. **CLI relinked to dev** `zxwtxjjmssykhqrghouf`; system id confirmed as 7642734024280108049. The step 6 reads used `--remote=<prod ref>` per query, so the link stayed on dev.
6. **Prod sanity read as Dan** (SQL as his user with role authenticated, inside begin…rollback; the harness never signs in on prod):
   - **Madbury:** RPC 0 rows = RLS 0 rows. Madbury's list is genuinely empty: 0 live rows of 366, last change Dec 2.
   - **Golf Weekend - October 2026**, Dan's one live list: **RPC 9 = RLS 9**, including all 6 custom items (the ownership filter drops none of his own). "Added by" returns for 4 items (4 contributor rows, 2 adders).
   - **Other households' contributor rows visible to Dan: 0.** Before 092, every signed-in user could read every household's.

**Departures:**
- The step 6 read used a live household with a non-empty list (Golf Weekend), because Madbury's list is empty right now.
- The read-only connection can't switch roles, so the as-Dan read went through the CLI (`--remote=<ref>`, begin…rollback).

Waiting for Dan's go on Part 2 (events walk, 093 on dev, flag on for Preview + Development, close mode, push).
