-- 099_rollback.sql — undoes 099_place_loss.sql. NEVER APPLIED unless 099 must be undone.
-- Drops get_place_loss. Nothing else changed in 099. The client's loss notice then falls back to "No longer a member
-- of <place>" for every loss (a failed call reads as access lost).
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). Run as postgres. Dev: delete the 099 ledger
--   row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '099 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '099 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

drop function if exists public.get_place_loss(uuid);

commit;

select (select system_identifier from pg_control_system())::text as which_db,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'get_place_loss') as left_behind;

-- LEDGER (dev only):
-- delete from supabase_migrations.schema_migrations where name = '099_place_loss';
