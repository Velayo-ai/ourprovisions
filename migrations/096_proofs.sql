-- 096_proofs.sql — the 096 fixtures (prompt d02c541 Part 1, E22), by SQL with real dev users' JWT sessions (pool users
-- A, A2 of Harness A; B of Harness B; C of Harness C). One transaction that ends by RAISING its results, so every
-- write rolls back. Dev only. Run (under the house lock): supabase db query --remote --yes -f migrations/096_proofs.sql
-- Before 096 is applied, paste 096's body (between its begin; and commit;) at the marked line.
-- Result on 2026-12-06: with 096's body inline (not yet applied) 19/19; after applying 096 on dev, 19/19.
begin;
-- @@ 096 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text);
insert into who select 'A',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'B',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'c5efe7a7-35ed-4422-9cb1-e08118bdea34' and hm.deleted_at is null limit 1;
insert into who select 'C',  u.id, u.clerk_id from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, val text);
insert into v values ('H', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55'),
  ('g1', (select id::text from catalog_items where is_global and deleted_at is null order by name limit 1));
grant select on who to authenticated;
grant select, insert, update on r, v to authenticated;
grant usage, select on sequence r_n_seq to authenticated;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
-- try(sql): '' when it ran, else the SQLSTATE
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated;
insert into r(label, ok, detail) select 'setup: pool users A, A2, B, C found', count(*) = 4, string_agg(label, ',') from who;
insert into r(label, ok, detail) values ('column: households.combined_view text not null default auto, checked',
  (select data_type = 'text' and is_nullable = 'NO' and column_default like '''auto''%' from information_schema.columns
     where table_schema = 'public' and table_name = 'households' and column_name = 'combined_view')
  and exists (select 1 from pg_constraint where conname = 'households_combined_view_valid'), null);
insert into r(label, ok, detail) values ('every existing row is auto', not exists (select 1 from households where combined_view <> 'auto'), null);

-- ── A makes a household event (host Harness A); C joins it as a guest; B makes a standalone one ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare h uuid := (select val::uuid from v where k = 'H'); e uuid; gm record;
begin
  e := create_event('FX Christmas Eve', current_date + 30, current_date + 30, h, '{}'::jsonb);
  insert into v values ('eH', e::text);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'A'), 'FXC' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('code', (select code from household_invites where household_id = e and code like 'FXC%' limit 1));
  select * into gm from get_my_households() where household_id = e;
  insert into r(label, ok, detail) values ('get_my_households (A): the new event, auto, no items', gm.combined_view = 'auto' and gm.has_items = false, row_to_json(gm)::text);
  insert into r(label, ok, detail) values ('get_my_households (A): the home reads auto / false',
    (select combined_view = 'auto' and has_items = false from get_my_households() where household_id = h), null);
  perform insert_list_item(e, (select val::uuid from v where k = 'g1'), 1, 'pending', (select uid from who where label = 'A'), null, null);
  insert into r(label, ok, detail) values ('get_my_households (A): an item on the event''s list → has_items',
    (select has_items from get_my_households() where household_id = e), null);
  perform set_event_combined_view(e, 'always');
  insert into r(label, ok, detail) values ('A (host member, the creator) sets always',
    (select combined_view from households where id = e) = 'always' and (select combined_view from get_my_households() where household_id = e) = 'always', null);
  insert into r(label, ok, detail) values ('A: a bad value is refused (22023)', pg_temp.try(format('select set_event_combined_view(%L, %L)', e, 'sometimes')) = '22023', null);
  insert into r(label, ok, detail) values ('A: a direct PATCH of combined_view is refused by the lock (42501)',
    pg_temp.try(format('update households set combined_view = %L where id = %L', 'never', e)) = '42501', null);
  insert into r(label, ok, detail) values ('A: the home''s own combined_view can''t be PATCHed either (42501)',
    pg_temp.try(format('update households set combined_view = %L where id = %L', 'never', h)) = '42501', null);
  insert into r(label, ok, detail) values ('A: a home is not a household event (22023)', pg_temp.try(format('select set_event_combined_view(%L, %L)', h, 'never')) = '22023', null);
end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'eH');
begin
  perform set_event_combined_view(e, 'never');
  insert into r(label, ok, detail) values ('A2 (a host member, never invited) sets never; A2 reads it', (select combined_view from get_my_households() where household_id = e) = 'never', null);
end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'eH');
begin
  perform join_household((select val from v where k = 'code'));
  insert into r(label, ok, detail) values ('guest C (joined by invite) is refused (42501)', pg_temp.try(format('select set_event_combined_view(%L, %L)', e, 'auto')) = '42501', null);
end $$;
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'eH'); s uuid;
begin
  insert into r(label, ok, detail) values ('B (a member of neither) is refused (42501)', pg_temp.try(format('select set_event_combined_view(%L, %L)', e, 'auto')) = '42501', null);
  s := create_event('FX standalone', current_date + 30, current_date + 30, null, '{}'::jsonb);
  insert into r(label, ok, detail) values ('B: a standalone event has no host setting (22023)', pg_temp.try(format('select set_event_combined_view(%L, %L)', s, 'always')) = '22023', null);
end $$;
reset role;
insert into r(label, ok, detail) values ('the value after the refusals is A2''s never', (select combined_view from households where id = (select val::uuid from v where k = 'eH')) = 'never', null);
insert into r(label, ok, detail) values ('ACL set_event_combined_view = postgres, authenticated',
  (select proacl::text from pg_proc where proname = 'set_event_combined_view') = '{postgres=X/postgres,authenticated=X/postgres}',
  (select proacl::text from pg_proc where proname = 'set_event_combined_view'));
insert into r(label, ok, detail) values ('ACL get_my_households = postgres, authenticated, service_role',
  (select proacl::text from pg_proc where proname = 'get_my_households') = '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}',
  (select proacl::text from pg_proc where proname = 'get_my_households'));
insert into r(label, ok, detail) values ('the lock trigger is still attached', exists (select 1 from pg_trigger where tgname = 'trg_households_lock_event_columns' and not tgisinternal), null);

do $$ begin raise exception 'FXRESULTS %/% pass · fails: %',
  (select count(*) filter (where ok) from r), (select count(*) from r),
  coalesce((select string_agg(n || ' ' || left(label, 70) || ' | ' || left(coalesce(detail, ''), 200), ' ;; ' order by n) from r where not ok), 'none'); end $$;
