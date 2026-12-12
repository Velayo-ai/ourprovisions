Reported: 2026-12-12 10:14 ET · dev 7d252d8 · main 79a8701 · re: Promote Events to prod, step 2: 093 on prod · prompt bffaf4a

## 093 is on prod (parpauldmbetptkmdwbd), applied 2026-12-12 15:13:28 UTC on Dan's go. 094 not started.

**Dev push first (Dan's yes):** 8cfdb32..7d252d8, four harness/docs commits (240edd7 one server per build, 7cb0f55 the nightly's leftover-server sweep, 7d252d8 the events walks' leftover-event sweep, 8bc9daa DEV_SETUP). App tree still 3edb12f's. Tonight's Windows nightly is the proof of the stale-server explanation.

**Target:** a scratch CLI folder linked only to prod (the repo's link stays dev). Read back: project ourprovisions, parpauldmbetptkmdwbd, production, system_identifier 7606130613603586966. The CLI refuses a prod write without --yes.

**Backup path:** (1) 093's rollback as a prod copy, its get_my_households the exact pre-093 prod body (hash f562729f… checked); 093 changes no existing data beyond the added columns, so this is a complete undo, and it refuses while a live event exists. (2) a snapshot of prod's pre-093 households columns, policies, grants, triggers and get_my_households. (3) the Supabase daily physical backup, 2026-12-12 11:51 UTC (PITR off). No fresh pg_dump: this Mac has no pg_dump or Docker.

**The prod copy:** 093 without its fixture block, and one preflight change: prod's pre-093 get_my_households was the same query formatted differently (the select list on one line, stored with CRLF), hash f562729f…, not dev's e5262f77…, so the file's preflight would have refused. Added f562729f… to the accepted list. No other difference from the file.

**Read-back, by object (= dev's recorded 093 read-back exactly):**
- households columns: kind text NOT NULL default 'home' · host_household_id uuid · starts_on date · ends_on date · brought_back_from uuid. Checks households_kind_valid, households_event_dates, households_event_links. Rows: 54, all kind home, no dates, no host.
- policies on households: households_select (unchanged), households_update (unchanged); households_insert dropped.
- grants on households: authenticated DELETE,SELECT,UPDATE (INSERT revoked); anon none; postgres / service_role unchanged.
- triggers: trg_households_lock_event_columns, trg_household_invites_event_expiry.
- functions (md5 without CR; ACL beyond the owner): can_host_event f9f5f433… authenticated EXECUTE, definer · create_event b4eb4dcd… authenticated, definer · update_event_dates 1a364688… authenticated, definer · get_my_households b522dd39… authenticated + service_role, definer, returns household_id, name, role, kind, starts_on, ends_on, host_household_id · households_lock_event_columns e1e4b656… nobody, invoker · household_invites_event_expiry 755e48c4… nobody, definer. No PUBLIC or anon execute anywhere.
- fixture rows 0.

**Inert for today's app (main 79a8701), proved:** the code never inserts into households (only reads by named column and updates name / photo / learning); new households come from create_household and bootstrap_new_user, both SECURITY DEFINER owned by postgres. Live call in a BEGIN READ ONLY … ROLLBACK transaction as authenticated with a real member's claims: get_my_households returns that member's 5 households, all home, the original three columns first; RLS shows the same 5; authenticated can no longer INSERT into households.

Next: 094 on prod, on Dan's go: what it replaces on prod is compared with dev's pre-094 bodies first.
