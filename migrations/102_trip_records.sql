-- 102_trip_records.sql — remember a finished trip (SPEC_trip_records, design chat 2026-12-22, prompt 2a13191).
--
-- Today a Wrap up and an 8-hour expiry both only set shopping_sessions.ended_at, so they look the same, and nothing
-- keeps what a trip came to (list rows are reused, so a past trip can't be rebuilt). This adds one row per finished
-- list, written only by the database, from the cart as it stands just before the Wrap up archives it.
--
-- WHAT THIS ADDS
--   · public.trip_records (T1): one row per finished list (a home's or an event's own).
--       id, household_id → households ON DELETE CASCADE (the list that was finished), cycle_id → provision_cycles
--       ON DELETE CASCADE, UNIQUE (a retry updates the same row), session_id → shopping_sessions ON DELETE SET NULL
--       (the shopper's own session when there was one; the home row and the event rows of one trip share it),
--       wrapped_by → users ON DELETE SET NULL (nullable, so account deletion can clear it), wrapped_at (the tap, not
--       the reconnect), store_name (the session's store_name_raw), cart_items > 0, priced_items between 0 and
--       cart_items, cart_total numeric(10,2) ≥ 0, goal numeric (that place's OWN budget_goal, home or event; null when it
--       has none — an event never takes the home's; Dan 2026-12-23, spec updated in 17adf35),
--       created_at. No location, no item names (T7).
--       Index (household_id, wrapped_at desc).
--   · RLS on; one policy, members read (is_member_of(household_id)). Table grants: revoked from public, anon,
--     authenticated; SELECT to authenticated only. No INSERT / UPDATE / DELETE / TRUNCATE for any client role (T3).
--   · record_trip(p_cycle_id uuid, p_session_id uuid, p_wrapped_at timestamptz) → uuid (T2): the phone names the
--     trip and the tap time; the database works out the numbers.
--       1. The cycle's household; not a member (or no such cycle) → 42501. The cycle already closed → the existing
--          row's id, or null, and nothing written (T6: a record belongs to a cycle the Wrap up is about to close).
--       2. The session, when given, must be the caller's own, live, and on this household or on the home that hosts
--          this event; otherwise it is treated as null (no failure). store_name comes only from a session kept.
--       3. wrapped_at = the tap, never later than now, never before the session (or, without one, the cycle) started;
--          null → now.
--       4. The cart: this household's live rows (deleted_at null) with status 'bought' and a quantity above 0, exactly
--          the rows the List draws as checked and archive_trip_items archives next. None → null, nothing written (T5).
--       5. The List's price rule (Step 0 #1): the row's own price_per_unit, else the catalog item's price_hint, else 0
--          (useProvisions merges price_hint under price_per_unit by name; App's realPrice falls back to 0). Priced =
--          a price above 0. cart_total = Σ quantity × price over the priced rows, rounded to the cent.
--       6. Insert, or on the same cycle_id update every figure; wrapped_by = the caller.
--     SECURITY DEFINER, search_path '', schema-qualified (100's pattern); EXECUTE to authenticated only (revoked from
--     public, anon, authenticated, service_role first; 051 / 068).
--   T8: recorded whatever the caller's Show prices & budget setting; that setting is per person and only decides
--   what's shown.
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to zxwtxjjmssykhqrghouf),
--   never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`. Proofs: 102_proofs.sql.
-- APPLIED ON DEV 2026-12-23 07:10 UTC (Dan's go typed in Claude Code, prompt 17adf35; the goal per place from the
--   updated spec). Before it: the parse check (rolled back) and 102_proofs.sql with this body spliced in, 33/33, rolled
--   back. Through the CLI linked to zxwtxjjmssykhqrghouf, LF sent, no CR. Read back: which_db 7642734024280108049;
--   table grants authenticated=SELECT only; RLS on, one policy trip_records_select:r; record_trip authenticated=EXECUTE
--   only, definer, search_path "", body (CR stripped) = this file's 0c876fef…. Proofs again after the apply: 33/33.
--   Ledger 20261223071026 102_trip_records. 0 rows. NOT ON PROD.
-- PROD (NOT APPLIED, not in this prompt): the same body with the preflight narrowed to prod's 7606130613603586966,
--   on Dan's yes only, BEFORE the client promotion (a client without the function logs one console.warn per Wrap up
--   and wraps up as today).
-- ROLLBACK: 102_rollback.sql (drops the function and the table; the records are lost, nothing else changed).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '102: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '102: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.trip_records') is not null then
    raise exception '102: public.trip_records already exists';
  end if;
  if to_regprocedure('public.is_member_of(uuid)') is null or to_regprocedure('public.get_current_user_id()') is null then
    raise exception '102: is_member_of(uuid) / get_current_user_id() missing';
  end if;
end
$preflight$;

-- ── the table ─────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.trip_records (
  id            uuid          primary key default gen_random_uuid(),
  household_id  uuid          not null references public.households(id) on delete cascade,
  cycle_id      uuid          not null references public.provision_cycles(id) on delete cascade,
  session_id    uuid          references public.shopping_sessions(id) on delete set null,
  wrapped_by    uuid          references public.users(id) on delete set null,
  wrapped_at    timestamptz   not null,
  store_name    text,
  cart_items    integer       not null,
  priced_items  integer       not null,
  cart_total    numeric(10,2) not null,
  goal          numeric,
  created_at    timestamptz   not null default now(),
  constraint trip_records_cycle_key unique (cycle_id),
  constraint trip_records_cart_items check (cart_items > 0),
  constraint trip_records_priced_items check (priced_items between 0 and cart_items),
  constraint trip_records_cart_total check (cart_total >= 0)
);

create index trip_records_household_wrapped_idx on public.trip_records (household_id, wrapped_at desc);

alter table public.trip_records enable row level security;

create policy trip_records_select on public.trip_records
  for select to authenticated
  using (public.is_member_of(household_id));

revoke all on table public.trip_records from public, anon, authenticated;
grant select on table public.trip_records to authenticated;

-- ── record_trip ───────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.record_trip(p_cycle_id uuid, p_session_id uuid, p_wrapped_at timestamptz)
 returns uuid
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_hh        uuid;
  v_closed    timestamptz;
  v_started   timestamptz;
  v_kind      text;
  v_host      uuid;
  v_goal      numeric;
  v_me        uuid;
  v_sess      uuid;
  v_sess_at   timestamptz;
  v_store     text;
  v_at        timestamptz;
  v_items     integer;
  v_priced    integer;
  v_total     numeric;
  v_id        uuid;
begin
  -- 1. the cycle and its household; not a member (or no such cycle) is one answer
  select c.household_id, c.closed_at, c.started_at into v_hh, v_closed, v_started
    from public.provision_cycles c
   where c.id = p_cycle_id and c.deleted_at is null;
  if v_hh is null or not public.is_member_of(v_hh) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if v_closed is not null then
    select t.id into v_id from public.trip_records t where t.cycle_id = p_cycle_id;
    return v_id;   -- the existing row's id, or null; nothing written
  end if;

  -- the place's own goal, home or event (an event with none stays null; it never takes the host's)
  select h.kind, h.host_household_id, h.budget_goal into v_kind, v_host, v_goal
    from public.households h where h.id = v_hh;

  v_me := public.get_current_user_id();

  -- 2. the session: the caller's own, live, on this household or on the home hosting this event; else none
  if p_session_id is not null then
    select s.id, s.started_at, nullif(btrim(s.store_name_raw), '') into v_sess, v_sess_at, v_store
      from public.shopping_sessions s
     where s.id = p_session_id
       and s.user_id = v_me
       and s.deleted_at is null
       and (s.household_id = v_hh or (v_kind = 'event' and s.household_id = v_host));
  end if;

  -- 3. the tap: not later than now, not before the session (or the cycle) started
  v_at := least(coalesce(p_wrapped_at, now()), now());
  v_at := greatest(v_at, coalesce(v_sess_at, v_started, v_at));

  -- 4 + 5. the cart and the List's price rule
  select count(*)::integer,
         count(*) filter (where x.price > 0)::integer,
         coalesce(sum(x.quantity * x.price) filter (where x.price > 0), 0)
    into v_items, v_priced, v_total
    from (select li.quantity, coalesce(li.price_per_unit, ci.price_hint, 0) as price
            from public.list_items li
            left join public.catalog_items ci on ci.id = li.catalog_item_id
           where li.household_id = v_hh
             and li.status = 'bought'
             and li.deleted_at is null
             and coalesce(li.quantity, 0) > 0) x;
  if v_items = 0 then
    return null;   -- nothing in the cart, no record
  end if;

  -- 6. one row per cycle
  insert into public.trip_records as t
    (household_id, cycle_id, session_id, wrapped_by, wrapped_at, store_name, cart_items, priced_items, cart_total, goal)
  values
    (v_hh, p_cycle_id, v_sess, v_me, v_at, v_store, v_items, v_priced, round(v_total, 2), v_goal)
  on conflict (cycle_id) do update set
    session_id   = excluded.session_id,
    wrapped_by   = excluded.wrapped_by,
    wrapped_at   = excluded.wrapped_at,
    store_name   = excluded.store_name,
    cart_items   = excluded.cart_items,
    priced_items = excluded.priced_items,
    cart_total   = excluded.cart_total,
    goal         = excluded.goal
  returning t.id into v_id;
  return v_id;
end
$function$;

revoke all on function public.record_trip(uuid, uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.record_trip(uuid, uuid, timestamptz) to authenticated;

commit;

-- READ-BACK (after the apply; one row). Expect: which_db 7642734024280108049 on dev; table_grants authenticated=SELECT;
-- rls true; policies trip_records_select:r; record_trip=authenticated=EXECUTE definer search_path="" <md5>.
with f as (
  select p.proname, p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'record_trip'
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') from (
     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'trip_records' and grantee in ('PUBLIC', 'anon', 'authenticated')
      group by grantee) g) as table_grants,
  (select relrowsecurity from pg_class where oid = 'public.trip_records'::regclass) as rls,
  (select string_agg(polname || ':' || polcmd::text, ',') from pg_policy where polrelid = 'public.trip_records'::regclass) as policies,
  (select string_agg(proname || '=' || acl || case when prosecdef then ' definer' else ' invoker' end
                     || ' ' || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body, ' | ') from f) as functions;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '102_trip_records'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '102_trip_records');
