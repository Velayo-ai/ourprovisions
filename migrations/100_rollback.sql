-- 100_rollback.sql — undoes 100_household_categories.sql. NEVER APPLIED unless 100 must be undone.
-- Drops the trigger, the three RPCs, the trigger function, the table and is_standard_category. Nothing else changed in
-- 100: catalog items keep their category text, so only the saved names of EMPTY categories are lost. The client then
-- reads no saved categories (a failed read keeps the list built from the items) and its create / rename / delete
-- calls fail with the usual error line.
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). Run as postgres. Dev: delete the 100 ledger
--   row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '100 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '100 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

drop trigger if exists trg_catalog_items_register_category on public.catalog_items;
drop function if exists public.catalog_items_register_category();
drop function if exists public.create_household_category(uuid, text);
drop function if exists public.rename_household_category(uuid, text, text);
drop function if exists public.delete_household_category(uuid, text, text);
drop table if exists public.household_categories;
drop function if exists public.is_standard_category(text);

commit;

select (select system_identifier from pg_control_system())::text as which_db,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
          and proname in ('is_standard_category', 'create_household_category', 'rename_household_category',
                          'delete_household_category', 'catalog_items_register_category')) as functions_left,
       to_regclass('public.household_categories') is not null as table_left,
       (select count(*) from pg_trigger where tgname = 'trg_catalog_items_register_category') as triggers_left;

-- LEDGER (dev only):
-- delete from supabase_migrations.schema_migrations where name = '100_household_categories';
