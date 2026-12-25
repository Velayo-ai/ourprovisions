-- 105_trip_paid_total.sql — what a trip really came to (SPEC_trip_total §4; design chat 2026-12-24, prompt 62045f5).
--
-- APPLIED ON DEV 2026-12-25 (ledger 20261225165459; Dan's go), read back exact; proofs 39/39 before (rolled back) and
-- after. NOT on prod. 104 is account deletion (on dev only); this does not need 104.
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
--   proofs 39/39 with this body spliced in and again after it was applied; 105_rollback.sql took both columns off. Then on
--   dev itself, above.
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
