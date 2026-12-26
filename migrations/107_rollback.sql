-- 107_rollback.sql — undoes 107_category_typical_price.sql. NEVER APPLIED unless 107 must be undone, and only after the app has stopped reading the column.
-- THE PRICES HOUSEHOLDS SET ARE LOST. If it must run, first keep them:
--   select household_id, name, typical_price from public.household_categories where typical_price is not null;
begin;
do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '107 rollback: unknown database';
  end if;
end
$preflight$;
drop function if exists public.set_household_category_price(uuid, text, numeric);
alter table public.household_categories
  drop constraint if exists household_categories_typical_price,
  drop column if exists typical_price;
commit;
select to_regprocedure('public.set_household_category_price(uuid, text, numeric)') is null as function_gone,
       not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'household_categories'
                    and column_name = 'typical_price') as column_gone;
-- LEDGER (dev only):
-- delete from supabase_migrations.schema_migrations where name = '107_category_typical_price';
