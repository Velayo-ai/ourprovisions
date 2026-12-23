-- 102_proofs.sql — the 102 fixtures (trip_records + record_trip; SPEC_trip_records Verify, database table), by SQL with
-- real dev users' JWT sessions (pool users A, A2 of Harness A; C of Harness C). The fixtures are their own: an
-- "FX102 Home" with A and A2 as members, an "FX102 Event" it hosts, their cycles, sessions and list rows. One
-- transaction that ends by RAISING its results, so every write rolls back. Dev only. Run (under the house lock):
--   npx --no-install supabase db query --linked -f migrations/102_proofs.sql
-- Before 102 is applied, 102's body (between its begin; and commit;) goes at the marked line (the run's script splices
-- it in; this file keeps the marker).
begin;
-- @@ 102 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text);
insert into who select 'A',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'C',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, id uuid);
grant select on who, v to authenticated, anon;
grant select, insert, update on r to authenticated, anon;
grant usage, select on sequence r_n_seq to authenticated, anon;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated, anon;
create function pg_temp.val(q text) returns text language plpgsql as $$
declare x text; begin execute q into x; return coalesce(x, '∅'); exception when others then return 'ERR:' || sqlstate; end $$;
grant execute on function pg_temp.val(text) to authenticated, anon;
create function pg_temp.id(k text) returns uuid language sql as $$ select id from v where k = $1 $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
-- a record as text, read as postgres (the truth, not what RLS shows)
create function pg_temp.rec(c uuid) returns text language sql as $$
  select coalesce((select format('%s/%s/%s/%s sess=%s store=%s by=%s', cart_items, priced_items, cart_total, coalesce(trim_scale(goal)::text, 'null'),   -- budget_goal keeps its scale (150.00)
                 case when session_id is null then 'null' else 'set' end, coalesce(store_name, 'null'),
                 coalesce((select label from who where uid = wrapped_by), 'null'))
            from public.trip_records where cycle_id = c), 'none') $$;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C', count(*) = 3, string_agg(label, ',') from who;

-- ── fixtures (postgres) ──
insert into v values ('H', gen_random_uuid()), ('E', gen_random_uuid()), ('N', gen_random_uuid()), ('cN', gen_random_uuid()),
  ('cH', gen_random_uuid()), ('cE', gen_random_uuid()),
  ('cE2', gen_random_uuid()), ('cX', gen_random_uuid()), ('sA', gen_random_uuid()), ('sA2', gen_random_uuid()), ('sAo', gen_random_uuid());
insert into households (id, name, created_by, budget_goal) values (pg_temp.id('H'), 'FX102 Home', (select uid from who where label = 'A'), 150);
insert into households (id, name, created_by, budget_goal, kind, host_household_id, starts_on, ends_on)
  values (pg_temp.id('E'), 'FX102 Event', (select uid from who where label = 'A'), 80, 'event', pg_temp.id('H'), current_date, current_date + 3);
insert into households (id, name, created_by, budget_goal, kind, host_household_id, starts_on, ends_on)
  values (pg_temp.id('N'), 'FX102 Event no goal', (select uid from who where label = 'A'), null, 'event', pg_temp.id('H'), current_date, current_date + 3);
insert into household_members (household_id, user_id, role) select pg_temp.id('H'), uid, 'member' from who where label in ('A', 'A2')
  on conflict do nothing;
-- one open cycle per place (uq_open_cycle_per_household): cX is made closed
insert into provision_cycles (id, household_id, started_at, closed_at) values
  (pg_temp.id('cX'), pg_temp.id('H'), now() - interval '3 days', now() - interval '2 days');
insert into provision_cycles (id, household_id, started_at) values
  (pg_temp.id('cH'), pg_temp.id('H'), now() - interval '2 hours'),
  (pg_temp.id('cE'), pg_temp.id('E'), now() - interval '2 hours'),
  (pg_temp.id('cN'), pg_temp.id('N'), now() - interval '2 hours');
insert into shopping_sessions (id, household_id, cycle_id, user_id, store_name_raw, started_at) values
  (pg_temp.id('sA'),  pg_temp.id('H'), pg_temp.id('cH'), (select uid from who where label = 'A'),  'FX Market', now() - interval '1 hour'),
  (pg_temp.id('sA2'), pg_temp.id('H'), pg_temp.id('cH'), (select uid from who where label = 'A2'), 'FX Other',  now() - interval '1 hour'),
  (pg_temp.id('sAo'), 'bed555d7-a56a-4dcd-a33b-12a1803c6b55', null, (select uid from who where label = 'A'), 'FX Elsewhere', now() - interval '1 hour');
-- seven seed items; two carry a catalog price_hint for the fixture (rolled back with everything else)
create temp table it as select row_number() over (order by name) as k, id from catalog_items
  where is_global and deleted_at is null order by name limit 9;
update catalog_items set price_hint = 4.00 where id = (select id from it where k = 2);
update catalog_items set price_hint = 3.00 where id = (select id from it where k = 4);
-- The List's price rule (Step 0 #1): the row's own price, else the catalog's price_hint, else 0; priced = above 0.
--   k1  bought ×2 @ 1.25           → 2.50
--   k2  bought ×1 @ null, hint 4   → 4.00 (the hint)
--   k3  bought ×3 @ 0.99           → 2.97
--   k4  bought ×1 @ 0,    hint 3   → unpriced (the row's 0 wins over the hint, as in the List)
--   k5  pending ×2 @ 9             → not in the cart
--   k6  bought ×0 @ 5              → not drawn, not counted
--   k7  bought ×1 @ 7, deleted     → not counted
-- In the cart: 4 rows, 3 priced, 9.47.
insert into list_items (household_id, catalog_item_id, quantity, price_per_unit, status, cycle_id, deleted_at)
select pg_temp.id('H'), it.id, q, p, s, pg_temp.id('cH'), d from it join (values
  (1, 2, 1.25, 'bought', null::timestamptz), (2, 1, null, 'bought', null), (3, 3, 0.99, 'bought', null), (4, 1, 0, 'bought', null),
  (5, 2, 9, 'pending', null), (6, 0, 5, 'bought', null), (7, 1, 7, 'bought', now())) f(k, q, p, s, d) on f.k = it.k;
-- the event: one bought row ×2 @ 3.10
insert into list_items (household_id, catalog_item_id, quantity, price_per_unit, status, cycle_id)
select pg_temp.id('E'), it.id, 2, 3.10, 'bought', pg_temp.id('cE') from it where k = 8;
-- the event with no goal of its own: one bought row ×1 @ 2.00
insert into list_items (household_id, catalog_item_id, quantity, price_per_unit, status, cycle_id)
select pg_temp.id('N'), it.id, 1, 2.00, 'bought', pg_temp.id('cN') from it where k = 9;
insert into r(label, ok, detail) select 'setup: FX102 Home (A, A2), two events hosted by it, 4 cycles, 3 sessions, 9 rows',
  (select count(*) from household_members where household_id = pg_temp.id('H') and deleted_at is null) = 2
  and (select count(*) from list_items where household_id in (pg_temp.id('H'), pg_temp.id('E'), pg_temp.id('N'))) = 9, '';

-- ── 4 in the cart, 3 priced, a goal ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'A records the home trip: an id back', x ~ '^[0-9a-f-]{36}$', x
  from (select pg_temp.val(format('select public.record_trip(%L, %L, %L)', pg_temp.id('cH'), pg_temp.id('sA'), now() - interval '10 minutes')) x) q;
reset role;
insert into r(label, ok, detail) select '4 / 3 / 9.47 / 150, A''s session and store, by A', x = '4/3/9.47/150 sess=set store=FX Market by=A', x
  from (select pg_temp.rec(pg_temp.id('cH')) x) q;
insert into r(label, ok, detail) select 'wrapped_at = the tap (10 minutes ago), not now',
  abs(extract(epoch from (select wrapped_at from trip_records where cycle_id = pg_temp.id('cH')) - (now() - interval '10 minutes'))) < 1, '';

-- ── called twice for one cycle: one row, updated ──
update list_items set status = 'bought' where household_id = pg_temp.id('H') and quantity = 2 and price_per_unit = 9;
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('cH'), pg_temp.id('sA'), now() + interval '1 hour');
reset role;
insert into r(label, ok, detail) select 'twice: one row for the cycle', x = 1, x::text from (select count(*) x from trip_records where cycle_id = pg_temp.id('cH')) q;
insert into r(label, ok, detail) select 'twice: updated to 5 / 4 / 27.47', x = '5/4/27.47/150 sess=set store=FX Market by=A', x
  from (select pg_temp.rec(pg_temp.id('cH')) x) q;
insert into r(label, ok, detail) select 'a tap in the future is recorded as now',
  (select wrapped_at from trip_records where cycle_id = pg_temp.id('cH')) <= now(), '';
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('cH'), pg_temp.id('sA'), now() - interval '5 hours');
reset role;
insert into r(label, ok, detail) select 'a tap before the session started is recorded as its start',
  (select wrapped_at from trip_records where cycle_id = pg_temp.id('cH')) = (select started_at from shopping_sessions where id = pg_temp.id('sA')), '';

-- ── someone else's session id; a session on another place ──
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('cH'), pg_temp.id('sA2'), now());
reset role;
insert into r(label, ok, detail) select 'A2''s session from A: written, session and store null', x = '5/4/27.47/150 sess=null store=null by=A', x
  from (select pg_temp.rec(pg_temp.id('cH')) x) q;
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('cH'), pg_temp.id('sAo'), now());
reset role;
insert into r(label, ok, detail) select 'A''s own session on another place: session and store null', x = '5/4/27.47/150 sess=null store=null by=A', x
  from (select pg_temp.rec(pg_temp.id('cH')) x) q;
-- A2 records the same cycle with A2's own session: the row is A2's now (a retry by whoever wraps up)
select pg_temp.as_('A2'); set local role authenticated;
select public.record_trip(pg_temp.id('cH'), pg_temp.id('sA2'), now());
reset role;
insert into r(label, ok, detail) select 'A2 with A2''s own session: by A2, store FX Other', x = '5/4/27.47/150 sess=set store=FX Other by=A2', x
  from (select pg_temp.rec(pg_temp.id('cH')) x) q;

-- ── an event's cycle: its OWN goal (80, not the home's 150); the host's session is kept ──
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('cE'), pg_temp.id('sA'), now());
reset role;
insert into r(label, ok, detail) select 'event with its own goal: 1 / 1 / 6.20 / 80 (never the home''s 150), the host''s session kept', x = '1/1/6.20/80 sess=set store=FX Market by=A', x
  from (select pg_temp.rec(pg_temp.id('cE')) x) q;
-- ── an event with no goal of its own, hosted by a home with one: null ──
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('cN'), pg_temp.id('sA'), now());
reset role;
insert into r(label, ok, detail) select 'event with no goal, host has 150: 1 / 1 / 2.00 / null', x = '1/1/2.00/null sess=set store=FX Market by=A', x
  from (select pg_temp.rec(pg_temp.id('cN')) x) q;
insert into r(label, ok, detail) select 'event: the event and the home rows share the session',
  (select session_id from trip_records where cycle_id = pg_temp.id('cE')) = pg_temp.id('sA'), '';

-- ── nothing in the cart: no row ──
update provision_cycles set closed_at = now() where id = pg_temp.id('cE');   -- one open cycle per place
insert into provision_cycles (id, household_id, started_at) values (pg_temp.id('cE2'), pg_temp.id('E'), now() - interval '1 hour');
update list_items set status = 'pending' where household_id = pg_temp.id('E');
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'nothing in the cart: null back', x = '∅', x
  from (select pg_temp.val(format('select public.record_trip(%L, null, now())', pg_temp.id('cE2'))) x) q;
reset role;
insert into r(label, ok, detail) select 'nothing in the cart: no row', x = 'none', x from (select pg_temp.rec(pg_temp.id('cE2')) x) q;

-- ── the cycle already closed: no write ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'a closed cycle with no record: null back', x = '∅', x
  from (select pg_temp.val(format('select public.record_trip(%L, null, now())', pg_temp.id('cX'))) x) q;
reset role;
insert into r(label, ok, detail) select 'a closed cycle: no row written', x = 'none', x from (select pg_temp.rec(pg_temp.id('cX')) x) q;
update provision_cycles set closed_at = now() where id = pg_temp.id('cH');
update list_items set status = 'bought' where household_id = pg_temp.id('H') and deleted_at is null;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'closed after its record: the same id back', x = (select id::text from trip_records where cycle_id = pg_temp.id('cH')), x
  from (select pg_temp.val(format('select public.record_trip(%L, %L, now())', pg_temp.id('cH'), pg_temp.id('sA'))) x) q;
reset role;
insert into r(label, ok, detail) select 'closed after its record: unchanged (5 / 4 / 27.47, by A2)', x = '5/4/27.47/150 sess=set store=FX Other by=A2', x
  from (select pg_temp.rec(pg_temp.id('cH')) x) q;

-- ── not a member; direct writes; reads ──
select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select 'C (not a member): 42501', x = 'ERR:42501', x
  from (select pg_temp.val(format('select public.record_trip(%L, null, now())', pg_temp.id('cE'))) x) q;
insert into r(label, ok, detail) select 'an unknown cycle: 42501', x = 'ERR:42501', x
  from (select pg_temp.val(format('select public.record_trip(%L, null, now())', gen_random_uuid())) x) q;
insert into r(label, ok, detail) select 'C reads zero rows', x = '0', x
  from (select pg_temp.val(format('select count(*) from public.trip_records where household_id in (%L, %L)', pg_temp.id('H'), pg_temp.id('E'))) x) q;
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into r(label, ok, detail) select 'A2 (member) reads the home and both event rows', x = '3', x
  from (select pg_temp.val(format('select count(*) from public.trip_records where household_id in (%L, %L, %L)', pg_temp.id('H'), pg_temp.id('E'), pg_temp.id('N'))) x) q;
insert into r(label, ok, detail) select format('A2 direct %s: 42501', w), x = '42501', x
  from (values ('insert', format('insert into public.trip_records (household_id, cycle_id, wrapped_at, cart_items, priced_items, cart_total) values (%L, %L, now(), 1, 0, 0)', pg_temp.id('H'), pg_temp.id('cE2'))),
               ('update', 'update public.trip_records set cart_total = 0'),
               ('delete', 'delete from public.trip_records'),
               ('truncate', 'truncate public.trip_records')) t(w, q0),
  lateral (select pg_temp.try(q0) x) q;
reset role; set local role anon;
insert into r(label, ok, detail) select format('anon %s: 42501', d), x = 'ERR:42501', x
  from (values ('select', 'select count(*) from public.trip_records'),
               ('record_trip', format('select public.record_trip(%L, null, now())', pg_temp.id('cE')))) t(d, q0),
  lateral (select pg_temp.val(q0) x) q;
reset role;

-- ── the grants, exactly ──
insert into r(label, ok, detail) select 'table grants: authenticated=SELECT only, nothing for anon or PUBLIC', x = 'authenticated=SELECT', x from (
  select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') x from (
    select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'trip_records' and grantee in ('PUBLIC', 'anon', 'authenticated') group by grantee) g) q;
insert into r(label, ok, detail) select 'record_trip: EXECUTE to authenticated only', x = 'authenticated=EXECUTE', x from (
  select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '') x
    from pg_proc p, aclexplode(p.proacl) a where p.oid = 'public.record_trip(uuid,uuid,timestamptz)'::regprocedure and a.grantee <> p.proowner) q;

-- ── the result: RAISE rolls every write back ──
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'102 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
