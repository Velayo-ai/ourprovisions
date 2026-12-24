-- 102_rollback.sql — undoes 102_trip_records.sql. NEVER APPLIED unless 102 must be undone.
-- Drops record_trip and trip_records. Nothing else changed in 102, so only the records themselves are lost. A client
-- that calls record_trip then gets an error, logs one console.warn and wraps up exactly as before (best effort, T4);
-- Home's family news line reads no rows and shows nothing.
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). Run as postgres. Dev: delete the 102 ledger
--   row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '102 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '102 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

drop function if exists public.record_trip(uuid, uuid, timestamptz);
drop table if exists public.trip_records;

commit;

-- Read back: both gone.
select to_regclass('public.trip_records') is null as table_gone,
       to_regprocedure('public.record_trip(uuid, uuid, timestamptz)') is null as function_gone;

-- LEDGER (dev only):
-- delete from supabase_migrations.schema_migrations where name = '102_trip_records';
