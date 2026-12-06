-- 093_events_slice1.sql
-- Events slice 1 — standalone events (SPEC_events rev 5 §3, §7 slice 1; Step 0 relay b65b71d).
-- The spec says 092; the security fix took 092 and ships first, so this is 093. Needs 092.
-- Client behind REACT_APP_FEATURE_EVENTS (dev + preview only). The schema is additive for today's app: every existing
-- household becomes kind 'home', and get_my_households keeps its three columns (four more ride after them).
--
-- WHAT
--   §1 households gains kind ('home' | 'event', default 'home'), host_household_id, starts_on, ends_on,
--      brought_back_from, with checks: dates required (and ends_on >= starts_on) exactly when kind = 'event';
--      host_household_id and brought_back_from only on an event. "A host is a home" is cross-row: create_event's job
--      (slice 2), not a CHECK.
--   §2 Households writes:
--      - drop policy households_insert (WITH CHECK true) and revoke INSERT from anon / authenticated. Households are
--        made only by SECURITY DEFINER functions (create_household, bootstrap_new_user, create_event).
--      - the five event columns are locked against direct UPDATE by a BEFORE UPDATE trigger
--        (households_lock_event_columns): a client role (current_user authenticated / anon) changing any of them gets
--        42501. WHY A TRIGGER, NOT COLUMN GRANTS: authenticated holds a table-wide UPDATE today, and the client writes
--        name, photo_*, banner_wordmark, excluded_from_learning and deleted_at directly. Column grants would mean
--        enumerating every one of those (and silently locking out any column added later); the trigger touches only
--        the five new columns and leaves every existing write exactly as it is. It is SECURITY INVOKER so current_user
--        is the writer's role: a PostgREST PATCH runs as authenticated, a definer function (create_event,
--        update_event_dates) as its owner — 091's test (trg_list_items_picked_by_guard).
--   §3 can_host_event(uuid) → true (E12: the one price check, always "allowed" in v1).
--      create_event(p_name, p_starts_on, p_ends_on, p_host_household_id default null, p_carry default '{}'):
--        standalone only in this slice — a host, or any carry-in, raises 0A000 "not yet available". The caller is
--        the event's first member (owner). Returns the event id.
--      update_event_dates(p_household_id, p_starts_on, p_ends_on): is_member_of guard; events only; moves the
--        event's open invites to the new expiry (E18).
--   §4 get_my_households: drop and recreate, returning household_id, name, role (unchanged, first) + kind,
--      starts_on, ends_on, host_household_id. Same rows, same order. Its only callers are ActiveHouseholdContext's
--      three reads (no SQL caller).
--   §5 E18: household_invites_event_expiry, BEFORE INSERT on household_invites: an event's invite expires at the end
--      of the grace after ends_on — (ends_on + 3) 00:00 UTC, the first instant the derived "ended"
--      (ends_on < current_date - 2) holds. Home invites keep the expiry the client sent (7 days).
--   Grants: every function revoked from public, anon, authenticated first; EXECUTE to authenticated
--   (+ service_role on get_my_households, as before); trigger functions to nobody. service_role is revoked too:
--   Supabase's default privileges grant it EXECUTE on every new function. Read back exactly.
--   Not here (slice 2+): is_member_of host branch, the inline policies, carry-in, Bring back, the index.
--
-- FIXTURE: as the owner inside `savepoint fixture` … `rollback to savepoint fixture`. Nothing survives.
-- APPLY: dev through the CLI (`supabase db query --linked -f`, linked to zxwtxjjmssykhqrghouf). PARSE CHECK = this
--   file with `commit;` → `rollback;`. Run as postgres.
-- PROD: NOT APPLIED; not before Dan's go on Events (slice 1 walked on dev).
-- ROLLBACK: 093_rollback.sql.
--
-- (Before the apply) NOT APPLIED (Dan, 2026-12-05: not before the full set runs from the desktop). CHECKED ON DEV 2026-12-06 through the
--   CLI (which_db 7642734024280108049), rolled back: the parse copy's closing SELECT reads today's state (households_insert
--   present, get_my_households e5262f77… with three columns, no event columns, fixture_rows 0), and a canary wanting
--   10 fixture checks failed "093 fixture: 9 checks passed, want 10". Two catches on the way: plpgsql's IF reads its
--   condition to the first THEN (a CASE inside it broke VERIFY), and Supabase's default privileges grant service_role
--   EXECUTE on new functions (now revoked; VERIFY demands the exact set).
--
-- APPLIED ON DEV 2026-12-06 14:06 UTC (Claude Code, Dan's go; the Homebrew CLI linked to zxwtxjjmssykhqrghouf,
--   which_db 7642734024280108049). Before it: a parse check again (rolled back; the closing SELECT read the old state).
--   Closing SELECT: get_my_households b522dd39b9246d092c8172245d485d0d (7 columns) · can_host_event f9f5f433… ·
--   create_event b4eb4dcd… · update_event_dates 1a364688… (each authenticated=EXECUTE; get_my_households + service_role,
--   as before) · households_lock_event_columns e1e4b656… (invoker) and household_invites_event_expiry 755e48c4…
--   (definer) to nobody · both triggers · the three checks · households: authenticated DELETE,SELECT,UPDATE (no INSERT),
--   policies households_select + households_update (households_insert gone) · non_home_rows 0 · fixture_rows 0.
--   Ledger 20261206140634 093_events_slice1. After it: the flag-off full set on a local build of 192b6b9, 25/25, and
--   tools/harness/walks/events-walk.js on the events build. NOT ON PROD.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '093: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '093: run as postgres — current_user is %', current_user;
  end if;
  -- 092 first.
  if (select pg_get_expr(polqual, polrelid) from pg_policy
       where polrelid = 'public.list_item_contributors'::regclass and polname = 'contributors_visible_to_household') = 'true' then
    raise exception '093: 092 is not on this database (contributors SELECT is still true)';
  end if;
  -- get_my_households as 093 found it (or 093's: a re-run).
  if (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.get_my_households()'))
       not in ('e5262f77f6cd99581357f40b8b8fde67', 'b522dd39b9246d092c8172245d485d0d') then
    raise exception '093: get_my_households is not the body 093 was written against (e5262f77…)';
  end if;
end
$preflight$;

-- ═══ §1 the columns ══════════════════════════════════════════════════════════════════════════
alter table public.households add column if not exists kind text not null default 'home';
alter table public.households add column if not exists host_household_id uuid null references public.households(id);
alter table public.households add column if not exists starts_on date null;
alter table public.households add column if not exists ends_on date null;
alter table public.households add column if not exists brought_back_from uuid null references public.households(id);

do $chk$
begin
  if not exists (select 1 from pg_constraint where conname = 'households_kind_valid' and conrelid = 'public.households'::regclass) then
    alter table public.households add constraint households_kind_valid check (kind in ('home', 'event'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'households_event_dates' and conrelid = 'public.households'::regclass) then
    alter table public.households add constraint households_event_dates check (
      (kind = 'event' and starts_on is not null and ends_on is not null and ends_on >= starts_on)
      or (kind = 'home' and starts_on is null and ends_on is null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'households_event_links' and conrelid = 'public.households'::regclass) then
    alter table public.households add constraint households_event_links check (
      kind = 'event' or (host_household_id is null and brought_back_from is null));
  end if;
end
$chk$;

comment on column public.households.kind is
  '093 (Events): ''home'' (a household) or ''event'' (a household with a date window). Set only by create_event; locked against client UPDATE (households_lock_event_columns).';
comment on column public.households.host_household_id is
  '093: the host household of a household event; null = standalone. Slice 1 creates standalone events only.';
comment on column public.households.starts_on is '093: an event''s first day (required for kind = ''event''). Changes only through update_event_dates.';
comment on column public.households.ends_on is
  '093: an event''s last day. Ended (read-only) is derived: ends_on < current_date - 2 (a 2-day grace). Changes only through update_event_dates.';
comment on column public.households.brought_back_from is '093: Bring back lineage (slice 3), one hop, informational.';

-- ═══ §2 households writes ════════════════════════════════════════════════════════════════════
drop policy if exists households_insert on public.households;
revoke insert on public.households from anon, authenticated;

create or replace function public.households_lock_event_columns()
returns trigger
language plpgsql
security invoker
set search_path to ''
as $function$
begin
  -- 093: a client role never changes what an event is or when it runs; create_event / update_event_dates
  -- (security definer, current_user = their owner) are the only writers.
  if current_user in ('authenticated', 'anon')
     and (new.kind is distinct from old.kind
          or new.host_household_id is distinct from old.host_household_id
          or new.starts_on is distinct from old.starts_on
          or new.ends_on is distinct from old.ends_on
          or new.brought_back_from is distinct from old.brought_back_from) then
    raise exception 'households: kind, host and dates change only through create_event / update_event_dates'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;
revoke all on function public.households_lock_event_columns() from public, anon, authenticated, service_role;

drop trigger if exists trg_households_lock_event_columns on public.households;
create trigger trg_households_lock_event_columns
  before update on public.households
  for each row execute function public.households_lock_event_columns();

-- ═══ §3 create_event, can_host_event, update_event_dates ═════════════════════════════════════
create or replace function public.can_host_event(p_host_household_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  -- 093 / E12: the one entitlement check, on Create event only. v1: creating is free for everyone.
  select true;
$function$;

create or replace function public.create_event(
  p_name text,
  p_starts_on date,
  p_ends_on date,
  p_host_household_id uuid default null,
  p_carry jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid;
  v_name text;
  v_id uuid;
begin
  v_user_id := get_current_user_id();
  if v_user_id is null then
    raise exception 'create_event: caller not resolved' using errcode = '42501';
  end if;
  -- Slice 1: standalone events, nothing carried in.
  if p_host_household_id is not null then
    raise exception 'create_event: household events are not yet available' using errcode = '0A000';
  end if;
  if p_carry is not null and p_carry <> '{}'::jsonb then
    raise exception 'create_event: carry-in is not yet available' using errcode = '0A000';
  end if;
  if not can_host_event(p_host_household_id) then
    raise exception 'create_event: not allowed' using errcode = '42501';
  end if;
  v_name := nullif(btrim(coalesce(p_name, '')), '');
  if v_name is null then
    raise exception 'create_event: an event needs a name' using errcode = '22023';
  end if;
  if p_starts_on is null or p_ends_on is null then
    raise exception 'create_event: an event needs a start and an end' using errcode = '22023';
  end if;
  if p_ends_on < p_starts_on then
    raise exception 'create_event: an event ends on or after its first day' using errcode = '22023';
  end if;

  insert into households (name, created_by, kind, starts_on, ends_on)
  values (v_name, v_user_id, 'event', p_starts_on, p_ends_on)
  returning id into v_id;

  insert into household_members (household_id, user_id, role)
  values (v_id, v_user_id, 'owner');

  return v_id;
end;
$function$;

create or replace function public.update_event_dates(p_household_id uuid, p_starts_on date, p_ends_on date)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not is_member_of(p_household_id) then
    raise exception 'update_event_dates: not a member of household %', p_household_id using errcode = '42501';
  end if;
  if not exists (select 1 from households where id = p_household_id and kind = 'event' and deleted_at is null) then
    raise exception 'update_event_dates: % is not an event', p_household_id using errcode = '22023';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'update_event_dates: an event ends on or after its first day' using errcode = '22023';
  end if;

  update households
     set starts_on = p_starts_on, ends_on = p_ends_on, updated_at = now()
   where id = p_household_id;

  -- E18: open invites follow the event's end.
  update household_invites
     set expires_at = ((p_ends_on + 3)::timestamp at time zone 'UTC')
   where household_id = p_household_id
     and accepted_at is null
     and deleted_at is null;
end;
$function$;

revoke all on function public.can_host_event(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_event(text, date, date, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.update_event_dates(uuid, date, date) from public, anon, authenticated, service_role;
grant execute on function public.can_host_event(uuid) to authenticated;
grant execute on function public.create_event(text, date, date, uuid, jsonb) to authenticated;
grant execute on function public.update_event_dates(uuid, date, date) to authenticated;

-- ═══ §4 get_my_households: + kind, starts_on, ends_on, host_household_id ═══════════════════════
drop function if exists public.get_my_households();
create function public.get_my_households()
returns table(household_id uuid, name text, role text, kind text, starts_on date, ends_on date, host_household_id uuid)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    h.id    as household_id,
    h.name  as name,
    hm.role as role,
    h.kind  as kind,                            -- 093
    h.starts_on as starts_on,                   -- 093
    h.ends_on as ends_on,                       -- 093
    h.host_household_id as host_household_id    -- 093
  from household_members hm
  join households h on h.id = hm.household_id
  where hm.user_id = get_current_user_id()
    and hm.deleted_at is null
    and h.deleted_at is null
  order by hm.joined_at asc;
$function$;
revoke all on function public.get_my_households() from public, anon, authenticated, service_role;
grant execute on function public.get_my_households() to authenticated, service_role;

-- ═══ §5 E18: an event's invite lasts until the event ends ═════════════════════════════════════
create or replace function public.household_invites_event_expiry()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_kind text;
  v_ends date;
begin
  select h.kind, h.ends_on into v_kind, v_ends from public.households h where h.id = new.household_id;
  if v_kind = 'event' and v_ends is not null then
    new.expires_at := ((v_ends + 3)::timestamp at time zone 'UTC');   -- the end of the 2-day grace
  end if;
  return new;
end;
$function$;
revoke all on function public.household_invites_event_expiry() from public, anon, authenticated, service_role;

drop trigger if exists trg_household_invites_event_expiry on public.household_invites;
create trigger trg_household_invites_event_expiry
  before insert on public.household_invites
  for each row execute function public.household_invites_event_expiry();

-- ═══ VERIFY (in the transaction) ═════════════════════════════════════════════════════════════
do $verify$
declare
  v_bad text[] := array[]::text[];
  v_r record;
  v_want text;
begin
  for v_r in
    select p.oid::regprocedure::text as sig, p.prosecdef,
           (select coalesce(string_agg(g.x, ',' order by g.x), '') from (select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('can_host_event', 'create_event', 'update_event_dates', 'get_my_households',
                         'households_lock_event_columns', 'household_invites_event_expiry')
  loop
    -- (the expected ACL in a variable: plpgsql's IF reads its condition up to the first THEN, so no CASE inside it)
    v_want := case
         when v_r.sig = 'get_my_households()' then 'authenticated=EXECUTE,service_role=EXECUTE'
         when v_r.sig in ('households_lock_event_columns()', 'household_invites_event_expiry()') then ''
         else 'authenticated=EXECUTE' end;
    if v_r.acl <> v_want then
      v_bad := v_bad || (v_r.sig || ' ACL ' || v_r.acl)::text;
    end if;
    if v_r.sig = 'households_lock_event_columns()' and v_r.prosecdef then
      v_bad := v_bad || 'households_lock_event_columns must be invoker'::text;
    end if;
  end loop;
  if exists (select 1 from pg_policy where polrelid = 'public.households'::regclass and polname = 'households_insert') then
    v_bad := v_bad || 'households_insert still there'::text;
  end if;
  if exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name = 'households'
              and grantee in ('anon', 'authenticated') and privilege_type = 'INSERT') then
    v_bad := v_bad || 'households INSERT still granted'::text;
  end if;
  if exists (select 1 from public.households where kind <> 'home') then
    v_bad := v_bad || 'an existing household is not home'::text;
  end if;
  if cardinality(v_bad) > 0 then raise exception '093 VERIFY failed: %', v_bad; end if;
end
$verify$;

-- ═══ FIXTURE (rolled back) ═══════════════════════════════════════════════════════════════════
savepoint fixture;

do $fixture$
declare
  v_tag text := '093-fixture-' || gen_random_uuid()::text;
  v_a uuid; v_b uuid;
  v_ja text; v_jb text; v_jc text;
  v_home uuid; v_ev uuid;
  v_n integer;
  v_ok integer := 0;
  v_refused boolean;
  v_state text;
  v_exp timestamptz;
  v_res json;
begin
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-a', v_tag || '-a@fixture.invalid', '093 Alpha') returning id into v_a;
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-b', v_tag || '-b@fixture.invalid', '093 Bravo') returning id into v_b;
  insert into public.households (name, created_by) values (v_tag || '-home', v_a) returning id into v_home;
  insert into public.household_members (household_id, user_id, role) values (v_home, v_a, 'owner');
  v_ja := json_build_object('sub', v_tag || '-a', 'role', 'authenticated')::text;
  v_jb := json_build_object('sub', v_tag || '-b', 'role', 'authenticated')::text;
  v_jc := json_build_object('sub', v_tag || '-c', 'role', 'authenticated')::text;

  -- (1) A creates a standalone event; it is A's (owner), kind event, with its dates; get_my_households says so.
  perform set_config('request.jwt.claims', v_ja, true);
  execute 'set local role authenticated';
  v_ev := public.create_event(v_tag || ' Bachelorette', date '2027-06-11', date '2027-06-13');
  select count(*) into v_n from public.get_my_households() g
   where g.household_id = v_ev and g.kind = 'event' and g.starts_on = date '2027-06-11' and g.ends_on = date '2027-06-13'
     and g.host_household_id is null and g.role = 'owner';
  select v_n + count(*) into v_n from public.get_my_households() g where g.household_id = v_home and g.kind = 'home' and g.starts_on is null;
  execute 'reset role';
  if v_n <> 2 then raise exception '093 fixture (1): get_my_households does not show the event and the home as expected (%)', v_n; end if;
  v_ok := v_ok + 1;

  -- (2) a household event, carry-in, a bad name or bad dates are refused.
  execute 'set local role authenticated';
  v_n := 0;
  begin perform public.create_event('x', date '2027-01-01', date '2027-01-02', v_home); exception when feature_not_supported then v_n := v_n + 1; end;
  begin perform public.create_event('x', date '2027-01-01', date '2027-01-02', null, '{"items":[]}'::jsonb); exception when feature_not_supported then v_n := v_n + 1; end;
  begin perform public.create_event('  ', date '2027-01-01', date '2027-01-02'); exception when invalid_parameter_value then v_n := v_n + 1; end;
  begin perform public.create_event('x', date '2027-01-02', date '2027-01-01'); exception when invalid_parameter_value then v_n := v_n + 1; end;
  execute 'reset role';
  if v_n <> 4 then raise exception '093 fixture (2): % of 4 bad create_event calls refused', v_n; end if;
  v_ok := v_ok + 1;

  -- (3) a direct INSERT into households is refused (no policy, no grant), even a fake "hosted" event.
  v_refused := false;
  execute 'set local role authenticated';
  begin
    insert into public.households (name, created_by, kind, host_household_id, starts_on, ends_on)
    values ('fake', v_a, 'event', v_home, date '2027-01-01', date '2027-01-02');
  exception when insufficient_privilege then v_refused := true;
  end;
  execute 'reset role';
  if not v_refused then raise exception '093 fixture (3): a direct households INSERT was allowed'; end if;
  v_ok := v_ok + 1;

  -- (4) a member's direct PATCH of ends_on / kind is refused; of name still works.
  execute 'set local role authenticated';
  v_n := 0;
  begin update public.households set ends_on = date '2099-01-01' where id = v_ev; exception when insufficient_privilege then v_n := v_n + 1; end;
  begin update public.households set kind = 'home', starts_on = null, ends_on = null where id = v_ev; exception when insufficient_privilege then v_n := v_n + 1; end;
  update public.households set name = v_tag || ' Bachelorette weekend' where id = v_ev;
  execute 'reset role';
  if v_n <> 2 or (select name from public.households where id = v_ev) <> v_tag || ' Bachelorette weekend'
     or (select ends_on from public.households where id = v_ev) <> date '2027-06-13' then
    raise exception '093 fixture (4): the column lock (% refused) or the name edit failed', v_n;
  end if;
  v_ok := v_ok + 1;

  -- (5) E18: A's invite to the event expires at (ends_on + 3) 00:00 UTC whatever the client sent; a home invite keeps 7 days.
  execute 'set local role authenticated';
  insert into public.household_invites (household_id, created_by, code, expires_at)
  values (v_ev, v_a, upper(substr(md5(v_tag), 1, 6)), now() + interval '7 days');
  insert into public.household_invites (household_id, created_by, code, expires_at)
  values (v_home, v_a, upper(substr(md5(v_tag), 7, 6)), now() + interval '7 days');
  execute 'reset role';
  if (select expires_at from public.household_invites where household_id = v_ev) <> timestamptz '2027-06-16 00:00:00+00'
     or (select expires_at from public.household_invites where household_id = v_home) > now() + interval '7 days 1 minute' then
    raise exception '093 fixture (5): invite expiry wrong (event %)', (select expires_at from public.household_invites where household_id = v_ev);
  end if;
  v_ok := v_ok + 1;

  -- (6) update_event_dates: A (member) moves the dates and the open invite follows; B (not a member) is refused;
  --     the home household is not an event.
  execute 'set local role authenticated';
  perform public.update_event_dates(v_ev, date '2027-06-12', date '2027-06-14');
  v_n := 0;
  begin perform public.update_event_dates(v_home, date '2027-01-01', date '2027-01-02'); exception when invalid_parameter_value then v_n := v_n + 1; end;
  perform set_config('request.jwt.claims', v_jb, true);
  begin perform public.update_event_dates(v_ev, date '2027-06-01', date '2027-06-30'); exception when insufficient_privilege then v_n := v_n + 1; end;
  execute 'reset role';
  if v_n <> 2 or (select ends_on from public.households where id = v_ev) <> date '2027-06-14'
     or (select expires_at from public.household_invites where household_id = v_ev) <> timestamptz '2027-06-17 00:00:00+00' then
    raise exception '093 fixture (6): update_event_dates (% refused)', v_n;
  end if;
  v_ok := v_ok + 1;

  -- (7) E9: a brand-new user (C) signs up with the event's code → joins the event, no "My Household".
  perform set_config('request.jwt.claims', v_jc, true);
  execute 'set local role authenticated';
  v_res := public.bootstrap_new_user(v_tag || '-c@fixture.invalid', upper(substr(md5(v_tag), 1, 6)), '093 Charlie');
  execute 'reset role';
  select count(*) into v_n from public.household_members hm join public.users u on u.id = hm.user_id
   where u.clerk_id = v_tag || '-c' and hm.deleted_at is null;
  if v_n <> 1 or not exists (select 1 from public.household_members hm join public.users u on u.id = hm.user_id
                              where u.clerk_id = v_tag || '-c' and hm.household_id = v_ev)
     or exists (select 1 from public.households h join public.users u on u.id = h.created_by where u.clerk_id = v_tag || '-c') then
    raise exception '093 fixture (7): the newcomer did not land in the event alone (% memberships; %)', v_n, v_res;
  end if;
  v_ok := v_ok + 1;

  -- (9) the guest (C, an event-only newcomer) gets zero rows from any other household — list, custom catalog, meals,
  --     staples, contributors — while dev holds rows of every kind (read as the owner first).
  if (select count(*) from public.list_items) = 0 or (select count(*) from public.list_item_contributors) = 0 then
    raise exception '093 fixture (9): dev has no rows to hide — the check would prove nothing';
  end if;
  perform set_config('request.jwt.claims', v_jc, true);
  execute 'set local role authenticated';
  select (select count(*) from public.list_items where household_id <> v_ev)
       + (select count(*) from public.catalog_items where not is_global and household_id is distinct from v_ev)
       + (select count(*) from public.meals where household_id <> v_ev)
       + (select count(*) from public.household_staples where household_id <> v_ev)
       + (select count(*) from public.list_item_contributors c join public.list_items li on li.id = c.list_item_id where li.household_id <> v_ev)
       + (select count(*) from public.list_item_contributors)
       + (select count(*) from public.households where id <> v_ev)
    into v_n;
  execute 'reset role';
  if v_n <> 0 then raise exception '093 fixture (9): the guest reads % rows of other households', v_n; end if;
  v_ok := v_ok + 1;

  -- (8) the checks: a home with dates, an event without dates (as the owner; RLS aside) are refused.
  v_n := 0;
  begin insert into public.households (name, created_by, starts_on, ends_on) values ('x', v_a, date '2027-01-01', date '2027-01-02');
  exception when check_violation then v_n := v_n + 1; end;
  begin insert into public.households (name, created_by, kind) values ('x', v_a, 'event');
  exception when check_violation then v_n := v_n + 1; end;
  begin insert into public.households (name, created_by, kind, host_household_id) values ('x', v_a, 'home', v_home);
  exception when check_violation then v_n := v_n + 1; end;
  if v_n <> 3 then raise exception '093 fixture (8): % of 3 bad rows refused by the checks', v_n; end if;
  v_ok := v_ok + 1;

  raise warning '093 fixture: % checks passed', v_ok;
  if v_ok <> 9 then raise exception '093 fixture: % checks passed, want 9', v_ok; end if;
end
$fixture$;

rollback to savepoint fixture;

commit;

-- ═══ CLOSING VERIFY — one row (read-only) ════════════════════════════════════════════════════
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body, p.prosecdef,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
            from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('can_host_event', 'create_event', 'update_event_dates', 'get_my_households',
                       'households_lock_event_columns', 'household_invites_event_expiry')
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select string_agg(column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, ''), ' | ' order by column_name)
     from information_schema.columns where table_schema = 'public' and table_name = 'households'
      and column_name in ('kind', 'host_household_id', 'starts_on', 'ends_on', 'brought_back_from')) as event_columns,
  (select string_agg(conname, ',' order by conname) from pg_constraint where conrelid = 'public.households'::regclass
      and conname in ('households_kind_valid', 'households_event_dates', 'households_event_links')) as event_checks,
  (select string_agg(polname || ':' || polcmd::text, ',' order by polname) from pg_policy where polrelid = 'public.households'::regclass) as households_policies,
  (select string_agg(grantee || '=' || privs, ' ' order by grantee) from (
     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'households' and grantee in ('anon', 'authenticated') group by grantee) g) as households_grants,
  (select string_agg(tgname, ',' order by tgname) from pg_trigger where not tgisinternal
      and tgname in ('trg_households_lock_event_columns', 'trg_household_invites_event_expiry')) as triggers,
  (select string_agg(proname || '=' || acl || case when prosecdef then ' definer' else ' invoker' end || ' ' || body, ' | ' order by proname) from f) as functions,
  (select pg_get_function_result('public.get_my_households()'::regprocedure)) as gmh_returns,
  (select count(*) from public.households h where to_jsonb(h) ? 'kind' and to_jsonb(h)->>'kind' <> 'home') as non_home_rows,   -- reads either state
  (select count(*) from public.users where clerk_id like '093-fixture-%')
  + (select count(*) from public.households where name like '093-fixture-%') as fixture_rows;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '093_events_slice1'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '093_events_slice1');
