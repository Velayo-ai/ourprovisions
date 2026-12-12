Reported: 2026-12-12 10:33 ET · dev 7d252d8 · main 79a8701 · re: Promote Events to prod, step 2: 096 on prod · prompt bffaf4a

## 096 is on prod (parpauldmbetptkmdwbd), applied 2026-12-12 15:33:13 UTC on Dan's go. 097 not started.

**Compared first:** 096 replaces households_lock_event_columns (prod e1e4b656… = 093's = dev's pre-096) and get_my_households (prod 21ec8c3a… = 094's = dev's pre-096); ACLs owner only / authenticated + service_role. The combined_view column, its check and set_event_combined_view were absent; the lock trigger attached. No dev-only lines or fixtures in the file.

**Backup path:** a rollback built from prod's pg_get_functiondef (both bodies back, get_my_households dropped and recreated with its ACL exactly, the setter, check and column dropped; refuses if an event has a non-auto setting). Tested on dev in a rolled-back transaction: 21ec8c3a… and e1e4b656… inside, column and setter gone; dev unchanged after. Floor: the 11:51 UTC daily backup.

**Applied:** the repo file as is.

**Read-back, by object (= the 096 file):**
- households.combined_view text NOT NULL default 'auto'; CHECK (combined_view = ANY ('auto','always','never')); every row 'auto'.
- get_my_households 8b07d234…, definer, EXECUTE authenticated + service_role; returns the 7 columns + combined_view, has_items.
- households_lock_event_columns 8ab09ffa…, invoker, EXECUTE owner only; trg_households_lock_event_columns attached and enabled.
- set_event_combined_view bb5e40bb…, definer, EXECUTE authenticated only.
- households grants unchanged: authenticated SELECT, UPDATE, DELETE; anon none. No PUBLIC or anon EXECUTE anywhere.

**Inert for today's app, every prod user with a live home (18), in one transaction aborted at the end:**
- get_my_households: 37 rows, every one a home with combined_view 'auto' and has_items false.
- today's own direct write (useProvisions' households update: name, excluded_from_learning), as authenticated: passed 18 of 18 (the wider lock leaves it alone).
- a client write of combined_view: refused 18 of 18 (42501).
- Nothing persisted: every row still 'auto', households' latest updated_at still 2026-12-09 03:51 UTC.

Next: 097 on prod, on Dan's go.
