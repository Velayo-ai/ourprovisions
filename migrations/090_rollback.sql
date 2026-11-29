-- 090_rollback.sql — undoes 090_list_items_deleted_by.sql. NEVER APPLIED unless 090 must be undone.
-- REVERT THE CLIENT FIRST: the flag-on one-add client calls get_list_removals (PostgREST would answer "function
--   not found" and the List would show no names — the reads fail quietly, nothing else breaks).
-- Drops get_list_removals, trg_list_items_stamp_deleted_by + list_items_stamp_deleted_by(), and the column
--   list_items.deleted_by (who removed what since 090 is lost). Nothing else changed in 090, so nothing else is
--   put back.
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). PARSE CHECK = this file with
--   `commit;` → `rollback;`. Run as postgres, dev 7642734024280108049 or prod 7606130613603586966.
-- Dev: delete the 090 ledger row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '090 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '090 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

drop function if exists public.get_list_removals(uuid, timestamptz);
drop trigger if exists trg_list_items_stamp_deleted_by on public.list_items;
drop function if exists public.list_items_stamp_deleted_by();
alter table public.list_items drop column if exists deleted_by;

notify pgrst, 'reload schema';

commit;

select
  (select system_identifier from pg_control_system())::text as which_db,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_by') as col_left,
  exists (select 1 from pg_trigger where tgname = 'trg_list_items_stamp_deleted_by') as trigger_left,
  (to_regprocedure('public.get_list_removals(uuid, timestamp with time zone)') is not null) as removals_left;

-- delete from supabase_migrations.schema_migrations where name = '090_list_items_deleted_by';
