Reported: 2026-12-05 22:10 ET · dev 50a0ce8 (local; origin/dev 8848b10) · main 5bbb4da · re: Security fix 092 + Events slice 1 093 · prompt 95a8f79

# Security fix 092 + Events slice 1 093: report

**Where it stands.** Four local commits on `dev`, **none pushed**. 092 is **applied on the dev database** and proven by SQL. 093 and the client are **committed locally, not applied, not pushed**: Dan's ruling mid-run, "not before the full set runs from the desktop".

```
50a0ce8  Events slice 1 client (behind REACT_APP_FEATURE_EVENTS)          local only
6f30b8f  093 (not applied): Events slice 1 schema                          local only
8a33f4a  092 on dev: list ownership                                        applied on dev DB; local commit
4a42809  dd8fef3 cherry-picked (-x)                                         local commit
```

**Two blockers this session (this Mac)**
- **Supabase CLI.**
  - npm's 2.106.0 binary ships with an invalid code signature. It is byte-identical to the registry copy. macOS 27.2 kills it at launch (SIGKILL).
  - I ran an ad-hoc-signed copy from the scratchpad, from a clean workdir (the repo's `.env.local` fails the CLI's parser), and `supabase/.temp/project-ref` was missing.
  - It then needed Dan's `supabase login`. After that it worked: dev, `which_db 7642734024280108049`.
  - `node_modules` and `.env.local` are untouched.
- **The harness can't run here.**
  - There is no `.env.test.local`.
  - `chrome.js` stops Chrome through PowerShell, which is Windows-only.
  - The house lock goes through the CLI.
  - Dan ruled: prove the rules by SQL now; the browser walks and the full set wait for the desktop.
  - **So the close mode required on any push to dev has not run.** Nothing was pushed.

---

## Part 0: dd8fef3 to dev. PASS (local)

- `4a42809` = `git cherry-pick -x dd8fef3` (CSS selectors + its test pin).
- `git diff dev origin/main -- src/` is **empty**: dev's `src/` matches main's exactly.
- Jest: 91 suites / 1503 tests, all pass.

## Part A: 092 security fix (today's app). Applied on dev, PASS

**Applied through the CLI on dev.**
- Parse check: rolled back; the closing SELECT read the old state.
- Canary: wanting 8 fixture checks, it failed with "092 fixture: 7 checks passed, want 8".
- Real run, at 2026-12-06 03:04 UTC.

**Read-backs**
- **Ledger:** `20261206030422 092_list_ownership` (top of the ledger; 091 below it).
- **`pg_policies`, `list_item_contributors`:**
  - `contributors_visible_to_household` SELECT: `EXISTS (SELECT 1 FROM list_items li WHERE li.id = list_item_contributors.list_item_id AND is_member_of(li.household_id))`
  - `contributors_insert_own` INSERT: `user_id IN (… clerk_id = jwt sub) AND EXISTS (… li.id = list_item_id AND li.deleted_at IS NULL AND is_member_of(li.household_id))`
  - delete_own and update_own are unchanged; there are still 4 policies.
- **`md5(replace(prosrc, E'\r', ''))` against the file:** `insert_list_item` 43cb8b6830750bcf0be3389896fc958b and `get_list_items_for_household` 2cea2b9640491b41cd41ccc8d10f58b8. Both are this file's bodies, with ACL `authenticated=EXECUTE` (unchanged).
- **Unchanged:** `adjust_list_item_quantity` 51141803… and `land_ask_picks` 9d80b8ab….

**Proofs by SQL** (`migrations/092_proofs.sql`)
- They run as real dev users' JWT sessions: Harness A owner, A2 and Harness B.
- Everything sits in one DO block that ends by raising its results, so every write rolled back. A read-back afterwards found 0 leftover rows.

| # | Proof | Result |
|---|---|---|
| a | B's contributor rows for A's items | **0**. B sees 0 of the **107** contributor rows on dev (before 092: all 107) |
| b | B `insert_list_item` with A's custom item | **refused** 42501 "catalog item … is not global or owned by household …" |
| b | B direct REST INSERT / PATCH of `catalog_item_id` onto it | **refused** 42501 (RLS) |
| b | B today's add (`adjust_list_item_quantity`) | refused 22023 (already checked before 092) |
| b | B's list read names A's item | 0 rows |
| c | A: add (custom + global), quantity +2 → 3, check-off PATCH → bought | PASS |
| c | "Added by": A2 reads A's row; A2 adds → 2 contributors | PASS |
| c | Meal add (custom + global ingredient) | PASS, 2 rows |
| c | Ask landing (a standing ask's shelf item) | PASS, 1 landed, row live |

**The 092 diff** (live dev bodies → 092; every other line is byte-identical: the reconstructed originals hash to the live `bedbc0a3…` / `a504014b…`)

```diff
--- insert_list_item (dev live, bedbc0a3…)
+++ insert_list_item (092, 43cb8b68…)
@@ -7,6 +7,12 @@
   IF NOT is_member_of(p_household_id) THEN
     RAISE EXCEPTION 'insert_list_item: not a member of household %', p_household_id USING ERRCODE = '42501';
   END IF;
+  -- 092: the item must be global or this household's own custom item.
+  IF NOT EXISTS (SELECT 1 FROM catalog_items ci
+                  WHERE ci.id = p_catalog_item_id
+                    AND (ci.is_global OR ci.household_id = p_household_id)) THEN
+    RAISE EXCEPTION 'insert_list_item: catalog item % is not global or owned by household %', p_catalog_item_id, p_household_id USING ERRCODE = '42501';
+  END IF;
   -- 051: added_by is the caller. p_added_by stays in the signature (037) and
--- get_list_items_for_household (dev live, a504014b…)
+++ get_list_items_for_household (092, 2cea2b96…)
@@ -21,5 +21,6 @@
   where li.household_id = p_household_id
     and li.deleted_at is null
     and li.status in ('pending','bought')
-    and ci.deleted_at is null;
+    and ci.deleted_at is null
+    and (ci.is_global or ci.household_id = p_household_id);   -- 092: never another household's custom item
```

Plus, in 092 but not in the prompt (see Departures): `list_items_write` and `list_items_update` WITH CHECK changed from `is_member_of(household_id)` to `is_member_of(household_id) AND EXISTS (catalog_items ci WHERE ci.id = list_items.catalog_item_id AND (ci.is_global OR ci.household_id = list_items.household_id))`.

**Prod order for 092** (written, **not run**; it waits for Dan's go)
1. Read-only, on prod: count cross-household custom rows. 092's preflight refuses to apply if `list_items` has any; `meal_ingredients` and `household_staples` should be 0 too. (Dev was 0 in all three; my prod read was refused this session, as it should be under this prompt.)
   `select count(*) from list_items li join catalog_items ci on ci.id = li.catalog_item_id where not ci.is_global and ci.household_id is distinct from li.household_id;`
2. Confirm prod's bodies match what 092 was written against: `insert_list_item` bedbc0a3… and `get_list_items_for_household` a504014b…. The preflight checks this and refuses otherwise.
3. Apply `migrations/092_list_ownership.sql` through the CLI linked to prod. Its preflight accepts prod's system id 7606130613603586966.
4. Read back by object: the closing SELECT (both md5s as on dev, ACLs, the four policy expressions, fixture_rows 0), then `pg_policies` for `list_item_contributors` and `list_items`.
5. Ledger row on prod, matching however prod's ledger is kept.
6. There is no client change, so `main` doesn't move. `main` is ahead of dev only by dd8fef3, which 4a42809 now carries.

---

## Part B: Events slice 1, 093. Committed locally, NOT applied, NOT pushed

**Server (093):** checked on dev, rolled back.
- The parse copy's closing SELECT reads today's state: `households_insert` present, `get_my_households` e5262f77… with three columns, no event columns.
- A canary wanting 10 fixture checks failed with "093 fixture: 9 checks passed, want 10".
- **093 is not on the dev database.**

| Fixture check (real JWT sessions, rolled back) | Result |
|---|---|
| 1 A creates a standalone event; `get_my_households` returns it with kind / dates / owner, the home with kind home | PASS |
| 2 A household event or carry-in refused (0A000 "not yet available"); empty name / end before start refused (22023) | PASS |
| 3 Direct INSERT into `households`, even a fake event "hosted" by A's home | refused 42501 (no policy, no grant) |
| 4 A member's PATCH of `ends_on`, or of `kind`; name still editable | refused 42501; name PASS |
| 5 E18: an event invite's `expires_at` set to (ends_on + 3) 00:00 UTC; a home invite keeps 7 days | PASS |
| 6 `update_event_dates`: member PASS, the open invite follows; non-member refused 42501; a home refused 22023 | PASS |
| 7 E9: a brand-new user bootstraps with the event's code → one membership (the event), no household of their own | PASS |
| 8 The checks: a home with dates, an event without dates, a home with a host | refused (check_violation) |
| 9 The guest's rows from any other household (list, custom catalog, meals, staples, contributors, households) | **0** |

**Column-lock choice: a BEFORE UPDATE trigger, not column grants.**
- `authenticated` holds a table-wide UPDATE that the client uses today for name, `photo_*`, `banner_wordmark`, `excluded_from_learning` and `deleted_at`.
- Column grants would have to enumerate all of those, and would silently lock out any column added later. The trigger touches only the five new columns and leaves every existing write exactly as it is.
- It is SECURITY INVOKER, so `current_user` is the writer's role: authenticated for a PATCH, the owner inside `create_event` / `update_event_dates`. This is 091's test.
- `households_insert` is dropped and INSERT is revoked from anon / authenticated.

**Client (`50a0ce8`):** flag off = today's app.
- `householdFromRow` returns exactly `{id, name, role}`.
- `endedGuard` returns the same handler.
- No new attributes are rendered.
- The hold stays `{code, heldAt}`, 7 days.

| Check | Result |
|---|---|
| Jest, flag off | 92 suites / 1525, PASS |
| Jest, flag on (`EVENTS=on`, `ASK=on`) | 92 suites / 1525, PASS |
| `CI=true` build, flag off / on | both PASS; `op-events:on` count **0** / **1** |
| Places: Your places (or "None yet."), Your events by date with dates, + New event, Ended (n) › | built; not walked |
| Create event: name, starts / ends, "Just the people I invite" only, household option disabled "Coming soon", Create and invite | built; not walked |
| Event header: name, then dates (or "Ended Jun 13") · n aboard | built; not walked |
| Invite: "Cassy invited you to plan Cassy's Bachelorette · Jun 11–13." + code line; link carries `until` | Jest PASS |
| Ended = read-only: controls hidden (CSS on `data-op-event-ended`) + write handlers guarded | Jest PASS (guard); not walked |
| `household.kind` on every span (events build only) | built; not read off the wire |

**Prompt proofs**

| # | Proof | Status |
|---|---|---|
| 1 | Flag off, the full set passes | **NOT RUN** (desktop). Jest flag off PASS |
| 2 | Dan's account creates an event; it appears under Your events | **NOT RUN** (needs 093 + the client on dev) |
| 3 | A fresh account lands in the event, no "My Household" | **PASS by SQL** (fixture 7); browser NOT RUN |
| 4 | The guest gets zero rows from any other household | **PASS by SQL** (fixture 9) |
| 5 | Direct INSERT refused; PATCH `ends_on` refused; `update_event_dates` works | **PASS by SQL** (fixtures 3, 4, 6) |
| 6 | Ended shows read-only | Jest (ended rule + guard) PASS; screen NOT RUN |
| 7 | RUM spans carry `household.kind` | **NOT RUN** (one-list-walk reads spans off the wire; desktop) |

**Not done, waiting on Dan:** the Vercel entry `REACT_APP_FEATURE_EVENTS=on` (Development + Preview, its own entry). There's no point setting it before the client is on dev.

---

## Departures from the spec / prompt

1. **Migration numbers:** security 092, Events 093 (as the prompt says). SESSION END fixes the spec text.
2. **092 adds the ownership rule to `list_items` INSERT / UPDATE WITH CHECK.**
   - The client no longer calls `insert_list_item`: `qtyCallers.test.js` forbids it, and adds go through `adjust_list_item_quantity`, which already checked.
   - But the client does write `list_items` directly (an upsert in `useProvisions.js`), and REST allows INSERT and PATCH.
   - Without the policy change, proof (b) would pass while the gap stayed open.
3. **092 stores `get_list_items_for_household` with LF.** Its live body had CRLF (an old SQL-editor paste); the md5 with CR stripped is the comparison throughout.
4. **093 revokes `service_role` on the three new functions.** Supabase's default privileges grant it on every new function; `create_household` today has `authenticated` only. `get_my_households` keeps `authenticated` + `service_role` as before.
5. **093 also revokes INSERT on `households`** besides dropping the policy (belt and braces; the client never inserts).
6. **"Create and invite" opens the event with Places up on Invite aboard,** rather than opening the share sheet itself. iOS needs a fresh tap for `navigator.share` after the network round trips. It is one tap away.
7. **Selecting an event in Places keeps the sheet open** so its members show (E14). Selecting a place still closes it, as today.
8. **`othersChanges.test.js` source pin updated** to the renamed chain (`*Unguarded` → `endedGuard` → the mine-recording wrapper). The behaviour it guards is unchanged.
9. **Ended read-only covers the main controls by class.** These are `.hdr-action`, `.helm-plus`, `.shop-check`, `.add-btn`, `.qty-controls`, `.rv-plan`, `.plan-welcome-add`, `.deck-actions`, `.board-actions` and `.plan-addall`, plus nine guarded handlers. Any control missed shows but does nothing. That's for the walk to find.

## Phone walk for Dan (once 093 + the client are on dev, the flag set, and the full set green)

1. Places: Your places, then Your events with dates; + New event is a dashed row; Ended (n) › folds and unfolds; the layout at your text size.
2. New event: the date pickers on iOS (setting Starts fills Ends; Ends can't go before Starts); the keyboard over the name field; the disabled household option reads "Coming soon"; Create and invite lands in the event with Places up.
3. Invite aboard from the event: the share sheet's title and text read "Dan invited you to plan … · Jun 11–13." with the code line; open the link on a second phone signed out, sign up fresh, and land straight in the event with no "My Household".
4. The header on the event: the name, the dates line under it, "· n aboard", nothing clipped next to the avatar and the dots.
5. An ended event (ends_on more than 2 days ago; I'll make one on dev for the walk): "Ended Jun 13" in the header, no add, check, quantity or plan controls anywhere you'd normally see them, and the list still readable.
6. Switching between Madbury and an event: the list, Plan and Staples follow the switch.

## Next (needs Dan)
- On the desktop: close mode on the four commits. Then decide the pushes. 092 and Part 0 can go alone with `git push origin 8a33f4a:dev` (a plain `git push` would also ship 093 + the client). Then 093 on dev, the Vercel flag, the walks.
- Dan's go for 092 on prod (order above).

Stopped. No prod, no main, no SESSION END.
