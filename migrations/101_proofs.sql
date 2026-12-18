-- 101_proofs.sql — the 101 fixtures (built-in labels refused; Dan 2026-12-18), by SQL with real dev users' JWT sessions
-- (pool users A of Harness A; C of Harness C). One transaction that ends by RAISING its results, so every write rolls
-- back. Dev only. Run (under the house lock):
--   npx --no-install supabase db query --linked -f migrations/101_proofs.sql
-- Before 101 is applied, 101's body (between its begin; and commit;) goes at the marked line (the run's script splices
-- it in; this file keeps the marker). 100_proofs.sql runs too, after 101: its 53 checks still hold.
begin;
-- @@ 101 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text);
insert into who select 'A',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'C',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
grant select on who to authenticated, anon;
grant select, insert, update on r to authenticated, anon;
grant usage, select on sequence r_n_seq to authenticated, anon;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
-- a statement's single value as text, or 'ERR:<sqlstate>:<message>'
create function pg_temp.val(q text) returns text language plpgsql as $$
declare x text; begin execute q into x; return coalesce(x, '∅'); exception when others then return 'ERR:' || sqlstate || ':' || sqlerrm; end $$;
grant execute on function pg_temp.val(text) to authenticated, anon;
-- H's FX101 saved names, A–Z, '|' between (read as postgres)
create function pg_temp.saved() returns text language sql as $$
  select coalesce(string_agg(name, '|' order by lower(name)), '') from public.household_categories
   where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and (name like 'FX101%' or lower(name) like '%bakery%' or lower(name) like 'breads%') $$;
insert into r(label, ok, detail) select 'setup: pool users A, C', count(*) = 2, string_agg(label, ',') from who;
insert into r(label, ok, detail) select 'setup: no FX101 / bakery-like names saved in H yet', pg_temp.saved() = '', pg_temp.saved();

-- ── the helper ──
insert into r(label, ok, detail) select format('is_standard_category(%L) = %s', n, e), public.is_standard_category(n) = e, ''
  from (values ('Bakery & Bread', true), ('  bakery & BREAD ', true), ('BAKERY', true), ('Other', true), ('Dairy', true),
               ('Breads', false), ('Bakery and Bread', false), ('Bread & Dessert', false), ('FX101 Alpha', false)) t(n, e);

-- ── create: the label is refused as a built-in, any case or spacing ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select format('create %L: 22023 built-in', n), x like 'ERR:22023:%built-in%', x
  from (values ('Bakery & Bread'), ('bakery & bread'), ('  BAKERY & BREAD  '), ('Bakery'), ('Produce')) t(n),
  lateral (select pg_temp.val(format('select public.create_household_category(%L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', n)) x) q;
insert into r(label, ok, detail) select 'create "Breads" (a household''s own, not a built-in): allowed', x = 'Breads', x
  from (select pg_temp.val($q$select public.create_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'Breads')$q$) x) q;
insert into r(label, ok, detail) select 'create "FX101 Alpha": allowed', x = 'FX101 Alpha', x
  from (select pg_temp.val($q$select public.create_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX101 Alpha')$q$) x) q;

-- ── rename: to the label is refused, the row unchanged ──
insert into r(label, ok, detail) select format('rename FX101 Alpha → %L: 22023 built-in', n), x like 'ERR:22023:%built-in%', x
  from (values ('Bakery & Bread'), (' bakery & BREAD')) t(n),
  lateral (select pg_temp.val(format('select public.rename_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX101 Alpha', n)) x) q;
reset role;
insert into r(label, ok, detail) select 'after the refused renames: Breads and FX101 Alpha saved, nothing else', x = 'Breads|FX101 Alpha', x
  from (select pg_temp.saved() x) q;

-- ── the trigger: an item filed under the label is saved fine, and the label is never registered ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'A inserts an item under "Bakery & Bread": the insert succeeds', x = '1', x
  from (select pg_temp.val($q$with i as (insert into public.catalog_items (name, category, is_global, household_id, created_by)
    values ('FX101 item label', 'Bakery & Bread', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', (select uid from who where label = 'A'))
    returning 1) select count(*) from i$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'trigger: "Bakery & Bread" not registered', x = 'Breads|FX101 Alpha', x from (select pg_temp.saved() x) q;

-- ── delete with items: a label as the move target lands under the raw "Bakery" ──
select pg_temp.as_('A'); set local role authenticated;
insert into public.catalog_items (name, category, is_global, household_id, created_by)
  values ('FX101 item one', 'FX101 Alpha', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', (select uid from who where label = 'A')),
         ('FX101 item two', 'FX101 Alpha', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', (select uid from who where label = 'A'));
insert into r(label, ok, detail) select 'delete FX101 Alpha moving to "  bakery & BREAD ": 2 moved', x = '2', x
  from (select pg_temp.val($q$select public.delete_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX101 Alpha', '  bakery & BREAD ')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'the moved items read "Bakery" (the raw name), none null', x = 'Bakery,Bakery', x
  from (select string_agg(coalesce(category, 'NULL'), ',' order by name) x from catalog_items
         where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and name in ('FX101 item one', 'FX101 item two')) q;
insert into r(label, ok, detail) select 'the moved items are live (deleted_at null)', x = 0, x::text
  from (select count(*) x from catalog_items where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55'
         and name in ('FX101 item one', 'FX101 item two') and deleted_at is not null) q;
insert into r(label, ok, detail) select 'FX101 Alpha gone, Breads kept', x = 'Breads', x from (select pg_temp.saved() x) q;
-- a raw target still lands in its canonical spelling
select pg_temp.as_('A'); set local role authenticated;
insert into public.catalog_items (name, category, is_global, household_id, created_by)
  values ('FX101 item three', 'Breads', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', (select uid from who where label = 'A'));
insert into r(label, ok, detail) select 'delete Breads moving to "dairy": 1 moved', x = '1', x
  from (select pg_temp.val($q$select public.delete_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'Breads', 'dairy')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'the moved item reads "Dairy"', x = 'Dairy', x
  from (select category x from catalog_items where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and name = 'FX101 item three') q;

-- ── the check constraint refuses the label even for postgres ──
insert into r(label, ok, detail) select 'direct insert of "Bakery & Bread" as postgres: 23514', x like 'ERR:23514:%', x
  from (select pg_temp.val($q$with i as (insert into public.household_categories (household_id, name)
    values ('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'Bakery & Bread') returning 1) select count(*) from i$q$) x) q;
insert into r(label, ok, detail) select 'the constraint is validated', x, '' from (select convalidated x from pg_constraint
  where conrelid = 'public.household_categories'::regclass and conname = 'household_categories_not_standard') q;
insert into r(label, ok, detail) select 'no saved name anywhere is a built-in', x = 0, x::text
  from (select count(*) x from household_categories where is_standard_category(name)) q;

-- ── a non-member is still refused first ──
select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select format('C (not a member of H) %s: 42501', d), x like 'ERR:42501:%', x
  from (values ('create Bakery & Bread', format('select public.create_household_category(%L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'Bakery & Bread')),
               ('delete', format('select public.delete_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'Breads', 'Bakery & Bread'))) t(d, q0),
  lateral (select pg_temp.val(q0) x) q;
reset role;

-- ── the result: RAISE rolls every write back ──
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'101 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
