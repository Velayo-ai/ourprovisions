-- 105_rollback.sql — undoes 105_trip_paid_total.sql. NEVER APPLIED unless 105 must be undone.
-- THE TOTALS PEOPLE ENTERED ARE LOST. Reverting the app doesn't need this: older builds ignore both columns. If it must
-- run, first keep them:  select cycle_id, paid_total, paid_at from public.trip_records where paid_total is not null;
begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '105 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '105 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

drop function if exists public.set_trip_paid(uuid, numeric);
alter table public.trip_records
  drop constraint if exists trip_records_paid_pair,
  drop constraint if exists trip_records_paid_total,
  drop column if exists paid_at,
  drop column if exists paid_total;

commit;

-- Read back: both true.
select to_regprocedure('public.set_trip_paid(uuid, numeric)') is null as function_gone,
       not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'trip_records'
                    and column_name in ('paid_total', 'paid_at')) as columns_gone;

-- LEDGER (dev only):
-- delete from supabase_migrations.schema_migrations where name = '105_trip_paid_total';
