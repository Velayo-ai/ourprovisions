-- 099_proofs.sql — the 099 fixtures (get_place_loss; Dan 2026-12-16), by SQL with real dev users' JWT sessions (pool
-- users A, A2 of Harness A; C of Harness C). One transaction that ends by RAISING its results, so every write rolls
-- back. Dev only. Run (under the house lock): npx --no-install supabase db query --linked -f migrations/099_proofs.sql
-- Before 099 is applied, 099's body (between its begin; and commit;) goes at the marked line (the run's script splices
-- it in; this file keeps the marker).
begin;
-- @@ 099 body here when it is not yet applied @@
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
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated, anon;
-- one call's answer as text: "kind|deleted|first|me" per row, ";" between rows, "" for none
create function pg_temp.loss(id uuid) returns text language sql as $$
  select coalesce(string_agg(concat_ws('|', l.kind, l.deleted::text, coalesce(l.creator_first, '-'), coalesce(l.creator_is_me::text, '-')), ';'), '')
    from public.get_place_loss(id) l $$;
grant execute on function pg_temp.loss(uuid) to authenticated, anon;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C', count(*) = 3, string_agg(label, ',') from who;

-- ── E1: a household event hosted by H, made by A2 (A aboard through the host, no member row of the event) ──
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into v select 'E1', create_event('FX099 Party', current_date + 5, current_date + 6, (select val::uuid from v where k = 'H'))::text;
reset role; select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'E1 live, A (via the host): event, not deleted, no name', x = 'event|false|-|-', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E1')) x) q;
insert into r(label, ok, detail) select 'A on its own home H: home, not deleted', x = 'home|false|-|-', x
  from (select pg_temp.loss((select val::uuid from v where k = 'H')) x) q;
reset role; select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select 'E1 live, C (never aboard): no row', x = '', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E1')) x) q;
reset role; set local role anon;
insert into r(label, ok, detail) select 'anon: EXECUTE refused (42501)', x = '42501', x
  from (select pg_temp.try(format('select * from public.get_place_loss(%L)', (select val from v where k = 'E1'))) x) q;

-- A2 (its creator) deletes E1
reset role; select pg_temp.as_('A2'); set local role authenticated;
select delete_household((select val::uuid from v where k = 'E1'));
reset role; select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'E1 deleted, A (via the host): deleted by Harness (not me)', x = 'event|true|Harness|false', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E1')) x) q;
insert into r(label, ok, detail) select 'E1 deleted, A: the row itself no longer reads (RLS)', not exists (select 1 from households where id = (select val::uuid from v where k = 'E1')), '';
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into r(label, ok, detail) select 'E1 deleted, A2 (the creator): deleted, me', x = 'event|true|Harness|true', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E1')) x) q;
reset role; select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select 'E1 deleted, C (never aboard): still no row', x = '', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E1')) x) q;

-- ── E2: a standalone event by A2, A a guest (a member row), then removed, then the event deleted ──
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into v select 'E2', create_event('FX099 Guest', current_date + 5, current_date + 6, null)::text;
reset role;
insert into household_members (household_id, user_id, role) select (select val::uuid from v where k = 'E2'), (select uid from who where label = 'A'), 'member';
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'E2, A a guest: event, not deleted', x = 'event|false|-|-', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E2')) x) q;
reset role;
update household_members set deleted_at = now() where household_id = (select val::uuid from v where k = 'E2') and user_id = (select uid from who where label = 'A');
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'E2, A removed: not deleted (access lost)', x = 'event|false|-|-', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E2')) x) q;
reset role; select pg_temp.as_('A2'); set local role authenticated;
select delete_household((select val::uuid from v where k = 'E2'));
reset role; select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'E2 deleted, A (a former guest): deleted by Harness', x = 'event|true|Harness|false', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E2')) x) q;

-- ── E3: hosted by H, then detached (host cleared, as set_event_host writes it): A answers nothing — access lost ──
reset role; select pg_temp.as_('A2'); set local role authenticated;
insert into v select 'E3', create_event('FX099 Detach', current_date + 5, current_date + 6, (select val::uuid from v where k = 'H'))::text;
reset role;
update households set host_household_id = null where id = (select val::uuid from v where k = 'E3');
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select 'E3 detached, A (was via the host): no row (access lost, not deleted)', x = '', x
  from (select pg_temp.loss((select val::uuid from v where k = 'E3')) x) q;

-- ── the result: RAISE rolls every write back ──
reset role;
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'099 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
