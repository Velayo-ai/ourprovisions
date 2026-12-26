Reported: 2026-12-25 22:41 ET · dev 2860377 · main a15a8b7 · re: the trip fix, the 106 draft, SPEC_category_estimates (c48206a) · prompt 1a72368

# Pushed to dev

**The trip fix, `5289372`, on Dan's yes.** Moved onto the new dev with no conflicts. Full Jest 2,313/2,313; the walk one-wrap-up-partner 10/10 on a local build. The other person being offline was already covered: unit tests in tripSession.test.js ("back online after someone else's Wrap up") and wrapReplay.test.js, and the walk's own offline case. None had to be added.

**Every item counts, `2860377`, this is the build to test.** Look-and-feel rules: build, lint, 1,365 tests in the suites that touch the changed files. No walks.
- lib/estimate: one function gives an item's price and its kind: the family's own, the catalog's, or its category's typical price. The List's line, the add sheet, the Budget sheet and Home's calm line all use it.
- Built-ins are matched by the resolver that picks their icons, so every spelling counts. Anything else is Other, $4.
- Our list's row shows a cost only when the family set it, or for a catalog price on the household's own item.
- "so far", "3 items · $200 goal", "Getting to know your prices", "9 of 13 priced" and "No prices yet" are gone.
- The Budget sheet says "Some prices are our best guess. To set your own, swipe an item while you're adding." when any typical price is used; otherwise "All 13 items have a price", as before.

# Step 0

1. **Does a family's price last to the next trip? Yes.** It is price_per_unit on the item's one list_items row (unique per household and item). A Wrap up only sets deleted_at; adding the item again revives the same row and leaves the price. A carried item keeps it too. Only deleting a custom item removes the row. On prod, all 63 priced rows are wrapped-up ones that still hold their price. Not yet tried end to end on a phone.
   One thing to see: when someone else set the price, the first + uses the catalog's or the typical price until the next read brings the row back (about 2 seconds), then the line corrects itself.
2. **Shared items with a price_hint on prod: 27, and they look sensible.** By category: Produce 12 of 13 ($1 to $5, average $2.71), Pantry 6 of 11 ($2 to $7.99, $4.42), Dairy 5 of 7 ($3.99 to $5.50, $4.90), Meat & Seafood 3 of 6 ($4.99 to $12, $7.99), Beverages 1 of 4 (Coffee $11), Bakery 0 of 4, Household 0 of 5.
   Coffee 11 · Butter 5.50 · Cheddar Cheese 3.99 · Eggs 5 · Greek Yogurt 5.49 · Milk 4.50 · Chicken Breast 6.99 · Ground Beef 4.99 · Shrimp 12 · Bread 4 · Flour 4.50 · Olive Oil 7.99 · Pasta 2 · Rice 4 · Sugar 4 · Apples 5 · Bananas 1 · Bell Peppers 1.99 · Broccoli 2.50 · Carrots 3 · Garlic 1 · Lemons 1 · Lettuce 3 · Onions 3.50 · Potatoes 5 · Spinach 3.50 · Tomatoes 2
3. **What else reads "has no price":** record_trip (priced_items, cart_total) and the trip total's comparison, which needs every cart item priced (lib/tripTotal, App tripNow). Both unchanged: a typical price does not count as priced there. Walks budget-goal, calm-home, trip-records and trip-total read the old wording; to update at "settled". I found nothing in the app's telemetry files.

# Decided, or different from the spec

- **A price of $0 counts as none.** Edit item saves 0 when the price field is empty, so the app can't tell free from none (28 such rows on prod).
- **New item saves its price on the list row, not in price_hint.** None of prod's 361 household items has a price_hint. The row shows it either way.
- **Over or under is judged on the whole dollars shown** when a typical price is in the total, on Home too, so $200.40 against $200 says "$0 remaining". A goal with cents keeps them: "Estimate $150 · $0.50 remaining".
- **Home says "all in budget" more often:** any list at or under the goal, because nothing lacks a price now.
- **"our best guess" appears only for typical prices.** A shared catalog price is also a guess, but the spec ties the sentence to typical prices.
- The same item on the home's list and an event's shows a cost only when both parts have a price that may be shown.

# 106, still a draft: `e111394`, local branch triptotal/106-draft. Applied nowhere

- **The trip rule was already in it** and needed no change. finish_trip ends everyone's open trip on this list that began before the tap; later ones, and ones on another list, stay open. The proofs cover the offline person.
- **Added:** trip_records.estimate numeric(10,2) and guessed_items integer, both nullable, with checks; finish_trip takes p_estimate and p_guessed. A bad value is saved as null, each on its own, and never stops the Wrap up. A repeat fills an empty one and never changes one that was kept.
- p_guessed is numeric, not integer, so a wrong number can't be refused before the function runs.
- Proofs 47/47, twice, in an in-memory Postgres (31 before). The rollback now drops both columns.

```diff
@@ -6,8 +6,8 @@
 --   cart, so a record that failed can never be made afterwards: the trip is closed with no record and the total has nowhere
 --   to go (P14).
 --
--- WHAT THIS ADDS: finish_trip(p_cycle_id, p_session_id, p_wrapped_at, p_drop, p_paid, p_without_record) → jsonb, for ONE list
---   (a home, or one event), all in one transaction:
+-- WHAT THIS ADDS: finish_trip(p_cycle_id, p_session_id, p_wrapped_at, p_drop, p_paid, p_without_record, p_estimate, p_guessed) → jsonb,
+--   for ONE list (a home, or one event), all in one transaction:
 --       1. Not a member, or no such trip → 42501, one answer, as record_trip.
 --       2. The trip is locked, so two phones finishing it go one after the other.
 --       3. Everyone's open session on THIS list that started before the tap ends at the tap, whoever tapped (Dan 2026-12-25:
@@ -19,11 +19,16 @@
 --       5. What's carried is worked out here, from the list as it is now (the phone's rule, wrapKeepIds, U13): every row still
 --          to get, except the ones in p_drop whose quantity is still the one the person saw.
 --       6. record_trip (102's own body), then archive_trip_items, then close_cycle: today's functions, unchanged.
---       7. The total, when one is sent, on that record.
+--       7. The total, when one is sent, on that record; and the estimate the person saw.
+--     And on trip_records (SPEC_category_estimates section 4, Dan 2026-12-25), both nullable: estimate numeric(10,2), the estimate
+--     for what was in the cart at the tap, every item counted; guessed_items integer, how many of those took a category's
+--     typical price. cart_total and priced_items keep their meaning: only what had a price.
 --     → { cycle_id, record_id, record: 'full' | 'short' | 'none', new_cycle_id, paid, already, note }
 --
 --   p_drop            { "<list item id>": <quantity on the phone at the tap, or null> }
 --   p_paid            the shopper's total, or null
+--   p_estimate        what the phone said the cart would cost: 0 to 100,000, or null
+--   p_guessed         how many items in it took a typical price: a whole number, 0 to the record's cart_items, or null
 --   p_without_record  true: close without trying to record. For a phone whose calls keep timing out (see T4).
 --
 -- T4 ("a record never gets in the way of wrapping up") AND "never closed without its record":
@@ -32,11 +37,12 @@
 --     on it (with no goal it reads "Good to know.").
 --   · That fails too (the table itself is broken) → the trip still closes, with record 'none' and the reason in note. This is
 --     the only answer that can leave a cart with no record, and it says so.
---   · A total that can't be written never undoes the trip: paid false.
+--   · A total that can't be written never undoes the trip: paid false. A bad estimate or guessed count is saved as null, each on
+--     its own; both parameters are numeric, so no number a phone can send is refused before the function runs.
 --   · A lock wait, a deadlock or the statement timeout undoes the whole call. Nothing is half done, and the phone sends it again.
 --     If it goes on timing out, the phone sends p_without_record after the third time, so recording can't hold a trip open.
 --
--- WHAT DOESN'T CHANGE: record_trip, set_trip_paid, archive_trip_items, close_cycle, their grants, and every table. Older builds go
+-- WHAT DOESN'T CHANGE: record_trip, set_trip_paid, archive_trip_items, close_cycle, their grants, and every other table. Older builds go
 --   on making their own calls. A cart that is empty still leaves no record.
 --
 -- ROLLBACK: 106_rollback.sql (after the app has gone back to the separate calls).
@@ -59,15 +65,24 @@ begin
   if to_regprocedure('public.archive_trip_items(uuid, uuid[])') is null or to_regprocedure('public.close_cycle(uuid, uuid[])') is null then
     raise exception '106: archive_trip_items / close_cycle missing';
   end if;
-  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'finish_trip') then
+  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'finish_trip')
+     or exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'trip_records'
+                 and column_name in ('estimate', 'guessed_items')) then
     raise exception '106: already applied';
   end if;
 end
 $preflight$;
 
+alter table public.trip_records
+  add column estimate      numeric(10,2),
+  add column guessed_items integer,
+  add constraint trip_records_estimate check (estimate >= 0 and estimate <= 100000),
+  add constraint trip_records_guessed  check (guessed_items >= 0 and guessed_items <= cart_items);
+
 create function public.finish_trip(
   p_cycle_id uuid, p_session_id uuid, p_wrapped_at timestamptz,
-  p_drop jsonb default '{}'::jsonb, p_paid numeric default null, p_without_record boolean default false)
+  p_drop jsonb default '{}'::jsonb, p_paid numeric default null, p_without_record boolean default false,
+  p_estimate numeric default null, p_guessed numeric default null)
  returns jsonb
  language plpgsql
  security definer
@@ -184,18 +199,27 @@ begin
     end;
   end if;
 
+  --    and the estimate the person saw. Only on their own record; on a closed trip only where none was kept. Out of range
+  --    (NaN and infinity sort above every number) is saved as null
+  if v_id is not null and (p_estimate is not null or p_guessed is not null) then
+    update public.trip_records t
+       set estimate      = case when round(p_estimate, 2) between 0 and 100000 then round(p_estimate, 2) end,
+           guessed_items = case when p_guessed between 0 and t.cart_items and p_guessed = trunc(p_guessed) then p_guessed::integer end
+     where t.id = v_id and t.wrapped_by = v_me and (not v_already or (t.estimate is null and t.guessed_items is null));
+  end if;
+
   return jsonb_build_object('cycle_id', p_cycle_id, 'record_id', v_id, 'record', v_record, 'new_cycle_id', v_new,
                             'paid', coalesce(v_paid, false), 'already', v_already, 'note', v_note);
 end
 $function$;
 
-revoke all on function public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean) from public, anon, authenticated, service_role;
-grant execute on function public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean) to authenticated;
+revoke all on function public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean, numeric, numeric) from public, anon, authenticated, service_role;
+grant execute on function public.finish_trip(uuid, uuid, timestamptz, jsonb, numeric, boolean, numeric, numeric) to authenticated;
 
 commit;
 
 -- READ-BACK (after the apply; one row). Expect: which_db 7642734024280108049 on dev; finish_trip authenticated=EXECUTE definer
--- search_path=""; others = the four md5s read just BEFORE the apply, unchanged.
+-- search_path=""; columns estimate:numeric(10,2) guessed_items:integer, both checks; table_grants authenticated=SELECT; others = the four md5s read just BEFORE the apply, unchanged.
 with f as (
   select p.proname, p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as body,
          (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
@@ -208,6 +232,14 @@ select
   (select system_identifier from pg_control_system())::text as which_db,
   (select acl || case when prosecdef then ' definer ' else ' invoker ' end || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body
      from f where proname = 'finish_trip') as finish_trip,
+  (select string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || case when a.attnotnull then 'NO' else 'YES' end, ' ' order by a.attname)
+     from pg_attribute a where a.attrelid = 'public.trip_records'::regclass and a.attname in ('estimate', 'guessed_items')) as columns,
+  (select string_agg(conname || ' ' || pg_get_constraintdef(oid), ' | ' order by conname) from pg_constraint
+    where conrelid = 'public.trip_records'::regclass and conname in ('trip_records_estimate', 'trip_records_guessed')) as checks,
+  (select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') from (
+     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
+      where table_schema = 'public' and table_name = 'trip_records' and grantee in ('PUBLIC', 'anon', 'authenticated')
+      group by grantee) g) as table_grants,
   (select string_agg(proname || ' ' || body, ' | ' order by proname) from f where proname <> 'finish_trip') as others;
 
 -- LEDGER (dev only). The version is the apply time in UTC.
```

# 107, a draft: `fe0aa6a`, local branch categories/107-draft. Applied nowhere

A family's own category's typical price (G6). Proofs 46/46, twice, in an in-memory Postgres with 100 and 101 applied first; the rollback and applying it again both work. The field isn't built; own categories use $4. **It waits for Dan's go to apply it on dev.**

## 107_category_typical_price.sql

```sql
-- 107_category_typical_price.sql — a household sets the typical price of its own categories (SPEC_category_estimates G6,
-- section 5, Dan 2026-12-25).
--
-- DRAFT. NOT APPLIED ANYWHERE. No app code calls it. It needs Dan's go, dev first. Needs 100 and 101; separate from 106.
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
-- ORDER: before the app part that reads the column. A build that asks for typical_price where it isn't there gets an
--   error for the whole read (42703), so the field ships only to a database that has 107.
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
```

## 107_rollback.sql

```sql
-- 107_rollback.sql — undoes 107_category_typical_price.sql. DRAFT, as 107. Only after the app has stopped reading the column.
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
```
