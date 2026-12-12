Reported: 2026-12-12 10:29 ET · dev 7d252d8 · main 79a8701 · re: Promote Events to prod, step 2: 095 on prod · prompt bffaf4a

## 095 is on prod (parpauldmbetptkmdwbd), applied 2026-12-12 15:29:31 UTC on Dan's go. 096 not started.

**Compared first:** 095 replaces one function, get_household_member_profiles (same signature and return type; create or replace keeps the ACL). Prod's body before it: 4769cded… = the 094 file's = dev's pre-095. ACL authenticated only. No dev-only lines or fixtures in the file.

**Backup path:** a rollback built from prod's pg_get_functiondef (back to 4769cded…, ACL restored exactly), tested on dev in a rolled-back transaction (it produced 4769cded… inside; dev unchanged after, 069fd19a…). Floor: the 11:51 UTC daily backup.

**Applied:** the repo file as is.

**Read-back:** get_household_member_profiles 069fd19a… (= the 095 file = dev), SECURITY DEFINER, search_path public, extensions; EXECUTE postgres + authenticated only (no PUBLIC, no anon); returns user_id, clerk_id, full_name, email, via_host, place_name (unchanged).

**Inert for today's app, proved for every caller:** in a BEGIN READ ONLY … ROLLBACK, the function called as each live member of each live home on prod (37 callers, 89 profile rows): 0 housemates returned without their email, and every place returned exactly its live members. Inside a home nothing changes; first name only applies only to events, and prod has none.

Next: 096 on prod, on Dan's go.
