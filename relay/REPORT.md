Reported: 2026-12-25 14:19 ET · dev f0a38f7 · main a15a8b7 · re: build the trip total on dev, then draft "finish a trip in one step", with Dan's two layout fixes (spec cf672bb) · prompt 46a5f93

**The trip total is built and tested, and not pushed: it waits for Dan's yes. Migration 106 is a draft, applied nowhere. One bug found that is older than this work and looks to be on prod too (see "A bug to decide on").**

## Part 1: the trip total

Local dev head `1105636` (last app change `9c8c283`), 13 commits on `f0a38f7`. Migration 105's files come with them; 105 itself is already on dev's database.

**The two layout fixes are in.** Line 2 and the guess sit under the amount, above Wrap up trip, with their room held there, on All done and on the Wrap up sheet. Line 1 always takes the place of "All done." The filed spec is `cf672bb`'s, word for word.

**Checks, on local builds**
- Jest on `33f6779`: 2,255 of 2,255 in all five runs. Again on the last app change with calm on and with Ask off.
- The pre-push set on `33f6779`: 42 of 43 walks passed. The one red, landscape-tip on desktop, was out of date: it expected the guide on an empty list in a house that had just shopped, where the List now says "All set." Walk fixed; both views pass.
- The four trip-total walks on the last app change: 9/9, 31/31, 25/25, 20/20.
- Other builds: one add on 5/5, all flags off 5/5, offline-walk 60/60, poll-pace 15/15. One-list first failed 10 of its 80 checks on a shopping session my own walk had left open; the walk now ends it, and one-list is 80/80.
- Keyboard and largest-text steps use a stand-in keyboard: **simulated**, not evidence for the phone.
- Not run: household-events, which is in quarantine. It runs after the push and nightly.

**Found and fixed while testing**
- The Wrap up sheet sometimes didn't move above the keyboard, and at the largest text its button was cut off at the sheet's edge.
- On the List, a tap on the amount just as the reveal ended was lost.
- Someone whose shopping session was still open from an earlier trip was asked about the next person's trip. P13 says "on this trip"; now it does.

**How the amount is masked.** As every price is today. On prod, session replay masks all text and all inputs, and nothing in the new screens is on the unmasked list. The amount is never written into the page as an attribute (attributes are copied as they are), and the field's label is fixed words. On dev, replay shows text unmasked, as it does for prices now.

**Who read the removed count, minutes and learning line.** No analytics. The walks budget-goal, trip-records and offline-walk did, and the budgetLine tests; all updated.

**Where I filled a gap in the spec**
1. The Wrap up sheet has no "All done." to replace, so line 1 leads the result there, under the amount.
2. Wrapping up with the pad open and items carried forward leaves no empty List for the reveal. The toast says it instead: "Trip wrapped. Great trip.", with no figure.
3. Family news now also reads the goal and the total, kept only as "under budget" yes or no. **So 105 must be on prod before the app is.**

**Seen, not changed:** the "2 checked · Undo all" pill can cover the Wrap up sheet's button for up to 5 seconds after a check-off if the keyboard is up.

## Dan's phone walk (on dev, after the push)
1. Goal $200, a list worth $190, all checked off. Type 185 on All done, let the reveal play, wrap up. Look at the List and Home.
2. Another trip: skip the box, wrap up, answer it from Home.
3. A trip on a list with no prices at all.
4. With the pad still open, one tap on Wrap up: on All done, and on the Wrap up sheet with something left on the list. Both again at the largest text size.
5. The feel of the reveal.

## A bug to decide on
**Wrapping up from an event's own pill empties the home's list.** With Rice still to get at home and only the event shopped, wrapping up on the event's pill took Rice off the home's list (seen every time on my build). The Wrap up closes the home's trip too, and carries only the names shown on that pill. Prod has the same code; I haven't tried it there. The rows are archived, not destroyed. My suggested fix: from an event's pill, everything on the home's list stays. Not fixed.

## Part 2: finish a trip in one database step (DRAFT)

**What the phone does today, in order, once the queued checks have landed**

| Step | Moves into the function? | If it fails today |
|---|---|---|
| 1. Read my open sessions | yes | retried |
| 2. End them at the tap | yes | retried |
| 3. Read the list's rows | yes | retried |
| 4. Find the open trip and save its id on the phone (open one only if something was checked with none open) | no: the saved id is what makes a retry safe | retried |
| 5. `record_trip`, 3 seconds, no retry | yes | **the record is lost for good, and the total with it** |
| 6. `archive_trip_items` | yes | retried; the phone works out whether it had already happened |
| 7. `close_cycle` | yes | retried, after checking whether it had already closed |
| 8. `set_trip_paid` | yes, for a total typed before the Wrap up | retried until it answers |

Steps 3 to 7 run again for each event the trip covers. A refused event is dropped alone.

**The draft: `finish_trip`**, one call per list, all or nothing.
- **Never closed without its record.** It records, archives and closes together. If the close fails, nothing is recorded and the cart is still there.
- **It takes the total too.** A total it can't accept never undoes the trip. `set_trip_paid` stays for answers from Home and corrections.
- **T4 holds.** If recording fails, that part alone is undone and a short record is written: who, when, how many items, no prices, no goal. The total can still go on it, and reads "Good to know." If even that fails, the trip closes anyway and the answer says there is no record. A database wait undoes the whole call and the phone sends it again; after three timeouts the phone asks it to close without recording. Those last two are the only ways left to close a trip with no record.
- **A lost answer.** The same call again finds the trip closed and hands back the same record and next trip: no second record, no second close. The total is kept, and a late repeat never overwrites a correction.
- **Older app versions** go on making their own calls: those functions and their permissions don't change. The two can mix on one trip.
- **An event on the same trip** gets its own call with the same session, so a refused event can't undo the home. The total goes on one list's call only.
- **Wrap ups waiting offline when the new version arrives:** one that had already started archiving finishes the old way; the rest use the new call.
- **If the database doesn't have 106 yet,** the app falls back to the separate calls.

The phone's half (saved id, fallback, three timeouts, waiting Wrap ups) is design only; no app code is written.

**Proofs: 25 of 25,** run only in an in-memory Postgres in my scratch folder, with dev's real function bodies on simplified tables. They cover each point above except the phone's half. Real row security and two phones at the same moment are not proven; that needs dev.

Files on the local branch `triptotal/106-draft`, not pushed: `106_finish_trip.sql`, `106_rollback.sql`, `106_proofs.sql`. In full at the end of this report on the relay.

## Questions for Dan
1. Push the trip total to dev?
2. Fix the event-pill bug next, as suggested?
3. Is the short record right when recording fails? And should 106 go on to dev, in its own prompt?

---

### migrations/106_finish_trip.sql (DRAFT)
```sql
-- 106_finish_trip.sql — finish a trip in one database step (SPEC_trip_total Order 4; prompt 46a5f93 Part 2, 2026-12-25).
--
-- DRAFT. NOT APPLIED ANYWHERE. No app code calls it. It needs Dan's go, dev first. Needs 102 and 105.
--
-- WHY. A Wrap up is up to seven calls. record_trip gets 3 seconds and no retry (T4), then archive_trip_items empties the
--   cart, so a record that failed can never be made afterwards: the trip is closed with no record and the total has nowhere
--   to go (P14).
--
-- WHAT THIS ADDS: finish_trip(p_cycle_id, p_session_id, p_wrapped_at, p_drop, p_paid, p_without_record) → jsonb, for ONE list
--   (a home, or one event), all in one transaction:
--       1. Not a member, or no such trip → 42501, one answer, as record_trip.
--       2. The trip is locked, so two phones finishing it go one after the other.
--       3. The caller's own open session of this trip ends at the tap.
--       4. Already closed → { already: true } with its record and the next trip; nothing is recorded, archived or closed
--          again. A total sent with it is still kept, if the record is the caller's and has none.
--       5. What's carried is worked out here, from the list as it is now (the phone's rule, wrapKeepIds, U13): every row still
--          to get, except the ones in p_drop whose quantity is still the one the person saw.
--       6. record_trip (102's own body), then archive_trip_items, then close_cycle: today's functions, unchanged.
--       7. The total, when one is sent, on that record.
--     → { cycle_id, record_id, record: 'full' | 'short' | 'none', new_cycle_id, paid, already, note }
--
--   p_drop            { "<list item id>": <quantity on the phone at the tap, or null> }
--   p_paid            the shopper's total, or null
--   p_without_record  true: close without trying to record. For a phone whose calls keep timing out (see T4).
--
-- T4 ("a record never gets in the way of wrapping up") AND "never closed without its record":
--   · The recording part fails → it alone is undone, and a SHORT record is written in its place: who, when, which trip, how many
--     items; priced_items 0 and cart_total 0 (nothing claimed), no store, no goal. The trip has a record, and a total can go
--     on it (with no goal it reads "Good to know.").
--   · That fails too (the table itself is broken) → the trip still closes, with record 'none' and the reason in note. This is
--     the only answer that can leave a cart with no record, and it says so.
--   · A total that can't be written never undoes the trip: paid false.
--   · A lock wait, a deadlock or the statement timeout undoes the whole call. Nothing is half done, and the phone sends it again.
--     If it goes on timing out, the phone sends p_without_record after the third time, so recording can't hold a trip open.
--
-- WHAT DOESN'T CHANGE: record_trip, set_trip_paid, archive_trip_items, close_cycle, their grants, and every table. Older builds go
--   on making their own calls. A cart that is empty still leaves no record.
--
-- ROLLBACK: 106_rollback.sql (after the app has gone back to the separate calls).
-- PROOFS: 106_proofs.sql. APPLY: as 105 (the CLI, never the SQL editor), only on Dan's go.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '106: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '106: run as postgres — current_user is %', current_user;
  end if;
  if to_regprocedure('public.record_trip(uuid, uuid, timestamptz)') is null or to_regprocedure('public.set_trip_paid(uuid, numeric)') is null then
    raise exception '106: 102 and 105 first';
  end if;
  if to_regprocedure('public.archive_trip_items(uuid, uuid[])') is null or to_regprocedure('public.close_cycle(uuid, uuid[])') is null then
    raise exception '106: archive_trip_items / close_cycle missing';
  end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'finish_trip') then
    raise exception '106: already applied';
  end if;
end
$preflight$;

create function public.finish_trip(
  p_cycle_id uuid, p_session_id uuid, p_wrapped_at timestamptz,
  p_drop jsonb default '{}'::jsonb, p_paid numeric default null, p_without_record boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_hh      uuid;
  v_closed  timestamptz;
  v_started timestamptz;
  v_me      uuid;
  v_at      timestamptz;
  v_already boolean := false;
  v_drop    jsonb := case when jsonb_typeof(p_drop) = 'object' then p_drop else '{}'::jsonb end;
  v_keep    uuid[];
  v_cart    integer;
  v_id      uuid;
  v_record  text := 'none';
  v_new     uuid;
  v_paid    boolean := false;
  v_note    text;
begin
  -- 1 + 2. the trip, held; not a member (or no such trip) is one answer
  select c.household_id into v_hh
    from public.provision_cycles c where c.id = p_cycle_id and c.deleted_at is null;
  if v_hh is null or not public.is_member_of(v_hh) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  select c.closed_at, c.started_at into v_closed, v_started
    from public.provision_cycles c where c.id = p_cycle_id for update;
  v_already := v_closed is not null;
  v_me := public.get_current_user_id();
  v_at := least(coalesce(p_wrapped_at, now()), now());

  -- 3. the caller's own open session: the one named, and any older one left open on this list
  update public.shopping_sessions s
     set ended_at = greatest(v_at, s.started_at)
   where s.user_id = v_me and s.ended_at is null and s.deleted_at is null
     and (s.id = p_session_id or (s.household_id = v_hh and s.started_at <= v_at));

  if v_already then
    -- 4. closed before (an answer that was lost, or someone else): only read back
    select t.id into v_id from public.trip_records t where t.cycle_id = p_cycle_id;
    if v_id is not null then v_record := 'full'; end if;
    select c.id into v_new from public.provision_cycles c
     where c.seeded_from = p_cycle_id and c.deleted_at is null order by c.started_at limit 1;
  else
    -- 5. what's carried, from the rows as they are now, held until the end
    perform 1 from public.list_items li where li.household_id = v_hh and li.deleted_at is null order by li.id for update;
    select coalesce(array_agg(li.id) filter (where li.status = 'pending' and not (
             v_drop ? li.id::text
             and (jsonb_typeof(v_drop -> li.id::text) <> 'number' or (v_drop ->> li.id::text)::numeric = li.quantity))), '{}'),
           count(*) filter (where li.status = 'bought' and coalesce(li.quantity, 0) > 0)
      into v_keep, v_cart
      from public.list_items li where li.household_id = v_hh and li.deleted_at is null;

    -- 6. the record. Its failure is its own (T4); a lock or a timeout is not swallowed: the whole call is undone and sent again
    if v_cart > 0 and not p_without_record then
      begin
        v_id := public.record_trip(p_cycle_id, p_session_id, p_wrapped_at);
        if v_id is null then raise exception 'record_trip gave no record for a cart of %', v_cart; end if;
        v_record := 'full';
      exception
        when deadlock_detected or lock_not_available or serialization_failure then raise;
        when others then
          v_note := sqlstate || ' ' || sqlerrm;
          begin
            insert into public.trip_records as t
              (household_id, cycle_id, wrapped_by, wrapped_at, cart_items, priced_items, cart_total)
            values (v_hh, p_cycle_id, v_me, greatest(v_at, coalesce(v_started, v_at)), v_cart, 0, 0)
            on conflict (cycle_id) do update set cycle_id = excluded.cycle_id   -- one made before stays as it is
            returning t.id into v_id;
            v_record := 'short';
          exception
            when deadlock_detected or lock_not_available or serialization_failure then raise;
            when others then
              v_id := null;
              v_note := v_note || ' / ' || sqlstate || ' ' || sqlerrm;
          end;
          raise warning 'finish_trip %: record %: %', p_cycle_id, v_record, v_note;
      end;
    else
      select t.id into v_id from public.trip_records t where t.cycle_id = p_cycle_id;   -- one an older build made
      if v_id is not null then v_record := 'full'; end if;
    end if;

    perform public.archive_trip_items(v_hh, v_keep);
    v_new := public.close_cycle(p_cycle_id, v_keep);
  end if;

  -- 7. the total. On a closed trip only where none was entered: a correction made since is newer than this call
  if p_paid is not null and v_id is not null then
    begin
      update public.trip_records t set paid_total = round(p_paid, 2), paid_at = now()
       where t.id = v_id and t.wrapped_by = v_me and (not v_already or t.paid_total is null);
      select t.wrapped_by = v_me and t.paid_total is not null into v_paid from public.trip_records t where t.id = v_id;
    exception
      when check_violation or numeric_value_out_of_range then v_paid := false;
    end;
  end if;

  return jsonb_build_object('cycle_id', p_cycle_id, 'record_id', v_id, 'record', v_record, 'new_cycle_id', v_new,
                            'paid', coalesce(v_paid, false), 'already', v_already, 'note', v_note);
end
$function$;

revoke all on function public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean) from public, anon, authenticated, service_role;
grant execute on function public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean) to authenticated;

commit;

-- READ-BACK (after the apply; one row). Expect: which_db 7642734024280108049 on dev; finish_trip authenticated=EXECUTE definer
-- search_path=""; others = the four md5s read just BEFORE the apply, unchanged.
with f as (
  select p.proname, p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('finish_trip', 'record_trip', 'set_trip_paid', 'archive_trip_items', 'close_cycle')
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select acl || case when prosecdef then ' definer ' else ' invoker ' end || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body
     from f where proname = 'finish_trip') as finish_trip,
  (select string_agg(proname || ' ' || body, ' | ' order by proname) from f where proname <> 'finish_trip') as others;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '106_finish_trip'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '106_finish_trip');
```

### migrations/106_rollback.sql (DRAFT)
```sql
-- 106_rollback.sql — takes finish_trip away. DRAFT, as 106. Only after the app has gone back to the separate calls: a build
-- that calls it would leave its Wrap ups waiting. Records and totals it made stay; nothing else was changed.
begin;
drop function if exists public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean);
commit;
select to_regprocedure('public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean)') is null as finish_trip_gone,
       (select count(*) from supabase_migrations.schema_migrations where name = '106_finish_trip') as ledger_rows_to_delete;
```

### migrations/106_proofs.sql (DRAFT)
```sql
-- 106_proofs.sql — finish_trip (106), by SQL as real dev users (A and A2 of Harness A; C of Harness C) on fixtures of its own.
-- One transaction that ends by RAISING its results, so every write rolls back. DRAFT, as 106: run so far only in an
-- in-memory Postgres. Dev only, on Dan's go, under the house lock:
--   npx --no-install supabase db query --linked -f migrations/106_proofs.sql
-- Before 106 is applied, its body (between its begin; and commit;) goes at the marked line.
begin;
-- @@ 106 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text);
insert into who select 'A',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'C',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, id uuid);
create temp table a(k text primary key, j jsonb);
grant select on who, v to authenticated, anon;
grant select, insert, update on a, r to authenticated, anon;
grant usage, select on sequence r_n_seq to authenticated, anon;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.id(k text) returns uuid language sql as $$ select id from v where k = $1 $$;
-- one finish, its answer kept under k ({"err": sqlstate} when refused)
create function pg_temp.fin(k text, c text, s text, d jsonb, paid numeric, skip boolean default false) returns void language plpgsql as $$
declare x jsonb; begin
  begin x := public.finish_trip(pg_temp.id(c), pg_temp.id(s), now() - interval '1 minute', d, paid, skip);
  exception when others then x := jsonb_build_object('err', sqlstate); end;
  insert into a values (k, x) on conflict on constraint a_pkey do update set j = excluded.j; end $$;
grant execute on function pg_temp.id(text), pg_temp.fin(text, text, text, jsonb, numeric, boolean) to authenticated, anon;
create function pg_temp.rec(c text) returns text language sql as $$
  select coalesce((select format('%s/%s/%s goal=%s paid=%s by=%s sess=%s', cart_items, priced_items, cart_total, coalesce(goal::text, 'null'), coalesce(paid_total::text, 'null'),
                 (select label from who where uid = wrapped_by), session_id is not null) from public.trip_records where cycle_id = pg_temp.id(c)), 'none') $$;
create function pg_temp.live(h text) returns text language sql as $$
  select coalesce((select string_agg(v.k || ':' || li.quantity || case when li.status = 'bought' then 'x' else '' end, ',' order by v.k)
    from public.list_items li join v on v.id = li.catalog_item_id where li.household_id = pg_temp.id(h) and li.deleted_at is null), '') $$;
create function pg_temp.row_(h text, k text) returns text language sql as $$
  select li.id::text from public.list_items li where li.household_id = pg_temp.id(h) and li.catalog_item_id = pg_temp.id(k) $$;
grant execute on function pg_temp.row_(text, text) to authenticated, anon;
create function pg_temp.open_(h text) returns integer language sql as $$
  select count(*)::integer from public.provision_cycles where household_id = pg_temp.id(h) and closed_at is null and deleted_at is null $$;
-- a fresh home for A and A2 with a goal of 200, an open trip, A's session, and items i1..: 'i1x' is in the cart
create function pg_temp.home(h text, items text[]) returns void language plpgsql as $$
declare i text; begin
  insert into v values (h, gen_random_uuid()), (h || 'c', gen_random_uuid()), (h || 's', gen_random_uuid());
  insert into households (id, name, created_by, budget_goal) values (pg_temp.id(h), 'FX106 ' || h, (select uid from who where label = 'A'), 200);
  insert into household_members (household_id, user_id, role) select pg_temp.id(h), uid, 'member' from who where label in ('A', 'A2') on conflict do nothing;
  insert into provision_cycles (id, household_id, started_at) values (pg_temp.id(h || 'c'), pg_temp.id(h), now() - interval '1 hour');
  insert into shopping_sessions (id, household_id, cycle_id, user_id, started_at) select pg_temp.id(h || 's'), pg_temp.id(h), pg_temp.id(h || 'c'), uid, now() - interval '30 minutes' from who where label = 'A';
  foreach i in array items loop
    insert into list_items (household_id, catalog_item_id, quantity, price_per_unit, status, cycle_id)
      values (pg_temp.id(h), pg_temp.id(left(i, 2)), 2, 1.50, case when i like '%x' then 'bought' else 'pending' end, pg_temp.id(h || 'c'));
  end loop; end $$;
insert into v select 'i' || row_number() over (order by name, id), id from (select id, name from catalog_items where is_global and deleted_at is null order by name, id limit 4) z;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C', count(*) = 3, string_agg(label, ',') from who;

-- ── one call: recorded, archived, closed, the session ended, the total kept ──
select pg_temp.home('H', array['i1x', 'i2x', 'i3', 'i4']);
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('one', 'Hc', 'Hs', jsonb_build_object(pg_temp.row_('H', 'i4'), 2), 185);
reset role;
insert into r(label, ok, detail) select 'one call: a full record, the total kept, not already done', j ->> 'record' = 'full' and j ->> 'paid' = 'true' and j ->> 'already' = 'false' and j ->> 'note' is null, j::text from a where k = 'one';
insert into r(label, ok, detail) select 'the record: 2 items, 6.00, goal 200, 185.00, A, the session', x = '2/2/6.00 goal=200 paid=185.00 by=A sess=t', x from pg_temp.rec('Hc') x;
insert into r(label, ok, detail) select 'carried: i3 only (i4 was not kept)', x = 'i3:2', x from pg_temp.live('H') x;
insert into r(label, ok, detail) select 'the trip is closed, one new one is open, and it is the one named', pg_temp.open_('H') = 1 and exists (select 1 from provision_cycles c, a where a.k = 'one' and c.id = (j ->> 'new_cycle_id')::uuid and c.closed_at is null and c.seeded_from = pg_temp.id('Hc')), pg_temp.open_('H')::text;
insert into r(label, ok, detail) select 'A''s session ended at the tap', ended_at = now() - interval '1 minute', ended_at::text from shopping_sessions where id = pg_temp.id('Hs');

-- ── the answer was lost: the same call again ──
update list_items set status = 'bought' where household_id = pg_temp.id('H') and catalog_item_id = pg_temp.id('i3');
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('again', 'Hc', 'Hs', '{}', 185);
reset role;
insert into r(label, ok, detail) select 'again: already done, the same record and the same next trip, the total still kept', x.j ->> 'already' = 'true' and x.j ->> 'paid' = 'true' and x.j ->> 'record_id' = o.j ->> 'record_id' and x.j ->> 'new_cycle_id' = o.j ->> 'new_cycle_id', x.j::text from a x, a o where x.k = 'again' and o.k = 'one';
insert into r(label, ok, detail) select 'again: no second record, no second close, the next trip''s cart untouched', (select count(*) from trip_records where household_id = pg_temp.id('H')) = 1 and pg_temp.open_('H') = 1 and pg_temp.live('H') = 'i3:2x', pg_temp.live('H');
select pg_temp.as_('A'); set local role authenticated;
select public.set_trip_paid(pg_temp.id('Hc'), 190);
select pg_temp.fin('late', 'Hc', 'Hs', '{}', 185);
reset role;
insert into r(label, ok, detail) select 'a correction made since is not put back by a late repeat', x like '%paid=190.00%', x from pg_temp.rec('Hc') x;

-- ── someone else ──
select pg_temp.as_('A2'); set local role authenticated;
select pg_temp.fin('a2', 'Hc', null, '{}', 99);
reset role;
insert into r(label, ok, detail) select 'A2 on a trip A closed: already done, their total dropped', j ->> 'already' = 'true' and j ->> 'paid' = 'false' and pg_temp.rec('Hc') like '%paid=190.00 by=A%', j::text from a where k = 'a2';
select pg_temp.as_('C'); set local role authenticated;
select pg_temp.fin('c', 'Hc', null, '{}', 1);
select pg_temp.fin('nosuch', 'nothing', null, '{}', 1);
reset role;
insert into r(label, ok, detail) select 'a non-member, and no such trip: 42501', count(*) = 2, string_agg(j::text, ' ') from a where k in ('c', 'nosuch') and j ->> 'err' = '42501';

-- ── U13: a row not carried whose quantity changed since the tap is carried; one with no quantity named is not ──
select pg_temp.home('U', array['i1x', 'i2', 'i3']);
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('u13', 'Uc', 'Us', jsonb_build_object(pg_temp.row_('U', 'i2'), 1, pg_temp.row_('U', 'i3'), null), null);
reset role;
insert into r(label, ok, detail) select 'a partner''s change survives, the rest goes; no total sent', x = 'i2:2' and pg_temp.rec('Uc') like '%paid=null%', x from pg_temp.live('U') x;

-- ── nothing in the cart; all of it in the cart ──
select pg_temp.home('E', array['i1']);
select pg_temp.home('F', array['i1x']);
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('empty', 'Ec', 'Es', '{}', 5);
select pg_temp.fin('full', 'Fc', 'Fs', '{}', null);
reset role;
insert into r(label, ok, detail) select 'an empty cart: closed, no record, no total', j ->> 'record' = 'none' and j ->> 'paid' = 'false' and j ->> 'note' is null and pg_temp.rec('Ec') = 'none' and pg_temp.live('E') = 'i1:2', j::text from a where k = 'empty';
insert into r(label, ok, detail) select 'nothing carried: closed, recorded, no new trip', j ->> 'record' = 'full' and j ->> 'new_cycle_id' is null and pg_temp.open_('F') = 0 and pg_temp.live('F') = '', j::text from a where k = 'full';

-- ── a total the database won't take never undoes the trip ──
select pg_temp.home('P', array['i1x']); select pg_temp.home('Q', array['i1x']);
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('neg', 'Pc', 'Ps', '{}', -4);
select pg_temp.fin('huge', 'Qc', 'Qs', '{}', 1e30);
reset role;
insert into r(label, ok, detail) select 'a total of -4, or 1e30: closed and recorded, paid false', count(*) = 2, string_agg(j::text, ' ') from a where k in ('neg', 'huge') and j ->> 'record' = 'full' and j ->> 'paid' = 'false';
insert into r(label, ok, detail) select '…and no total on either', pg_temp.rec('Pc') like '%paid=null%' and pg_temp.rec('Qc') like '%paid=null%' and pg_temp.open_('P') = 0, pg_temp.rec('Pc');

-- ── an older build's separate calls, before and after ──
select pg_temp.home('O', array['i1x', 'i2']); select pg_temp.home('M', array['i1x']);
select pg_temp.as_('A2'); set local role authenticated;
select public.record_trip(pg_temp.id('Oc'), null, now()); select public.archive_trip_items(pg_temp.id('O'), array[pg_temp.row_('O', 'i2')::uuid]);
reset role; select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('mid', 'Oc', 'Os', '{}', 7);
select public.record_trip(pg_temp.id('Mc'), pg_temp.id('Ms'), now()); select public.archive_trip_items(pg_temp.id('M'), '{}'::uuid[]); select public.close_cycle(pg_temp.id('Mc'), '{}'::uuid[]);
reset role;
insert into r(label, ok, detail) select 'A2''s older build recorded and archived, then A finishes: A2''s record stays, closed once, A''s total dropped', j ->> 'record' = 'full' and j ->> 'paid' = 'false' and pg_temp.rec('Oc') like '1/1/3.00%by=A2%' and pg_temp.live('O') = 'i2:2' and pg_temp.open_('O') = 1, j::text || ' ' || pg_temp.rec('Oc') from a where k = 'mid';
insert into r(label, ok, detail) select 'the three older calls alone still finish a trip', pg_temp.rec('Mc') like '1/1/3.00%by=A sess=t' and pg_temp.open_('M') = 0, pg_temp.rec('Mc');

-- ── an event covered by the same trip: its own call, the same session ──
select pg_temp.home('V', array['i1x']);
insert into v values ('W', gen_random_uuid()), ('Wc', gen_random_uuid());
insert into households (id, name, created_by, budget_goal, kind, host_household_id, starts_on, ends_on) values (pg_temp.id('W'), 'FX106 W', (select uid from who where label = 'A'), 80, 'event', pg_temp.id('V'), current_date, current_date);
insert into household_members (household_id, user_id, role) select pg_temp.id('W'), uid, 'member' from who where label = 'A' on conflict do nothing;
insert into provision_cycles (id, household_id, started_at) values (pg_temp.id('Wc'), pg_temp.id('W'), now() - interval '1 hour');
insert into list_items (household_id, catalog_item_id, quantity, price_per_unit, status, cycle_id) values (pg_temp.id('W'), pg_temp.id('i2'), 2, 1.50, 'bought', pg_temp.id('Wc'));
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('host', 'Vc', 'Vs', '{}', 240); select pg_temp.fin('event', 'Wc', 'Vs', '{}', null);
reset role;
insert into r(label, ok, detail) select 'home then event: two records, one session, the total on the home''s only, each with its own goal', pg_temp.rec('Vc') = '1/1/3.00 goal=200 paid=240.00 by=A sess=t' and pg_temp.rec('Wc') = '1/1/3.00 goal=80 paid=null by=A sess=t', pg_temp.rec('Vc') || ' ' || pg_temp.rec('Wc');

-- ── T4: recording fails ──
select pg_temp.home('X', array['i1x', 'i2']); select pg_temp.home('Y', array['i1x']); select pg_temp.home('Z', array['i1x', 'i2']);
alter function public.record_trip(uuid, uuid, timestamptz) rename to record_trip_kept;
create function public.record_trip(uuid, uuid, timestamptz) returns uuid language plpgsql as $$ begin raise exception 'broken by the proof'; end $$;
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('short', 'Xc', 'Xs', '{}', 185);
reset role;
insert into r(label, ok, detail) select 'record_trip fails: the trip closes with a short record, and the total is on it', j ->> 'record' = 'short' and j ->> 'paid' = 'true' and j ->> 'note' like 'P0001%' and pg_temp.rec('Xc') = '1/0/0.00 goal=null paid=185.00 by=A sess=f' and pg_temp.live('X') = 'i2:2', j::text || ' ' || pg_temp.rec('Xc') from a where k = 'short';
create function pg_temp.no_() returns trigger language plpgsql as $$ begin raise exception 'broken table'; end $$;
create trigger fx106_no before insert on public.trip_records for each row execute function pg_temp.no_();
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('none', 'Yc', 'Ys', '{}', 185);
reset role;
insert into r(label, ok, detail) select 'the table itself refuses: the trip still closes, record none, and it says why', j ->> 'record' = 'none' and j ->> 'paid' = 'false' and j ->> 'note' like '%broken by the proof%broken table%' and pg_temp.open_('Y') = 0 and pg_temp.live('Y') = '', j::text from a where k = 'none';
drop trigger fx106_no on public.trip_records;
create or replace function public.record_trip(uuid, uuid, timestamptz) returns uuid language plpgsql as $$ begin raise exception 'stuck' using errcode = '55P03'; end $$;
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('stuck', 'Zc', 'Zs', '{}', 185);
reset role;
insert into r(label, ok, detail) select 'a lock wait: the whole call is undone (still open, the cart and the session as they were)', j ->> 'err' = '55P03' and pg_temp.live('Z') = 'i1:2x,i2:2' and pg_temp.open_('Z') = 1 and pg_temp.rec('Zc') = 'none' and (select ended_at is null from shopping_sessions where id = pg_temp.id('Zs')), j::text from a where k = 'stuck';
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('skip', 'Zc', 'Zs', '{}', 185, true);
reset role;
insert into r(label, ok, detail) select 'p_without_record: it closes without trying', j ->> 'record' = 'none' and j ->> 'note' is null and pg_temp.live('Z') = 'i2:2' and pg_temp.rec('Zc') = 'none', j::text from a where k = 'skip';
drop function public.record_trip(uuid, uuid, timestamptz);
alter function public.record_trip_kept(uuid, uuid, timestamptz) rename to record_trip;

-- ── archive or close fails: nothing is half done ──
select pg_temp.home('G', array['i1x', 'i2']);
alter function public.close_cycle(uuid, uuid[]) rename to close_cycle_kept;
create function public.close_cycle(uuid, uuid[]) returns uuid language plpgsql as $$ begin raise exception 'close broken'; end $$;
select pg_temp.as_('A'); set local role authenticated;
select pg_temp.fin('noclose', 'Gc', 'Gs', '{}', 185);
reset role;
insert into r(label, ok, detail) select 'the close fails: no record, the cart still there, the trip still open', j ->> 'err' = 'P0001' and pg_temp.rec('Gc') = 'none' and pg_temp.live('G') = 'i1:2x,i2:2' and pg_temp.open_('G') = 1, j::text from a where k = 'noclose';
drop function public.close_cycle(uuid, uuid[]);
alter function public.close_cycle_kept(uuid, uuid[]) rename to close_cycle;

-- ── who may call it ──
insert into r(label, ok, detail) select 'authenticated may call it; anon, public and service_role may not', x = 'authenticated', x
  from (select string_agg(a.grantee::regrole::text, ',') x from pg_proc p, aclexplode(p.proacl) a where p.proname = 'finish_trip' and a.grantee <> p.proowner) z;

do $$ declare t text; n integer; b integer; begin
  select string_agg(case when ok then 'PASS ' else 'FAIL ' end || label || case when ok then '' else '  — ' || coalesce(detail, '∅') end, E'\n' order by r.n), count(*), count(*) filter (where ok is not true) into t, n, b from r;
  raise exception E'106 PROOFS % of % (all rolled back)\n%', n - b, n, t; end $$;
rollback;
```
