-- 107_proofs.sql — a household's own category's typical price (107), by SQL as real dev users (A and A2 of Harness A; C of
-- Harness C). One transaction that ends by RAISING its results, so every write rolls back. 46/46 on dev before and after
-- the apply (2026-12-26 UTC). Dev only, under the house lock:
--   npx --no-install supabase db query --linked -f migrations/107_proofs.sql
-- Before 107 is applied, its body (between its begin; and commit;) goes at the marked line.
begin;
-- @@ 107 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text);
insert into who select 'A',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'C',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
grant select on who to authenticated, anon;
grant select, insert on r to authenticated, anon;
grant usage, select on sequence r_n_seq to authenticated, anon;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
-- a statement's single value as text, or 'ERR:<sqlstate>'. {H} is Harness A's household
create function pg_temp.val(q text) returns text language plpgsql as $$
declare x text; begin execute replace(q, '{H}', '''bed555d7-a56a-4dcd-a33b-12a1803c6b55''') into x; return coalesce(x, '∅');
exception when others then return 'ERR:' || sqlstate; end $$;
-- set the price of `n` to the literal `p`
create function pg_temp.price(n text, p text) returns text language sql as $$
  select pg_temp.val(format('select public.set_household_category_price({H}, %L, %s)', n, p)) $$;
-- what is saved for a name, read as postgres: '∅' none, 'no row'
create function pg_temp.has(n text) returns text language sql as $$
  select coalesce((select coalesce(typical_price::text, '∅') from public.household_categories
                    where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and name = n), 'no row') $$;
grant execute on function pg_temp.val(text), pg_temp.price(text, text) to authenticated, anon;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C', count(*) = 3, string_agg(label, ',') from who;
insert into r(label, ok, detail) select 'nothing is priced by the migration itself', count(typical_price) = 0, count(*)::text from public.household_categories;

-- ── a member sets, changes and clears ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'create still works, with no price', x = 'FX107 Boat', x from pg_temp.val($q$select public.create_household_category({H}, 'FX107 Boat')$q$) x;
insert into r(label, ok, detail) select 'A sets 25', x = '25.00', x from pg_temp.price('FX107 Boat', '25') x;
insert into r(label, ok, detail) select 'A reads it back through the table', x = '25.00', x from pg_temp.val($q$select typical_price from public.household_categories where household_id = {H} and name = 'FX107 Boat'$q$) x;
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into r(label, ok, detail) select 'A2, the other member, reads it', x = '25.00', x from pg_temp.val($q$select typical_price from public.household_categories where household_id = {H} and name = 'FX107 Boat'$q$) x;
insert into r(label, ok, detail) select 'A2 changes it: spaces and case ignored, to the cent', x = '12.35', x from pg_temp.price('  fx107 BOAT ', '12.345') x;
insert into r(label, ok, detail) select 'A2 creates the same name again: the one that is there', x = 'FX107 Boat', x from pg_temp.val($q$select public.create_household_category({H}, 'fx107 boat')$q$) x;
reset role;
insert into r(label, ok, detail) select '…and its price stays', x = '12.35', x from pg_temp.has('FX107 Boat') x;

-- ── what is refused, and changes nothing ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'a price of ' || p || ': 22023', x = 'ERR:22023', x
  from unnest(array['0', '-1', '0.004', '10000', '9999.995', '''NaN''', '''Infinity''', '1e30']) p, pg_temp.price('FX107 Boat', p) x;
insert into r(label, ok, detail) select 'a built-in, "' || n || '": 22023', x = 'ERR:22023', x
  from unnest(array['Dairy', ' dairy ', 'Bakery & Bread', 'OTHER', '', '  ']) n, pg_temp.price(n, '5') x;
insert into r(label, ok, detail) select 'a category that isn''t there: 22023', x = 'ERR:22023', x from pg_temp.price('FX107 Nowhere', '5') x;
insert into r(label, ok, detail) select 'direct ' || w || ': 42501', x = 'ERR:42501', x
  from (values ('update', $q$update public.household_categories set typical_price = 1 where household_id = {H} returning 1$q$),
               ('insert', $q$insert into public.household_categories (household_id, name, typical_price) values ({H}, 'FX107 X', 1) returning 1$q$)) t(w, q), pg_temp.val(q) x;
reset role; select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select 'a non-member: 42501, and before the name or the price is looked at', x = 'ERR:42501' and y = 'ERR:42501', x || ' ' || y
  from pg_temp.price('FX107 Boat', '5') x, pg_temp.price('Dairy', '0') y;
insert into r(label, ok, detail) select 'a non-member reads none of it', x = '0', x from pg_temp.val($q$select count(*) from public.household_categories where household_id = {H}$q$) x;
insert into r(label, ok, detail) select 'no household: 42501', x = 'ERR:42501', x from pg_temp.val($q$select public.set_household_category_price(null, 'FX107 Boat', 5)$q$) x;
reset role; select set_config('request.jwt.claims', '', true); set local role anon;
insert into r(label, ok, detail) select 'anon: 42501', x = 'ERR:42501', x from pg_temp.price('FX107 Boat', '5') x;
reset role;
insert into r(label, ok, detail) select 'after all of that: still 12.35', x = '12.35', x from pg_temp.has('FX107 Boat') x;

-- ── the edges it does take ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'a price of ' || p || ' is kept', x = w, x from (values ('0.01', '0.01'), ('9999.99', '9999.99'), ('0.005', '0.01'), ('12.35', '12.35')) t(p, w), pg_temp.price('FX107 Boat', p) x;

-- ── rename keeps it; delete drops it ──
insert into r(label, ok, detail) select 'rename answers as before', x = '0', x from pg_temp.val($q$select public.rename_household_category({H}, 'FX107 Boat', 'FX107 Marina')$q$) x;
reset role;
insert into r(label, ok, detail) select 'the new name has the price, the old one is gone', x = '12.35/no row', x from (select pg_temp.has('FX107 Marina') || '/' || pg_temp.has('FX107 Boat') x) z;
insert into public.catalog_items (name, category, is_global, household_id, created_by) select 'FX107 Rope', 'FX107 Marina', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', uid from who where label = 'A';
insert into public.catalog_items (name, category, is_global, household_id, created_by) select 'FX107 Nails', 'FX107 Shed', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', uid from who where label = 'A';
insert into r(label, ok, detail) select 'an item filed under it leaves the price alone; one filed under a new name makes a category with none', x = '12.35/∅', x from (select pg_temp.has('FX107 Marina') || '/' || pg_temp.has('FX107 Shed') x) z;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'A sets the new one too', x = '3.00', x from pg_temp.price('FX107 Shed', '3') x;
insert into r(label, ok, detail) select 'delete, its item moved to it', x = '1', x from pg_temp.val($q$select public.delete_household_category({H}, 'FX107 Marina', 'FX107 Shed')$q$) x;
reset role;
insert into r(label, ok, detail) select 'the deleted one''s price is gone; the item is under one that keeps its own', x = 'no row/3.00/FX107 Shed', x from (select pg_temp.has('FX107 Marina') || '/' || pg_temp.has('FX107 Shed') || '/' || (select category from public.catalog_items where name = 'FX107 Rope') x) z;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'made again under the deleted name: no price', x = 'FX107 Marina', x from pg_temp.val($q$select public.create_household_category({H}, 'FX107 Marina')$q$) x;
insert into r(label, ok, detail) select 'null clears it, and answers null', x = '∅', x from pg_temp.price('FX107 Shed', 'null') x;
reset role;
insert into r(label, ok, detail) select '…both have none now', x = '∅/∅', x from (select pg_temp.has('FX107 Marina') || '/' || pg_temp.has('FX107 Shed') x) z;
insert into r(label, ok, detail) select 'the table itself refuses 0 and 10,000, whoever writes', x = 'ERR:23514' and y = 'ERR:23514', x || ' ' || y
  from pg_temp.val($q$update public.household_categories set typical_price = 0 where name = 'FX107 Shed' returning 1$q$) x, pg_temp.val($q$update public.household_categories set typical_price = 10000 where name = 'FX107 Shed' returning 1$q$) y;

-- ── who may call it ──
insert into r(label, ok, detail) select 'authenticated may call it; anon, public and service_role may not', x = 'authenticated', x
  from (select string_agg(a.grantee::regrole::text, ',') x from pg_proc p, aclexplode(p.proacl) a where p.proname = 'set_household_category_price' and a.grantee <> p.proowner) z;

do $$ declare t text; n integer; b integer; begin
  select string_agg(case when ok then 'PASS ' else 'FAIL ' end || label || case when ok then '' else '  — ' || coalesce(detail, '∅') end, E'\n' order by r.n), count(*), count(*) filter (where ok is not true) into t, n, b from r;
  raise exception E'107 PROOFS % of % (all rolled back)\n%', n - b, n, t; end $$;
rollback;
