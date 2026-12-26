-- 105_proofs.sql — set_trip_paid and the two columns (SPEC_trip_total Verify, Database), by SQL as real dev users (A and A2
-- of Harness A; C of Harness C) on fixtures of its own. One transaction that ends by RAISING its results, so every write
-- rolls back. Dev only. Run (under the house lock):
--   npx --no-install supabase db query --linked -f migrations/105_proofs.sql
-- Before 105 is applied, 105's body (between its begin; and commit;) goes at the marked line.
begin;
-- @@ 105 body here when it is not yet applied @@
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
grant select, insert on r to authenticated, anon;
grant usage, select on sequence r_n_seq to authenticated, anon;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.val(q text) returns text language plpgsql as $$
declare x text; begin execute q into x; return coalesce(x, '∅'); exception when others then return 'ERR:' || sqlstate; end $$;
grant execute on function pg_temp.val(text) to authenticated, anon;
create function pg_temp.id(k text) returns uuid language sql as $$ select id from v where k = $1 $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
create function pg_temp.pay(c text, amount text) returns text language sql as $$
  select pg_temp.val(format('select public.set_trip_paid(%L, %s)', pg_temp.id(c), amount)) $$;
grant execute on function pg_temp.pay(text, text) to authenticated, anon;
-- a record as text, read as postgres (the truth, not what RLS shows)
create function pg_temp.rec(c text) returns text language sql as $$
  select coalesce((select format('%s/%s paid=%s at=%s by=%s', cart_items, cart_total, coalesce(paid_total::text, 'null'),
                 case when paid_at is null then 'null' else 'set' end, coalesce((select label from who where uid = wrapped_by), 'null'))
            from public.trip_records where cycle_id = pg_temp.id(c)), 'none') $$;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C', count(*) = 3, string_agg(label, ',') from who;

-- ── fixtures (postgres): a home with A and A2, one open cycle with a 3.00 cart ──
insert into v values ('H', gen_random_uuid()), ('c1', gen_random_uuid());
insert into households (id, name, created_by, budget_goal) values (pg_temp.id('H'), 'FX105 Home', (select uid from who where label = 'A'), 200);
insert into household_members (household_id, user_id, role) select pg_temp.id('H'), uid, 'member' from who where label in ('A', 'A2')
  on conflict do nothing;
insert into provision_cycles (id, household_id, started_at) values (pg_temp.id('c1'), pg_temp.id('H'), now() - interval '1 hour');
insert into list_items (household_id, catalog_item_id, quantity, price_per_unit, status, cycle_id)
  select pg_temp.id('H'), id, 2, 1.50, 'bought', pg_temp.id('c1') from catalog_items where is_global and deleted_at is null order by name limit 1;

-- ── no record yet ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'no record yet: false', x = 'false', x from pg_temp.pay('c1', '185') x;
reset role;
insert into r(label, ok, detail) select 'no record yet: nothing written', x = 'none', x from pg_temp.rec('c1') x;

-- ── A wraps up; the shopper sets, corrects, clears ──
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('c1'), null, now());
insert into r(label, ok, detail) select 'A enters 185: true', x = 'true', x from pg_temp.pay('c1', '185') x;
reset role;
insert into r(label, ok, detail) select '185.00, dated', x = '1/3.00 paid=185.00 at=set by=A', x from pg_temp.rec('c1') x;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'A corrects it to 187.456: true', x = 'true', x from pg_temp.pay('c1', '187.456') x;
reset role;
insert into r(label, ok, detail) select 'kept to the cent: 187.46', x = '1/3.00 paid=187.46 at=set by=A', x from pg_temp.rec('c1') x;

-- ── refused amounts leave the last one alone ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select format('%s: 22023', a), x = 'ERR:22023', x
  from unnest(array['0', '-5', '0.004', '100000', '99999.995', '''NaN''::numeric', '''Infinity''::numeric']) a, lateral pg_temp.pay('c1', a) x;
insert into r(label, ok, detail) select format('%s: accepted', a), x = 'true', x from unnest(array['0.01', '99999.99', '187.46']) a, lateral pg_temp.pay('c1', a) x;
reset role;
insert into r(label, ok, detail) select 'after the refusals: 187.46 still there', x = '1/3.00 paid=187.46 at=set by=A', x from pg_temp.rec('c1') x;

-- ── record_trip again: the figures follow the cart, the total stays ──
update list_items set quantity = 4 where household_id = pg_temp.id('H');
select pg_temp.as_('A'); set local role authenticated;
select public.record_trip(pg_temp.id('c1'), null, now());
reset role;
insert into r(label, ok, detail) select 'record_trip run again keeps the total', x = '1/6.00 paid=187.46 at=set by=A', x from pg_temp.rec('c1') x;

-- ── other people ──
select pg_temp.as_('A2'); set local role authenticated;
insert into r(label, ok, detail) select 'A2 (a member, not the shopper): 42501', x = 'ERR:42501', x from pg_temp.pay('c1', '50') x;
insert into r(label, ok, detail) select 'A2 can''t clear it: 42501', x = 'ERR:42501', x from pg_temp.pay('c1', 'null') x;
insert into r(label, ok, detail) select 'A2 reads the row (members do)', x = '187.46', x
  from pg_temp.val(format('select paid_total from public.trip_records where cycle_id = %L', pg_temp.id('c1'))) x;
reset role; select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select 'C (not a member): 42501', x = 'ERR:42501', x from pg_temp.pay('c1', '50') x;
insert into r(label, ok, detail) select 'an unknown cycle: 42501', x = 'ERR:42501', x from pg_temp.val(format('select public.set_trip_paid(%L, 50)', gen_random_uuid())) x;
insert into r(label, ok, detail) select 'C reads nothing', x = '0', x
  from pg_temp.val(format('select count(*) from public.trip_records where cycle_id = %L', pg_temp.id('c1'))) x;
reset role;

-- ── direct writes; anon ──
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'A updating the table directly: 42501', x = 'ERR:42501', x
  from pg_temp.val(format('update public.trip_records set paid_total = 1, paid_at = now() where cycle_id = %L returning 1', pg_temp.id('c1'))) x;
reset role; set local role anon;
insert into r(label, ok, detail) select 'anon set_trip_paid: 42501', x = 'ERR:42501', x from pg_temp.pay('c1', '50') x;
insert into r(label, ok, detail) select 'anon select: 42501', x = 'ERR:42501', x from pg_temp.val('select count(*) from public.trip_records') x;
reset role;

-- ── after the trip is closed (the Home box, the next day) ──
update provision_cycles set closed_at = now() where id = pg_temp.id('c1');
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'the cycle closed: A still enters 172', x = 'true', x from pg_temp.pay('c1', '172') x;
insert into r(label, ok, detail) select 'A clears it: true', x = 'true', x from pg_temp.pay('c1', 'null') x;
reset role;
insert into r(label, ok, detail) select 'cleared: both columns null, the record kept', x = '1/6.00 paid=null at=null by=A', x from pg_temp.rec('c1') x;

-- ── the shopper's account deleted (104 clears wrapped_by): the total stays, nobody can change it ──
select pg_temp.as_('A'); set local role authenticated;
select public.set_trip_paid(pg_temp.id('c1'), 160);
reset role;
update public.trip_records set wrapped_by = null where cycle_id = pg_temp.id('c1');
select pg_temp.as_('A2'); set local role authenticated;
insert into r(label, ok, detail) select 'nobody''s record: 42501', x = 'ERR:42501', x from pg_temp.pay('c1', '50') x;
reset role;
insert into r(label, ok, detail) select 'and it keeps its total', x = '1/6.00 paid=160.00 at=set by=null', x from pg_temp.rec('c1') x;

-- ── the grants and the checks, exactly ──
insert into r(label, ok, detail) select 'table grants: authenticated=SELECT only', x = 'authenticated=SELECT', x from (
  select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') x from (
    select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'trip_records' and grantee in ('PUBLIC', 'anon', 'authenticated') group by grantee) g) q;
insert into r(label, ok, detail) select 'column grants: none beyond SELECT', x = 'SELECT', x from (
  select coalesce(string_agg(distinct privilege_type, ','), '') x from information_schema.column_privileges
   where table_schema = 'public' and table_name = 'trip_records' and grantee in ('PUBLIC', 'anon', 'authenticated')) q;
insert into r(label, ok, detail) select 'set_trip_paid: EXECUTE to authenticated only', x = 'authenticated=EXECUTE', x from (
  select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '') x
    from pg_proc p, aclexplode(p.proacl) a where p.oid = 'public.set_trip_paid(uuid,numeric)'::regprocedure and a.grantee <> p.proowner) q;
insert into r(label, ok, detail) select format('the table itself refuses %s: 23514', w), x = 'ERR:23514', x
  from (values ('0', 'paid_total = 0, paid_at = now()'), ('100,000', 'paid_total = 100000, paid_at = now()'), ('a total with no date', 'paid_total = 5, paid_at = null')) t(w, s),
  lateral pg_temp.val(format('update public.trip_records set %s where cycle_id = %L returning 1', s, pg_temp.id('c1'))) x;

-- ── the result: RAISE rolls every write back ──
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'105 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
