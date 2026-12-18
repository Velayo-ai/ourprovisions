-- 100_proofs.sql — the 100 fixtures (household_categories; SPEC_household_categories, Dan 2026-12-17), by SQL with
-- real dev users' JWT sessions (pool users A, A2 of Harness A; C of Harness C). One transaction that ends by RAISING
-- its results, so every write rolls back. Dev only. Run (under the house lock):
--   npx --no-install supabase db query --linked -f migrations/100_proofs.sql
-- Before 100 is applied, 100's body (between its begin; and commit;) goes at the marked line (the run's script splices
-- it in; this file keeps the marker).
begin;
-- @@ 100 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text);
insert into who select 'A',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'C',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, val text);
insert into v select 'H', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55';
grant select on who to authenticated, anon;
grant select, insert, update on r, v to authenticated, anon;
grant usage, select on sequence r_n_seq to authenticated, anon;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
-- the SQLSTATE a statement raises, '' when it succeeds
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated, anon;
-- a statement's single value as text, or 'ERR:<sqlstate>'
create function pg_temp.val(q text) returns text language plpgsql as $$
declare x text; begin execute q into x; return coalesce(x, '∅'); exception when others then return 'ERR:' || sqlstate; end $$;
grant execute on function pg_temp.val(text) to authenticated, anon;
-- H's saved names, A–Z, '|' between (read as postgres: the truth, not what RLS shows)
create function pg_temp.saved() returns text language sql as $$
  select coalesce(string_agg(name, '|' order by lower(name)), '') from public.household_categories
   where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and name like 'FX100%' $$;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C', count(*) = 3, string_agg(label, ',') from who;
insert into r(label, ok, detail) select 'setup: no FX100 names saved yet', pg_temp.saved() = '', pg_temp.saved();

-- ── create ──
reset role; select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'create "FX100 Alpha": returns the name', x = 'FX100 Alpha', x
  from (select pg_temp.val($q$select public.create_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', '  FX100 Alpha ')$q$) x) q;
insert into r(label, ok, detail) select 'create "fx100 ALPHA" (case): the stored name back, nothing inserted', x = 'FX100 Alpha', x
  from (select pg_temp.val($q$select public.create_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'fx100 ALPHA')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'create twice ignoring case: one row', x = 'FX100 Alpha', x from (select pg_temp.saved() x) q;
insert into r(label, ok, detail) select 'the row: created_by = A', (select created_by from household_categories where name = 'FX100 Alpha') = (select uid from who where label = 'A'), '';
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select format('create %L: 22023', n), x = 'ERR:22023', x
  from (values ('Dairy'), (' dairy '), ('Other'), ('BAKERY'), ('  '), (repeat('x', 41))) t(n),
  lateral (select pg_temp.val(format('select public.create_household_category(%L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', n)) x) q;
insert into r(label, ok, detail) select 'create a 40-character name: allowed', x = repeat('F', 40), x
  from (select pg_temp.val(format('select public.create_household_category(%L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', repeat('F', 40))) x) q;
-- A2, the other member, reads A's names (shared with the household)
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into r(label, ok, detail) select 'A2 (same household) reads FX100 Alpha', x = '1', x
  from (select pg_temp.val($q$select count(*) from public.household_categories where name = 'FX100 Alpha'$q$) x) q;

-- ── direct writes are refused (no INSERT / UPDATE / DELETE / TRUNCATE for authenticated) ──
insert into r(label, ok, detail) select format('A2 direct %s: 42501', w), x = '42501', x
  from (values ('insert into public.household_categories (household_id, name) values (''bed555d7-a56a-4dcd-a33b-12a1803c6b55'', ''FX100 Sneak'')'),
               ('update public.household_categories set name = ''FX100 Sneak'' where name = ''FX100 Alpha'''),
               ('delete from public.household_categories where name = ''FX100 Alpha'''),
               ('truncate public.household_categories')) t(w),
  lateral (select pg_temp.try(w) x) q;

-- ── the trigger: a plain insert / update of an item registers its category ──
reset role; select pg_temp.as_('A'); set local role authenticated;
insert into catalog_items (name, category, is_global, household_id, created_by)
  values ('FX100 item one', 'FX100 Beta', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', (select uid from who where label = 'A'));
insert into catalog_items (name, category, is_global, household_id, created_by)
  values ('FX100 item two', 'Pantry', false, 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', (select uid from who where label = 'A'));
update catalog_items set category = 'FX100 Gamma' where name = 'FX100 item two' and household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55';
reset role;
insert into r(label, ok, detail) select 'trigger: insert under "FX100 Beta" and an update to "FX100 Gamma" register both; Pantry never',
  x = 'FX100 Alpha|FX100 Beta|FX100 Gamma', x from (select pg_temp.saved() x) q;
insert into r(label, ok, detail) select 'trigger: no standard name is ever saved', not exists (select 1 from household_categories where is_standard_category(name)), '';
insert into r(label, ok, detail) select 'trigger: registered by the item''s creator (A)', (select created_by from household_categories where name = 'FX100 Beta') = (select uid from who where label = 'A'), '';

-- ── rename ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'rename Beta → Delta: 1 item re-labelled', x = '1', x
  from (select pg_temp.val($q$select public.rename_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 Beta', 'FX100 Delta')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'rename: the row moved', x = 'FX100 Alpha|FX100 Delta|FX100 Gamma', x from (select pg_temp.saved() x) q;
insert into r(label, ok, detail) select 'rename: the item moved, nothing left under the old name',
  (select category from catalog_items where name = 'FX100 item one' and household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55') = 'FX100 Delta'
  and not exists (select 1 from catalog_items where category = 'FX100 Beta'), '';
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select format('rename %s: 22023', d), x = 'ERR:22023', x
  from (values ('Delta → Gamma (another''s name)', 'FX100 Delta', 'fx100 gamma'),
               ('Delta → Dairy (standard)', 'FX100 Delta', 'Dairy'),
               ('Pantry → anything (standard old)', 'Pantry', 'FX100 Pantry2'),
               ('a missing name', 'FX100 Nope', 'FX100 Nope2'),
               ('Delta → empty', 'FX100 Delta', ' '),
               ('Delta → 41 characters', 'FX100 Delta', repeat('y', 41))) t(d, o, nw),
  lateral (select pg_temp.val(format('select public.rename_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', o, nw)) x) q;
insert into r(label, ok, detail) select 'rename a change of case only (FX100 Delta → FX100 DELTA): allowed, 1 item', x = '1', x
  from (select pg_temp.val($q$select public.rename_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 Delta', 'FX100 DELTA')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'case rename: row and item both read FX100 DELTA',
  pg_temp.saved() = 'FX100 Alpha|FX100 DELTA|FX100 Gamma'
  and (select category from catalog_items where name = 'FX100 item one' and household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55') = 'FX100 DELTA', pg_temp.saved();

-- ── delete ──
insert into v select 'items_before', (select count(*) from catalog_items where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and deleted_at is null)::text;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select format('delete DELTA (1 item) %s: 22023', d), x = 'ERR:22023', x
  from (values ('with no target', null), ('onto itself', 'fx100 delta'), ('onto an unknown name', 'FX100 Nowhere')) t(d, mv),
  lateral (select pg_temp.val(format('select public.delete_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 DELTA', mv)) x) q;
insert into r(label, ok, detail) select format('delete %s: 22023', d), x = 'ERR:22023', x
  from (values ('a standard category (Pantry)', 'Pantry'), ('a missing name', 'FX100 Nope')) t(d, nm),
  lateral (select pg_temp.val(format('select public.delete_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', nm, 'Dairy')) x) q;
insert into r(label, ok, detail) select 'delete DELTA → "pantry": 1 item moved', x = '1', x
  from (select pg_temp.val($q$select public.delete_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 DELTA', 'pantry')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'delete with a target: the item lands in Pantry (canonical spelling), live',
  (select category || '/' || (deleted_at is null)::text from catalog_items where name = 'FX100 item one' and household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55') = 'Pantry/true', '';
insert into r(label, ok, detail) select 'delete with a target: no item deleted', x = (select val from v where k = 'items_before'), x
  from (select (select count(*) from catalog_items where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and deleted_at is null)::text x) q;
insert into r(label, ok, detail) select 'delete with a target: the row is gone', x = 'FX100 Alpha|FX100 Gamma', x from (select pg_temp.saved() x) q;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'delete Gamma (1 item) → Alpha (a saved name): 1 moved', x = '1', x
  from (select pg_temp.val($q$select public.delete_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 Gamma', 'fx100 alpha')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'moved to a saved name: its stored spelling',
  (select category from catalog_items where name = 'FX100 item two' and household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55') = 'FX100 Alpha', '';
-- empty: Alpha's item moves out by Edit item (a plain update), then Alpha stays (the 11-06 case), then an empty delete
select pg_temp.as_('A'); set local role authenticated;
update catalog_items set category = 'Dairy' where name = 'FX100 item two' and household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55';
reset role;
insert into r(label, ok, detail) select 'the last item moved out: Alpha stays saved (0 items)', pg_temp.saved() like 'FX100 Alpha%', pg_temp.saved();
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'delete Alpha (empty), target ignored: 0 moved', x = '0', x
  from (select pg_temp.val($q$select public.delete_household_category('bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 Alpha', 'Nowhere at all')$q$) x) q;
reset role;
insert into r(label, ok, detail) select 'delete empty: the row is gone', pg_temp.saved() not like '%Alpha%', pg_temp.saved();

-- ── a non-member (C) and anon ──
select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select format('C (not a member of H) %s: 42501', d), x = 'ERR:42501', x
  from (values ('create', format('select public.create_household_category(%L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 Intruder')),
               ('rename', format('select public.rename_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', repeat('F', 40), 'FX100 Intruder')),
               ('delete', format('select public.delete_household_category(%L, %L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', repeat('F', 40), 'Pantry'))) t(d, q0),
  lateral (select pg_temp.val(q0) x) q;
insert into r(label, ok, detail) select 'C reads zero of H''s rows', x = '0', x
  from (select pg_temp.val($q$select count(*) from public.household_categories where household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55'$q$) x) q;
reset role; set local role anon;
insert into r(label, ok, detail) select format('anon %s: 42501', d), x = 'ERR:42501', x
  from (values ('select', 'select count(*) from public.household_categories'),
               ('create', format('select public.create_household_category(%L, %L)', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', 'FX100 Anon'))) t(d, q0),
  lateral (select pg_temp.val(q0) x) q;

-- ── the backfill invariant: every custom key on a live household item has its row ──
reset role;
insert into r(label, ok, detail) select 'backfill: live custom keys with no saved row = 0', x = 0, x::text from (
  select count(*) x from (select distinct household_id, lower(btrim(category)) k from catalog_items
    where is_global = false and deleted_at is null and household_id is not null and category is not null
      and char_length(btrim(category)) between 1 and 40 and not is_standard_category(category)) keys
  where not exists (select 1 from household_categories c where c.household_id = keys.household_id and lower(btrim(c.name)) = keys.k)) q;

-- ── the result: RAISE rolls every write back ──
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'100 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
