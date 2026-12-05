Prompt: Events Step 0 — read-only checks for SPEC_events.md (design chat 2026-12-05). Report on the relay, then stop.

**Read first.** `git fetch origin handoff`, then read `git show origin/handoff:handoff/SPEC_events.md` in full (rev 4, 2026-12-05; rulings E1–E16, §6 Step 0). Do not merge or check out the branch, and don't copy the spec into `handoff/` or `docs/`: SESSION END files it.

**Rules for this prompt:**
- **Read-only.** No code edits, no commits to `dev` or `main`, no migrations, no DDL or writes on either database, no Vercel changes. The only push is the relay report.
- **Database: dev only** (`zxwtxjjmssykhqrghouf`; confirm by project ref, never by dashboard label). Read-only SQL: `pg_policies`, `pg_proc` / `pg_get_functiondef`, `information_schema`, `EXPLAIN (ANALYZE, BUFFERS)` on SELECTs. Prod is not touched.
- Work from `origin/dev` (`git fetch origin dev`). Grep before claiming; quote file:line and function names.

**The checks (spec §6), each answered with evidence:**

1. **Bypasses of `is_member_of`.** List every RLS policy (`pg_policies`), view and SECURITY DEFINER function that decides membership without `is_member_of`: inline `household_members` subqueries, `get_my_households`, `get_current_household_id`, and the list, catalog, meal, ask, staples and shopping RPCs. One table: object · how it checks today · what it would need for the host rule · size (S/M/L).
2. **"Every user has a home household."** Where do the client (`src/`) and the server assume a user's households include a `home`: bootstrap, landing tab, solo-start (042) and the referral bridge, the switcher / Places sheet, the durable invite hold, catalog seeding, Logbook unlock reads? What breaks for a user whose only household is an event (E9)? List each with file:line.
3. **Policy cost.** `EXPLAIN (ANALYZE, BUFFERS)` the list poll's query (`get_list_items_for_household`, or whatever the 2 s poll calls) for a real dev household, as it runs today. Then estimate the set-based shape (`household_id = any(<array of the caller's household ids>)`, written inline in a SELECT; **no function created**) and say whether Postgres runs it once per statement. Recommend for or against `my_household_ids()` with numbers. If a true before/after needs a function on dev, write its SQL in the report and stop: don't create it.
4. **Combined trip.** How do `shopping_sessions`, `list_item_events`, `close_cycle`, `archive_trip_items` and Wrap up behave if one trip checks items from two households? Propose the smallest shape that records one trip (for example, the session in the host, with event rows pointing at it), and name every function it touches.
5. **Catalog.** Custom catalog items are household-owned. When items are carried into an event, must the event get copies of custom catalog rows, or can it reference the source household's? Confirm a guest could never read the host's catalog either way (spec E3).
6. **Invites.** Can `household_invites` + the durable invite hold carry an event invite unchanged? Where would the occasion text (E8: event name, host, dates) go?
7. **Ended writes.** Recommend client-only or one server guard for read-only ended events (E11) in v1, with the list of write RPCs a guard would sit in.
8. **`kind` audit (E15, E16).** List every read keyed by household that feeds:
   - **demand learning:** Staples, purchase frequency, trip qualification / demo-trip detection
   - **metrics:** household counts, invite and activation queries, Splunk tags and dashboards
   - **anything that will price per household**

   Each needs `kind = 'home'` or an explicit event lane. Confirm that store-location learning (aisle order per household × store) can keep event items checked on a host trip, and that Staples can be learned per list with the host's never touched (E16).
9. **Set-based membership.** Count the policies that would move to `household_id = any(my_household_ids())`, and the RPC guards that call `is_member_of`.

**Also note:**
- the next free migration number (expected 092)
- anything in the spec that the code contradicts

**Report.** Show it here, and put it on the relay (`relay/REPORT.md` via `tools/harness/relay-put.sh`) with the header `Reported: <YYYY-MM-DD HH:MM ET> · dev <sha> · main <sha> · re: Events Step 0 · prompt <sha>`. Shape:
- one line per check (1–9): **Contained / Needs design / Blocker**, with one sentence why
- the tables and file:line evidence under each
- a closing recommendation: is slice 1 (standalone events) a contained build as the spec says? What, if anything, must change in the spec first?

Then **stop**. No BUILD, no SESSION END, no push to `dev`.
