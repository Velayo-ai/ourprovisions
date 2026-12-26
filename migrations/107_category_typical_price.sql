-- 107_category_typical_price.sql — a household sets the typical price of its own categories (SPEC_category_estimates G6,
-- section 5, Dan 2026-12-25).
--
-- APPLIED ON DEV 2026-12-26 03:50 UTC (Dan's yes; Claude Code through the CLI, house lock held). Before it: 107_proofs.sql with
--   this body spliced in, 46/46, rolled back. Read back: which_db 7642734024280108049; typical_price:numeric(10,2):YES and its
--   check; table grants authenticated=SELECT; set_household_category_price authenticated=EXECUTE only, definer, search_path "",
--   body ca3f9c44… = this file's; create 5fac1e41…, rename 7014d048…, delete 0652e978… unchanged; priced 0. After: 46/46.
--   Ledger 20261226035012 107_category_typical_price. NOT ON PROD. Needs 100 and 101; separate from 106.
--
-- WHY. An item with no price takes its category's typical price in the estimate. The built-ins' are a table in the app
--   (lib/estimate); a household's own category uses $4 until someone says otherwise, and "Boat Stores" isn't $4 an item.
--
-- WHAT THIS ADDS
--   · public.household_categories.typical_price numeric(10,2), nullable: more than 0 and under 10,000. Null = not set, $4.
--   · set_household_category_price(p_household_id, p_name, p_price) → numeric: the price as stored, to the cent; p_price
--       null clears it and returns null. Members only (42501, first). The name is matched as the table's own key,
--       trimmed and ignoring case. Refuses (22023): a built-in's name or label, a category not found, a price that isn't
--       more than 0 and under 10,000 once rounded to the cent (zero, negative, 10,000, NaN, infinity).
--       100's pattern: SECURITY DEFINER, search_path '', the household lock, so it can't race a rename or a delete;
--       EXECUTE to authenticated only.
--
-- WHAT DOESN'T CHANGE: create, rename and delete_household_category, the trigger, the policy and the table's grants
--   (authenticated=SELECT, which covers the new column). Rename updates the row, so the price stays with it; delete drops
--   the row and its price, and the items take the price of the category they move to. create answers an existing name as
--   it is, price included; a new one, by the RPC or by the trigger, has none. No existing row is written.
--
-- PROMOTION (Dan 2026-12-25): 107 MUST BE ON PROD BEFORE ANY APP BUILD THAT READS typical_price. Asked for a column that isn't
--   there, the database refuses the whole read (42703). The app then reads the names alone and doesn't offer the field
--   (lib/householdCategories readCategories), but that is a safety net, not a reason to change the order.
-- ROLLBACK: 107_rollback.sql (after the app has stopped reading the column; the prices set are lost).
-- PROOFS: 107_proofs.sql. APPLY: as 105 (the CLI, never the SQL editor), only on Dan's go.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '107: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '107: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.household_categories') is null or to_regprocedure('public.is_standard_category(text)') is null
     or not public.is_standard_category('Bakery & Bread') then
    raise exception '107: 100 and 101 first';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'household_categories' and column_name = 'typical_price') then
    raise exception '107: already applied';
  end if;
end
$preflight$;

alter table public.household_categories
  add column typical_price numeric(10,2),
  add constraint household_categories_typical_price check (typical_price > 0 and typical_price < 10000);

create function public.set_household_category_price(p_household_id uuid, p_name text, p_price numeric)
 returns numeric
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_name  text := btrim(coalesce(p_name, ''));
  v_price numeric := round(p_price, 2);
  v_id    uuid;
begin
  if p_household_id is null or not public.is_member_of(p_household_id) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if v_name = '' or public.is_standard_category(v_name) then
    raise exception 'only the household''s own categories have a price of their own' using errcode = '22023';
  end if;
  -- NaN and infinity sort above every number, so they are refused here too
  if v_price <= 0 or v_price >= 10000 then
    raise exception 'the price must be more than 0 and under 10,000' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_household_id::text));
  select c.id into v_id
    from public.household_categories c
   where c.household_id = p_household_id and lower(btrim(c.name)) = lower(v_name);
  if not found then
    raise exception 'category not found' using errcode = '22023';
  end if;
  update public.household_categories set typical_price = v_price where id = v_id;
  return v_price;
end
$function$;

revoke all on function public.set_household_category_price(uuid, text, numeric) from public, anon, authenticated, service_role;
grant execute on function public.set_household_category_price(uuid, text, numeric) to authenticated;

commit;

-- READ-BACK (after the apply; one row). Expect: which_db 7642734024280108049 on dev; typical_price:numeric(10,2):YES and
-- its check; table_grants authenticated=SELECT; policies household_categories_select:r; the function
-- authenticated=EXECUTE definer search_path=""; others = the three md5s read just BEFORE the apply, unchanged; priced 0.
with f as (
  select p.proname, p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('set_household_category_price', 'create_household_category', 'rename_household_category', 'delete_household_category')
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || case when a.attnotnull then 'NO' else 'YES' end
     from pg_attribute a where a.attrelid = 'public.household_categories'::regclass and a.attname = 'typical_price') as col,
  (select pg_get_constraintdef(oid) from pg_constraint
    where conrelid = 'public.household_categories'::regclass and conname = 'household_categories_typical_price') as chk,
  (select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') from (
     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'household_categories' and grantee in ('PUBLIC', 'anon', 'authenticated')
      group by grantee) g) as table_grants,
  (select string_agg(polname || ':' || polcmd::text, ',') from pg_policy where polrelid = 'public.household_categories'::regclass) as policies,
  (select acl || case when prosecdef then ' definer ' else ' invoker ' end || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body
     from f where proname = 'set_household_category_price') as set_price,
  (select string_agg(proname || ' ' || body, ' | ' order by proname) from f where proname <> 'set_household_category_price') as others,
  (select count(*) from public.household_categories where typical_price is not null) as priced;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '107_category_typical_price'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '107_category_typical_price');
