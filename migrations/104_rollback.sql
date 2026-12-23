-- 104_rollback.sql — undo 104_account_deletion.sql (not applied anywhere yet).
--
-- Drops what 104 adds. 103's created_by lock stays (it is its own migration; 103_rollback.sql undoes it, and only
-- once 104 is gone). Refused while an account deletion is unfinished. It CANNOT bring back an account or a place a
-- deletion already removed (an empty marker stays empty, a purged place stays gone), and the table goes with it.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '104 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '104 rollback: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.account_deletions') is not null
     and exists (select 1 from public.account_deletions where completed_at is null) then
    raise exception '104 rollback: an account deletion is unfinished — finish it first';
  end if;
end
$preflight$;

drop trigger if exists trg_users_refuse_deleted_clerk on public.users;
drop function if exists public.users_refuse_deleted_clerk();
drop function if exists public.account_deletions_due();
drop function if exists public.account_deletion_mark(uuid, text);
drop function if exists public.purge_household(uuid, uuid);
drop function if exists public.delete_account_begin(text, boolean, uuid[]);
drop function if exists public.account_deletion_stick(uuid, uuid, text);
drop function if exists public.account_deletion_settle(uuid);
drop function if exists public.account_deletion_dry_run(text);
drop function if exists public.account_deletion_state(uuid);
drop function if exists public.account_deletion_preview();
drop function if exists public.transfer_household_owner(uuid, uuid);
drop function if exists public.household_set_owner(uuid, uuid);
drop function if exists public.account_deletion_plan(uuid);
drop function if exists public.account_deletion_successor(uuid, uuid);
drop table if exists public.account_deletions;

commit;

-- READ-BACK: expect account_deletions null, no trg_users_refuse_deleted_clerk, and the lock body's md5 = 103's (8b8f9467…).
select to_regclass('public.account_deletions') as table_left,
       (select count(*) from pg_trigger where tgname = 'trg_users_refuse_deleted_clerk') as trigger_left,
       (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = 'public.households_lock_event_columns()'::regprocedure) as lock_md5;
