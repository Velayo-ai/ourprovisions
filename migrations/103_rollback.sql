-- 103_rollback.sql — undo 103_created_by_lock: households_lock_event_columns() back to 096's body exactly (md5
-- 8ab09ffae6fc85cb6536ad9078ca95ce). This reopens the hole (any member can PATCH households.created_by): use it only if
-- the lock breaks something real. Refused once 104 (account deletion) is applied: 104's ownership moves rely on it.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '103 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '103 rollback: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.account_deletions') is not null then
    raise exception '103 rollback: 104 (account deletion) is applied; roll it back first';
  end if;
end
$preflight$;

create or replace function public.households_lock_event_columns()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  -- 093: a client role never changes what an event is or when it runs; create_event / update_event_dates
  -- (security definer, current_user = their owner) are the only writers. 096: + combined_view (set_event_combined_view).
  if current_user in ('authenticated', 'anon')
     and (new.kind is distinct from old.kind
          or new.host_household_id is distinct from old.host_household_id
          or new.starts_on is distinct from old.starts_on
          or new.ends_on is distinct from old.ends_on
          or new.brought_back_from is distinct from old.brought_back_from
          or new.combined_view is distinct from old.combined_view) then
    raise exception 'households: kind, host, dates and combined view change only through their functions'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

commit;

-- READ-BACK: expect body 8ab09ffae6fc85cb6536ad9078ca95ce, acl {postgres=X/postgres}.
select md5(replace(prosrc, E'\r', '')) as body, proacl::text as acl
  from pg_proc where oid = 'public.households_lock_event_columns()'::regprocedure;

-- LEDGER (dev only): delete from supabase_migrations.schema_migrations where name = '103_created_by_lock';
