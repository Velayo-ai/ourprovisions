Reported: 2026-12-12 10:44 ET · dev 7d252d8 · main 79a8701 · re: Promote Events to prod, step 2: 097 on prod (step 2 complete) · prompt bffaf4a

## 097 is on prod (parpauldmbetptkmdwbd), applied 2026-12-12 15:43:25 UTC on Dan's go. Step 2 is complete: 093 → 097 on prod.

**Compared first:** 097 replaces get_my_households (prod 8b07d234… = 096's = dev's pre-097, ACL authenticated + service_role); get_contributor_names was absent. The file's header line "prod's get_my_households is the pre-093 shape" is out of date now that 093–096 are on prod.

**Not inert, by design (Dan ruled: apply):** the member catch-up client (12-09 promotion, main 79a8701, all users, no flag) was written to degrade without 097 and lights up with it: "Added by <first name>" for a contributor who left (get_contributor_names, asked only for a contributor the phone doesn't know as a member: prod has 0 such live rows today), and "N aboard" catching up from get_my_households.member_count (a refresh only when the count disagrees with the members held; both count live membership rows). No visible change today; faster catch-up after a join or a leave.

**Backup path:** a rollback from prod's pg_get_functiondef (get_my_households back to 8b07d234… with its ACL exactly; get_contributor_names dropped), tested on dev in a rolled-back transaction (8b07d234… inside, the name lookup gone; dev unchanged after). Floor: the 11:51 UTC daily backup.

**Read-back:** get_contributor_names 44334771… (= the file = dev), definer, stable, search_path public, EXECUTE authenticated only, returns user_id, first_name. get_my_households cdfd20e8… (= the file = dev), definer, stable, EXECUTE authenticated + service_role, returns the 9 columns + member_count. No PUBLIC or anon EXECUTE.

**Every prod user with a live home (18), BEGIN READ ONLY … ROLLBACK:** get_my_households 37 rows, member_count = the live member count for all of them (0 off); get_contributor_names for their own places: 21 names, every one a bare first name (no email, no space); for a place they're not in: refused 18 of 18 (42501).

**Logs:** prod's edge-log stream since 15:13 UTC shows only health checks and the photo sweeps (the same as the whole previous day), so it doesn't show app requests: no client-side confirmation from logs either way.

## Step 2 summary (prod parpauldmbetptkmdwbd, 2026-12-12 UTC)
| migration | applied | replaced (prod = dev's pre-state) | backup path |
|---|---|---|---|
| 093 | 15:13:28 | get_my_households (prod's f562729f…, same query, other formatting: preflight line added in the prod copy) | prod copy of 093_rollback, exact pre-093 body |
| 094 | 15:26:04 | 7 functions + 2 policies, all identical | rollback from prod's definitions, dev-tested |
| 095 | 15:29:31 | get_household_member_profiles, identical | same |
| 096 | 15:33:13 | 2 functions, identical | same |
| 097 | 15:43:25 | get_my_households, identical | same |

Next: step 3, the code to prod with Events OFF (main = 3edb12f), on Dan's go. Deferred to the step 6 report (Dan): commit the 093 prod copy; DEV_SETUP gains pg_dump; 097's out-of-date header line.
