-- 098_rollback.sql — undoes 098_undo_list_removal.sql. NEVER APPLIED unless 098 must be undone.
-- Drops undo_list_removal. No other object changed in 098 (no trigger, table or policy), so nothing else to put back.
-- Do this only after the client is back on the direct update (or accept that its Undo says "Could not put it back").
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). Run as postgres. Dev: delete the 098 ledger
--   row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '098 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '098 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

drop function if exists public.undo_list_removal(uuid, uuid, integer);

commit;

select (select system_identifier from pg_control_system())::text as which_db,
       to_regprocedure('public.undo_list_removal(uuid, uuid, integer)') is null as dropped;

-- delete from supabase_migrations.schema_migrations where name = '098_undo_list_removal';
