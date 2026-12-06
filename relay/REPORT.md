Reported: 2026-12-06 17:15 ET · dev d66bc89 (local 1708d6b) · main 5bbb4da · re: Events slice 2, Part A (094 written; NOT applied) · prompt 46f03fb

# Events slice 2, Part A: migration 094, written and proved rolled back on dev; asking before applying

File: `migrations/094_events_slice2.sql` (local commit 1708d6b). Proofs: `migrations/094_proofs.sql`.
- Parse check on dev (commit → rollback): clean.
- Fixtures: **35/35**, with 094's body inline in one transaction that raises its results, so nothing is kept.

## Diffs
1. **`is_member_of(p)`**: same signature and ACL (create or replace).
   - before: `exists(a live member of p)`
   - after: that, **or** `exists(p is a live event, kind = 'event', whose live host the caller is a live member of)`
   - Still one SQL function. The reverse never holds: membership of E grants nothing on H.
2. **Policies.** Only two still checked membership inline; 092 had already moved `contributors_insert_own` and the contributors SELECT.
   - `list_items.list_items_select` (SELECT):
     - before: `household_id IN (select hm.household_id from household_members hm join users u … where u.clerk_id = jwt.sub and hm.deleted_at is null)`
     - after: `is_member_of(household_id)`
   - `catalog_items."household members can delete their custom items"` (UPDATE): the same inline subquery in USING and CHECK → `is_member_of(household_id)` in both.
   - No other policy or storage policy reads `household_members` (checked on dev).
3. **`get_my_households`**: the same 7 columns.
   - Added: the live events hosted by my homes, **`role = 'via_host'`**, minus any event I'm a direct member of.
   - Order: direct rows (joined_at), then via_host (starts_on).
   - No new column: `role` already says how I reach it.
4. **`get_household_member_profiles`**: two new columns, `via_host boolean` and `place_name text`. The return type changes, so it is dropped and recreated with the ACL restored exactly (authenticated + owner).
   - Added: a household event's host members, minus anyone with their own row.
   - **E17:** to a caller who isn't a live member of the host (a guest), host members come back as first name only, with no clerk_id and no email.
   - **Departure:** a guest still sees the event's *own* members' emails, as standalone guests do today (slice 1). Only host members are reduced.
   - `get_household_user_ids` adds the host member ids.
5. **`create_event`**:
   - `p_host_household_id`: the caller must be a member, and the host a live `kind = 'home'`. Slice 1's "not yet" refusal is gone.
   - **A household event gets no member rows:** the creator is aboard through the host, like every host member. A standalone creator is still its first (owner) member.
6. **`set_event_host(p_event, p_host)`** (new):
   - Attach needs a member of both; the host must be a live home, never the event itself.
   - Detach (`p_host` null) needs a member of the event.
   - It writes `host_household_id` as the owner, the way `update_event_dates` writes past the column lock.
7. **`bootstrap_new_user`** (082 no-op branch) and **`join_household`** (no-op branch): a live host member's tap on a household event's invite is a no-op. No guest row is made, and the code isn't used.
8. **Index** `idx_households_host_event` on `households(host_household_id) where kind = 'event' and deleted_at is null`.
9. **`get_list_items_for_households(uuid[])`** (new):
   - Each id is checked with `is_member_of`; at most 10 ids.
   - Rows are tagged `household_id`; staples are read per row's household.
   - Catalog ownership as in 092: global, or the row's own household.
   - Today's single-id RPC stays.
10. **One-trip shape: no function changes.**
    - The session is the host's `shopping_sessions` row.
    - Event check-offs write the event's `household_id` / `cycle_id` with the host's `session_id` (plain FKs). A host member is allowed this by the host branch.
    - Wrap up from All calls `archive_trip_items` / `close_cycle` once per list, from the client.
    - Untouched: `insert_list_item` 43cb8b68…, `archive_trip_items` 97590587…, `close_cycle` e58456b6…, and the shopping_sessions / list_item_events / list_items write policies.
11. **kind audit (E15):**
    - `trip_reality` keeps event trips **in**, with no change: a combined trip is the host's session, and a standalone event's trips are judged by the same signals.
    - No household count or R2 invite-pivot query exists in the database (Step 0 #8), so nothing needs filtering.
    - Store learning follows the session.
    - Staples stay per list.

## Fixtures: 35/35, rolled back
Truth table:
- member of H, not of E (A2, no invite) ✅
- member of E, not of H (guest C): E ✅, H ❌
- standalone, member of E (B) ✅
- standalone, member of neither (A on B's event) ❌
- neither (B on e1) ❌
- left H (A2 after `leave_household`) ❌, and gone from `get_my_households`
- E soft-deleted ❌ for the host member A and for the guest C

Plus:
- `create_event` with a host: no member rows; the creator reaches the event through the host.
- `get_my_households`: A2 gets e1 as via_host. Guest C gets e1 as member, and never Harness A.
- **Guest: 0 rows of the host** (list, catalog, meals, staples, contributors, the household row, invites), against seeded host rows. The host's list RPC refuses the guest (42501).
- **E17:** the guest sees 2 host members as "Harness" · "Harness A", with no email and no clerk_id; the only email in the response is the guest's own. A host member (A2) gets host members in full.
- Profiles refuse a non-member.
- `create_event` refuses a host the caller isn't a member of, and an event as a host.
- **E19 `set_event_host`:**
  - It refuses: a non-member of the host, a non-member of the event, and an event as the host.
  - Attach: A2 is aboard with no invite. Detach: A2 is gone.
  - A host member who was also invited as a guest stays after a detach.
- **Invite no-op:** a host member's tap through `join_household` and through `bootstrap_new_user` (joined_via_invite false), with no row and the code not used.
- **Combined list RPC:**
  - It refuses a guest asking for [e1, Harness A].
  - For a host member, one call returns rows tagged per household (`{e1: 1, Harness A: 2}`).
- **Combined trip:** `{"sessions_on_trip": 1, "event_sessions": 0, "event_item_on_host_session": true, "event_check_event": true, "host_cycle_closed": true, "event_cycle_closed": true}`
- **Home-only trip, byte-for-byte:** the same snapshot without 094 and with it: `{"item": {"qty": 2, "status": "bought", "deleted": true, "on_trip": true, "deleted_via": "wrap_up", "in_trip_cycle": true}, "cycle": {"closed": true, "item_count": 0, "sessions_count": 3}, "events": ["checked"], "list_rows_open": 0, "session_is_home": true, "open_cycles_after": 0}`

## Next
On Dan's go:
1. Apply 094 on dev through the CLI.
2. Read back the md5 per function, both policies' expressions, each ACL exactly, the index, and the ledger row.
3. Run the flag-off full set against the dev DB with 094 applied.
4. Then Part B.

No prod, no main, no SESSION END.
