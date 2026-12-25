Reported: 2026-12-25 12:01 ET · dev f0a38f7 · main a15a8b7 · re: Dan's go on 1a + 1b, 105 on dev and the three trip total changes (after prompt 62045f5) · prompt 62045f5

**1a and 1b are on dev. Migration 105 is on dev, not on prod. The trip total is not started: it waits for the new prompt.**

**1a and 1b** (`4aed311..f0a38f7`, `main.e31b0732.js`). On the live dev site: the two-person polling walk 15/15 (no reads while hidden for 2 minutes; everything back in 0.3 s; a check made with no signal reached the other person in 0.6 s with the app hidden) and one-wrap-up retries 9/9. The runner had no mapped walks left for after the push. The nightly clone is on `f0a38f7`. **Owed: Dan's iPhone**, 2 minutes away and over an hour away, and a check made in airplane mode.

**105 on dev** (ledger `20261225165459`).
- Proofs on dev 39/39, rolled back, nothing left behind. Then applied, and 39/39 again.
- Read-back: `paid_total numeric(10,2)` and `paid_at timestamptz`, both nullable; both checks; the table is still SELECT only for `authenticated`; `set_trip_paid` runs for `authenticated` only, body `48fa372f…`; `record_trip` untouched, `0c876fef…`; no totals yet.
- The file is on the local branch `triptotal/105-draft` (`bb52072`), not on dev's git branch. It should land there with the trip total build.
- Prod needs 105 before the app part, on Dan's yes.

**Dan agreed (2026-12-25) to three changes the spec needs:**
1. **No record after the wrap-up lands:** the phone drops the total instead of trying forever. It also drops it when the record belongs to a partner (`42501`).
2. **Who sees the box:** someone with an open session of their own, **or** anyone who checked off something that's in the cart.
3. **No session:** the wrapping phone keeps its trip ids with the total. Other phones match on session, else on the same person and wrap-up time.

**For the new prompt**
- `handoff/SPEC_trip_total.md` was last changed at `3e8184e`. It has P8 to P12 but not these three. Its database section is unchanged, so 105 still fits.
- The copy in `docs/specs/active/` is the old one, and the usual pull skips a spec that's already filed. The prompt should say to replace it.

**Also:** the two leftover servers on ports 3005 and 3007 are stopped.

---

*The earlier report, for reference (its "waiting" lines are answered above):*

Reported: 2026-12-25 11:44 ET · dev 4aed311 · main a15a8b7 · re: "finish the after-release work, then trip total Step 0" · prompt 62045f5

**Pushed to dev without asking: the first four changes** (`aa850c1..4aed311`). **1a and 1b are built and green, not pushed: they wait for Dan's yes.** Migration 105 is drafted and not applied anywhere. Prod is untouched.

# Part 1

## On dev (`4aed311`, `main.6b2cddc0.js`)

| Commit | What |
|---|---|
| `12d9f6a` | The harness reset also deletes events the test house hosts. One that can't be deleted is named and fails the reset. Proven on Harness D with a planted event. |
| `e042c6f` | `calm-home` waits up to 15 s for Home's sections and logs the time. A Home that never fills in still fails. |
| `8e033ba` | `exp/calm-home` is out of the nightly. The branch is left alone. |
| `f7b2bc8` | The event pill leaves after the event's last day, unless its list still has something on it. |
| `4aed311` | The nightly's own test expected the old skip list; corrected. |

- **Jest:** 2127/2127 in all five modes. In the first run three modes were red, only because of that skip-list test. Those three were rerun on the fix; the other two had passed with the fix already in place.
- **Walks:** 14/14 before the push (smoke plus event-pill-grace and events-walk); `calm-home` 79/79, with sections there in under 1 s every time. After the push, on dev: household-events-walk 119/119 (it's in quarantine).
- The nightly clone is on `4aed311`.
- **Limit of the new reset:** Harness A's reset can't delete an event hosted by its partner account's own place. If a walk crashes and leaves one, every Harness A reset fails and names it until it's removed.

## 1a and 1b: built, waiting (`polls/pace`, local: `eae4ee6` app, `f0a38f7` harness)

One rule, `src/lib/pollPace.js`, decides the pace of every poll. Sends and retries never ask it.

**Requests a minute, from Home** (counted over 60 s on screen, 60 s hidden, 120 s untouched; empty list):

| | Before | After |
|---|---|---|
| On screen | 149 | 149 |
| Hidden | 139 | **0** |
| Untouched for 30 minutes | 149 | **1** |

With items on the list, the one list check also reads who added them, so it's 2 requests.

**The two-person walk (`poll-pace`, new, 15/15).** The tab was really hidden: another tab was put in front of it, and Chrome sent its own signal.
- Hidden for 2 minutes: no reads after the first 5 s.
- B added an item, checked one off and renamed the place. A came back and saw all three in 0.3 s. No blank screen, no "Loading…", no Off grid, no failed read, still signed in.
- A checked an item with no signal and hid the app. The check reached B 0.7 s after the signal returned, with A still hidden and reading nothing.
- Eight quick hides and shows caused three full refreshes, not eight.
- Untouched for 30 minutes (the page's clock was moved on): one list check a minute. The next mouse move refreshed everything.

**Other checks**
- Jest 2155/2155 in all five modes, including 29:59 and 30:00, a touch at each, and hidden then visible past 30 minutes.
- The runner's set: 20/20.
- Extra sync walks: one-wrap-up (all four sets), offline-walk 60/60, version-walk 20/20, sync-order 9/9, undo-loop, one-list 80/80, ask-offline 31/31, household-events 119/119.
- Some of the extra walks first ran against an old build, because two local ports were held by leftover servers from 21 December. Those results were thrown out and the walks rerun with each port's build checked. The two servers (ports 3005 and 3007) are still running.
- offline-walk first failed one check: its "second phone" is a background tab, which now rightly stops reading. That tab now counts as on screen (`f0a38f7`), in the three walks that use one.

**Polls the prompt didn't name, now under the same rule:** meal photos (10 s), item photos (with the asks), saved categories and staples (with the catalog), who added each item (with the list), the version check (10 min; it already stopped when hidden). Home's last-trip read isn't a poll; it now also runs on return.
**Left alone:** the retries while the app can't start (30 s at the slowest, only until it starts, because queued sends need it), and Clerk's own sign-in refresh.

**Also changed:** for 3 s after a return, a failed read alone doesn't show Off grid. If the phone itself says it's offline, Off grid shows at once.

**For Dan's iPhone, once it's on dev** (Chrome can't stand in for iOS suspending an app):
1. Leave the app for 2 minutes and come back; then for over an hour. The list should stay on screen and update, with no flash and no sign-out.
2. In airplane mode check an item, switch apps, turn the signal back on. iOS may freeze the app, so the check may only go out on return.

# Part 2: trip total Step 0

**1. Finding every record when there was no open session.** The records share nothing that is certain to match. The phone that wraps up knows every trip id until the wrap-up finishes. *Smallest fix, no database change:* that phone keeps the trip ids and the planned sum with the total. Other phones match on the session, or else on the same person and the same wrap-up time. That time differs only when a trip started after the tap, which is rare. The 8-hour session expiry makes this a real case.

**2. Can the wrap-up queue carry a total?** Not as it is. It keeps only its own fields and is deleted when the wrap-up lands. The total needs its own entry per person and place: kept across a place switch and a restart, cleared at sign-out, sent after the wrap-up.
**This contradicts the spec.** "False: the phone tries again after the wrap-up lands" assumes the record will come. `record_trip` gets 3 seconds and no retry, so the record can be missing for good. *Smallest fix:* once the wrap-up has landed and the answer is still false, drop the total. Drop it too on `42501`, when a partner wrapped up.

**3. Can the List read the last trip without a new poll?** Yes. Home's one-time last-trip read can cover the List too. "Shopped today, under budget." on B's phone can ride on the family-news read, but that file's rule and its test say it never reads money, so both must change. It also needs the event records, to leave out combined trips. The shopper's words after a restart need their own record read.

**4. A "testing" session.** With one add on (dev and prod) the question is never shown, so nobody can answer "testing" today. "No box on Home" is safe and needs one check.

**5. One tap with the number pad open.** The code can't settle it. iOS normally keeps the field focused when a button is tapped, so one tap should work. Two things must hold: Wrap up reads the field itself and doesn't wait for it to close, and nothing on All done moves during the tap. Section 3's words replacing "All done." could shift the button.
*Dan to try on his iPhone, when the box is on dev:* type 185 and tap Wrap up trip once with the pad open, on All done and on the Wrap up sheet; the same at the largest text size; check that the button shows above the pad; type, then tap elsewhere, and tap Done.

**6. Two people shopping.** All done shows to everyone, so the box needs a rule. **The suggested one contradicts the spec's "No signal" walk:** offline, after 8 hours, or if starting it failed, the shopper has no open session and would get no box. *Smallest fix:* an open session of your own, **or** something in the cart that you checked off. Whoever taps Wrap up owns the record; the other person's typed total is refused and dropped.

**Also worth knowing:** every member's phone can read `paid_total`, as it already can the list's total. "To the shopper only" is kept by the app, not the database.

## The migration: 105 (104 is account deletion)

Local branch `triptotal/105-draft`, `2dc52bf`, with a rollback and proofs. The proofs passed 39/39 in an in-memory Postgres with stand-in tables, not on dev. On a go for dev: parse check and rolled-back proofs there first, then apply and read back.

```sql
-- 105_trip_paid_total.sql — what a trip really came to (SPEC_trip_total §4; design chat 2026-12-24, prompt 62045f5).
--
-- DRAFT FOR DAN'S REVIEW. NOT APPLIED ANYWHERE. 104 is account deletion (on dev only); this is the next free number and
-- does not need 104.
--
-- WHAT THIS ADDS
--   · trip_records.paid_total numeric(10,2): the total the shopper entered. Null, or more than 0 and under 100,000.
--   · trip_records.paid_at timestamptz: when it was last entered. Set and cleared together with paid_total.
--   · set_trip_paid(p_cycle_id uuid, p_paid numeric) → boolean:
--       1. The cycle's household; not a member (or no such cycle) → 42501, one answer, as record_trip.
--       2. No record for that cycle → false, nothing written.
--       3. The record is someone else's (or nobody's: the shopper deleted their account) → 42501.
--       4. Null → both columns cleared, true.
--       5. Rounded to the cent first, then 0 or less, 100,000 or more, or NaN → 22023, nothing written.
--       6. Else paid_total and paid_at = now(), true.
--     SECURITY DEFINER, search_path '', schema-qualified; EXECUTE to authenticated only (102's pattern).
--
-- WHAT DOESN'T CHANGE
--   · record_trip. Its retry updates a named list of columns, and these two aren't in it, so a total survives a retry.
--   · The table's grants and policy: authenticated keeps SELECT and nothing else. That SELECT covers the new columns, so
--     every member's phone CAN read the figure, as it already can cart_total. "To the shopper only" (P5) is the app's rule.
--   · 104: the row stays when wrapped_by is cleared, with its total; a purged place takes its rows with it.
--
-- TRIED LOCALLY 2026-12-25, in an in-memory Postgres (PGlite) with stand-in tables, 102's real body and nothing else: the
--   proofs 39/39 with this body spliced in and again after it was applied; 105_rollback.sql took both columns off. Neither
--   dev nor prod was touched, not even for a parse check.
--
-- Adding nullable columns with no default rewrites nothing; the two checks scan trip_records once (small).
--
-- APPLY (only on Dan's go; dev first): through the CLI (`npx --no-install supabase db query --linked -f`, linked to
--   zxwtxjjmssykhqrghouf), never the SQL editor (CRLF). First the parse check (`commit;` → `rollback;`) and
--   105_proofs.sql with this body spliced in.
-- PROD: this file with the preflight narrowed to 7606130613603586966, before the app that uses it, on Dan's yes.
-- ROLLBACK: 105_rollback.sql. Older builds ignore both columns, so the app can be reverted without it.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '105: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '105: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.trip_records') is null or to_regprocedure('public.record_trip(uuid, uuid, timestamptz)') is null then
    raise exception '105: 102 (trip_records) first';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'trip_records' and column_name in ('paid_total', 'paid_at')) then
    raise exception '105: already applied';
  end if;
end
$preflight$;

alter table public.trip_records
  add column paid_total numeric(10,2),
  add column paid_at    timestamptz,
  add constraint trip_records_paid_total check (paid_total > 0 and paid_total < 100000),
  add constraint trip_records_paid_pair  check ((paid_total is null) = (paid_at is null));

create function public.set_trip_paid(p_cycle_id uuid, p_paid numeric)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_hh   uuid;
  v_id   uuid;
  v_by   uuid;
  v_paid numeric;
begin
  -- 1. the cycle's household; not a member (or no such cycle) is one answer
  select c.household_id into v_hh
    from public.provision_cycles c
   where c.id = p_cycle_id and c.deleted_at is null;
  if v_hh is null or not public.is_member_of(v_hh) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;

  -- 2 + 3. the record, held so a record_trip retry can't change whose it is meanwhile
  select t.id, t.wrapped_by into v_id, v_by
    from public.trip_records t where t.cycle_id = p_cycle_id for update;
  if v_id is null then
    return false;
  end if;
  if v_by is distinct from public.get_current_user_id() or v_by is null then
    raise exception 'only the person who wrapped up can enter the total' using errcode = '42501';
  end if;

  -- 4. cleared
  if p_paid is null then
    update public.trip_records set paid_total = null, paid_at = null where id = v_id;
    return true;
  end if;

  -- 5. to the cent, then the range (NaN sorts above every number, so it is refused here too)
  v_paid := round(p_paid, 2);
  if v_paid <= 0 or v_paid >= 100000 then
    raise exception 'the total must be more than 0 and under 100,000' using errcode = '22023';
  end if;

  -- 6. entered, or corrected
  update public.trip_records set paid_total = v_paid, paid_at = now() where id = v_id;
  return true;
end
$function$;

revoke all on function public.set_trip_paid(uuid, numeric) from public, anon, authenticated, service_role;
grant execute on function public.set_trip_paid(uuid, numeric) to authenticated;

commit;

-- READ-BACK (after the apply; one row). Expect: which_db 7642734024280108049 on dev; columns paid_at:timestamptz:YES
-- paid_total:numeric(10,2):YES; both checks; table_grants authenticated=SELECT; set_trip_paid=authenticated=EXECUTE
-- definer search_path=""; record_trip_body 0c876fef… (102's, untouched); totals 0.
with f as (
  select p.proname, p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('set_trip_paid', 'record_trip')
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || case when a.attnotnull then 'NO' else 'YES' end, ' ' order by a.attname)
     from pg_attribute a where a.attrelid = 'public.trip_records'::regclass and a.attname in ('paid_total', 'paid_at')) as columns,
  (select string_agg(conname || ' ' || pg_get_constraintdef(oid), ' | ' order by conname) from pg_constraint
    where conrelid = 'public.trip_records'::regclass and conname like 'trip_records_paid%') as checks,
  (select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') from (
     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'trip_records' and grantee in ('PUBLIC', 'anon', 'authenticated')
      group by grantee) g) as table_grants,
  (select acl || case when prosecdef then ' definer ' else ' invoker ' end || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body
     from f where proname = 'set_trip_paid') as set_trip_paid,
  (select body from f where proname = 'record_trip') as record_trip_body,
  (select count(*) from public.trip_records where paid_total is not null) as totals;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '105_trip_paid_total'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '105_trip_paid_total');
```

# For Dan

1. **Push 1a and 1b to dev?** It touches sync. The nightly clone follows.
2. **Apply 105 to dev?**
3. **Agree to the three trip total fixes** (answers 1, 2 and 6)? They change the spec, not the migration.
