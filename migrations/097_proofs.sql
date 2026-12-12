-- 097_proofs.sql — the 097 fixtures (prompt d02c541 Part 2), by SQL with real dev users' JWT sessions (pool users A,
-- A2 of Harness A; B of Harness B; C of Harness C; D of Harness D). One transaction that ends by RAISING its results,
-- so every write rolls back. Dev only. Run (under the house lock): supabase db query --remote --yes -f migrations/097_proofs.sql
-- Before 097 is applied, paste 097's body (between its begin; and commit;) at the marked line.
-- Result on 2026-12-06: with 097's body inline (not yet applied) 15/15; after applying 097 on dev, 15/15.
begin;
-- @@ 097 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text, full_name text);
insert into who select 'A',  u.id, u.clerk_id, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'B',  u.id, u.clerk_id, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'c5efe7a7-35ed-4422-9cb1-e08118bdea34' and hm.deleted_at is null limit 1;
insert into who select 'C',  u.id, u.clerk_id, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
insert into who select 'D',  u.id, u.clerk_id, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '83258dab-6875-4c83-bb17-2a78c345a6c0' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, val text);
insert into v values ('H', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55'),
  ('g1', (select id::text from catalog_items where is_global and deleted_at is null order by name offset 20 limit 1)),
  ('g2', (select id::text from catalog_items where is_global and deleted_at is null order by name offset 21 limit 1));
grant select on who to authenticated;
grant select, insert, update on r, v to authenticated;
grant usage, select on sequence r_n_seq to authenticated;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated;
insert into r(label, ok, detail) select 'setup: pool users A, A2, B, C, D found', count(*) = 5, string_agg(label, ',') from who;

-- ── B makes a standalone event; C joins and adds an item; the counts and names follow ──
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$
declare e uuid;
begin
  e := create_event('FX Golf', current_date + 40, current_date + 41, null, '{}'::jsonb);
  insert into v values ('e', e::text);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'B'), 'FXJ' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('code', (select code from household_invites where household_id = e and code like 'FXJ%' limit 1));
  insert into r(label, ok, detail) values ('member_count (B): the new event has 1 aboard', (select member_count from get_my_households() where household_id = e) = 1, null);
  insert into r(label, ok, detail) values ('member_count (B): Harness B as it stands (its live members)',
    (select member_count from get_my_households() where household_id = 'c5efe7a7-35ed-4422-9cb1-e08118bdea34')
      = (select count(*) from household_members where household_id = 'c5efe7a7-35ed-4422-9cb1-e08118bdea34' and deleted_at is null), null);
end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'e');
begin
  perform join_household((select val from v where k = 'code'));
  perform adjust_list_item_quantity(e, (select val::uuid from v where k = 'g1'), 1);
end $$;
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'e'); j jsonb;
begin
  insert into r(label, ok, detail) values ('member_count (B): C joined → 2 aboard', (select member_count from get_my_households() where household_id = e) = 2, null);
  select jsonb_agg(jsonb_build_object('who', coalesce((select label from who where uid = n.user_id), '?'), 'first', n.first_name)) into j from get_contributor_names(e) n;
  insert into r(label, ok, detail) values ('get_contributor_names (B): C, first name only (no space, no @)',
    exists (select 1 from jsonb_array_elements(j) x where x->>'who' = 'C' and x->>'first' = split_part((select full_name from who where label = 'C'), ' ', 1))
      and not exists (select 1 from jsonb_array_elements(j) x where coalesce(x->>'first', '') ~ '[ @]'), coalesce(j::text, 'null'));
end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ begin perform leave_household((select val::uuid from v where k = 'e')); end $$;
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'e');
begin
  insert into r(label, ok, detail) values ('member_count (B): C left → 1 aboard', (select member_count from get_my_households() where household_id = e) = 1, null);
  insert into r(label, ok, detail) values ('get_contributor_names (B): C, who left, is still named (first name)',
    exists (select 1 from get_contributor_names(e) n where n.user_id = (select uid from who where label = 'C') and n.first_name = split_part((select full_name from who where label = 'C'), ' ', 1)), null);
  insert into r(label, ok, detail) values ('get_household_member_profiles (B): C is no longer a member row',
    not exists (select 1 from get_household_member_profiles(e) p where p.user_id = (select uid from who where label = 'C')), null);
end $$;
-- a non-member and the one who left are refused
reset role; select pg_temp.as_('D'); set local role authenticated;
do $$ begin insert into r(label, ok, detail) values ('get_contributor_names: a non-member (D) is refused (42501)',
  pg_temp.try(format('select * from get_contributor_names(%L)', (select val from v where k = 'e'))) = '42501', null); end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ begin insert into r(label, ok, detail) values ('get_contributor_names: C, after leaving, is refused (42501)',
  pg_temp.try(format('select * from get_contributor_names(%L)', (select val from v where k = 'e'))) = '42501', null); end $$;

-- ── a household event: member_count = the host's live members + guests ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare h uuid := (select val::uuid from v where k = 'H'); e uuid; nh int;
begin
  e := create_event('FX Feast', current_date + 30, current_date + 31, h, '{}'::jsonb);
  insert into v values ('eH', e::text);
  nh := (select member_count from get_my_households() where household_id = h);
  insert into r(label, ok, detail) values ('member_count (A): a household event counts the host''s members (no rows of its own)',
    (select member_count from get_my_households() where household_id = e) = nh and nh >= 2, nh::text);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'A'), 'FXK' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('codeH', (select code from household_invites where household_id = e and code like 'FXK%' limit 1));
  insert into v values ('nh', nh::text);
  perform adjust_list_item_quantity(e, (select val::uuid from v where k = 'g2'), 1);
end $$;
reset role; select pg_temp.as_('D'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'eH');
begin
  perform join_household((select val from v where k = 'codeH'));
  insert into r(label, ok, detail) values ('member_count (D, a guest): host members + the guest',
    (select member_count from get_my_households() where household_id = e) = (select val::int from v where k = 'nh') + 1, null);
  insert into r(label, ok, detail) values ('get_contributor_names (D, a guest): A by first name only — never more than 095 shows a guest',
    exists (select 1 from get_contributor_names(e) n where n.user_id = (select uid from who where label = 'A') and n.first_name = 'Harness')
      and not exists (select 1 from get_contributor_names(e) n where coalesce(n.first_name, '') ~ '[ @]'), null);
end $$;

reset role;
insert into r(label, ok, detail) values ('ACL get_contributor_names = postgres, authenticated',
  (select proacl::text from pg_proc where proname = 'get_contributor_names') = '{postgres=X/postgres,authenticated=X/postgres}',
  (select proacl::text from pg_proc where proname = 'get_contributor_names'));
insert into r(label, ok, detail) values ('ACL get_my_households = postgres, authenticated, service_role',
  (select proacl::text from pg_proc where proname = 'get_my_households') = '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}',
  (select proacl::text from pg_proc where proname = 'get_my_households'));

do $$ begin raise exception 'FXRESULTS %/% pass · fails: %',
  (select count(*) filter (where ok) from r), (select count(*) from r),
  coalesce((select string_agg(n || ' ' || left(label, 70) || ' | ' || left(coalesce(detail, ''), 200), ' ;; ' order by n) from r where not ok), 'none'); end $$;
