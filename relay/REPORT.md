Reported: 2026-12-12 10:26 ET · dev 7d252d8 · main 79a8701 · re: Promote Events to prod, step 2: 094 on prod · prompt bffaf4a

## 094 is on prod (parpauldmbetptkmdwbd), applied 2026-12-12 15:26:04 UTC on Dan's go. 095 not started.

**Compared first: what 094 replaces on prod = dev's pre-094 (the repo's last definition before 094), byte for byte (md5 without CR):**
is_member_of efd2d166 (029) · get_my_households b522dd39 (093) · get_household_member_profiles 6bddf090 (051) · get_household_user_ids 8c73bdfc (051) · create_event b4eb4dcd (093) · bootstrap_new_user e7e524ff (082) · join_household 38ca367e (030). Both policies (list_items_select; catalog_items "household members can delete their custom items") = the inline household_members subquery 094's dev report recorded as "before". set_event_host, get_list_items_for_households and idx_households_host_event absent.

**Backup path:** 094 has no rollback file, so one was built from prod's own definitions (pg_get_functiondef of the seven, the two policies' expressions; drops the two new functions and the index; get_my_households and get_household_member_profiles dropped and recreated with their ACLs exactly). Tested on dev in a rolled-back transaction: the new functions gone and is_member_of back to efd2d166 inside it; dev unchanged after. Refuses while a live household event exists. Floor: the 11:51 UTC daily backup.

**Applied:** the repo file as is (no dev-only lines, no fixtures; cmp-identical copy).

**Read-back, by object (= the 094 file's bodies, each):**
- bootstrap_new_user 90aa2fc9 · join_household 235a07ec · is_member_of 5e91bbd9 · get_my_households 21ec8c3a · get_household_user_ids f8033293 · create_event 73bfe102: definer, EXECUTE as before (authenticated, + service_role where it had it).
- get_household_member_profiles 4769cded, returns user_id, clerk_id, full_name, email, via_host, place_name; EXECUTE authenticated only.
- new: set_event_host e45783d7, get_list_items_for_households 0939491c; definer, EXECUTE authenticated only.
- No PUBLIC or anon EXECUTE on any of them.
- policies: list_items_select USING is_member_of(household_id); catalog_items "household members can delete their custom items" USING + CHECK is_member_of(household_id).
- index idx_households_host_event ON households (host_household_id) WHERE kind = 'event' AND deleted_at IS NULL.

**Inert for today's app (main 79a8701):**
- A real member, as authenticated, in a BEGIN READ ONLY … ROLLBACK: get_my_households 5 rows, 0 via_host; is_member_of true for each; get_household_member_profiles = the live member count for every place (5,5,1,3,2), 0 via_host profiles; 503 list rows visible. Today's code matches profiles by user_id, so the two new columns are ignored; join_household / bootstrap_new_user change only for a household event's invite (none exist).
- list_items visibility across EVERY prod user, old inline policy vs new: 2523 → 2518 (user, row) pairs; 0 gained; 5 lost, all to 3 users whose accounts are closed (users.deleted_at set): is_member_of excludes closed accounts, the old inline check didn't. The same rule dev has run since 12-06.

Next: 095 on prod, on Dan's go. Deferred to the step 6 report (Dan): commit the 093 prod copy (f562729f… preflight) so the repo matches what ran; DEV_SETUP gains pg_dump.
