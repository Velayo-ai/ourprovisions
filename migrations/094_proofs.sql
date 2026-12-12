-- 094_proofs.sql — the 094 fixtures (prompt 46f03fb Part A), by SQL with real dev users' JWT sessions (pool users A,
-- A2 of Harness A; B of Harness B; C of Harness C). One transaction that ends by RAISING its results, so every write
-- rolls back. Dev only. Run (under the house lock): supabase db query --remote --yes -f migrations/094_proofs.sql
-- Before 094 is applied, paste 094's body (between its begin; and commit;) at the marked line.
-- The --@@P1@@ / --@@P2@@ pair picks rows to print in full (the CLI cuts an error message at ~1 KB).
-- Result on 2026-12-06, 094 not yet applied (its body inline): 35/35 pass; the home-only trip snapshot is identical
-- with and without 094: {"item": {"qty": 2, "status": "bought", "deleted": true, "on_trip": true, "deleted_via":
-- "wrap_up", "in_trip_cycle": true}, "cycle": {"closed": true, "item_count": 0, "sessions_count": 3}, "events":
-- ["checked"], "list_rows_open": 0, "session_is_home": true, "open_cycles_after": 0}
-- 094 fixtures (dev only). One transaction that ends in a RAISE carrying the results: nothing can be kept.
-- Real JWT sessions: request.jwt.claims {sub: <the pool user's clerk id>} + role authenticated.
begin;
-- @@ 094 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text, email text);
insert into who select 'A',  u.id, u.clerk_id, u.email from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id, u.email from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'B',  u.id, u.clerk_id, u.email from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'c5efe7a7-35ed-4422-9cb1-e08118bdea34' and hm.deleted_at is null limit 1;
insert into who select 'C',  u.id, u.clerk_id, u.email from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, val text);
insert into v values ('H', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55'),
  ('g1', (select id::text from catalog_items where is_global and deleted_at is null order by name limit 1)),
  ('g2', (select id::text from catalog_items where is_global and deleted_at is null order by name offset 1 limit 1)),
  ('g3', (select id::text from catalog_items where is_global and deleted_at is null order by name offset 2 limit 1));
grant select on who to authenticated;
grant select, insert, update on r, v to authenticated;
grant usage, select on sequence r_n_seq to authenticated;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
insert into r(label, ok, detail) select 'setup: pool users A, A2, B, C found', count(*) = 4, string_agg(label, ',') from who;

-- ── a home-only trip, as the client makes it (Harness A, user A): add, start a trip, check off, Wrap up ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare
  h uuid := (select val::uuid from v where k = 'H');
  g uuid := (select val::uuid from v where k = 'g3');
  me uuid := (select uid from who where label = 'A');
  s uuid; it uuid; cyc uuid; snap jsonb;
begin
  it := insert_list_item(h, g, 2, 'pending', me, null, null);
  select cycle_id into cyc from list_items where id = it;
  insert into shopping_sessions (household_id, user_id, cycle_id) values (h, me, cyc) returning id into s;
  update list_items set status = 'bought', session_id = s, checked_by = me, status_changed_at = now() where id = it;
  insert into list_item_events (household_id, list_item_id, catalog_item_id, user_id, session_id, cycle_id, event_type)
    values (h, it, g, me, s, cyc, 'checked');
  perform archive_trip_items(h, '{}'::uuid[]);
  perform close_cycle(cyc, '{}'::uuid[]);
  update shopping_sessions set ended_at = now() where id = s;
  snap := jsonb_build_object(
    'item', (select jsonb_build_object('status', status, 'qty', quantity, 'deleted', deleted_at is not null, 'deleted_via', deleted_via,
                                       'on_trip', session_id = s, 'in_trip_cycle', cycle_id = cyc) from list_items where id = it),
    'events', (select jsonb_agg(event_type order by event_type) from list_item_events where list_item_id = it and session_id = s),
    'session_is_home', (select household_id = h from shopping_sessions where id = s),
    'cycle', (select jsonb_build_object('closed', closed_at is not null, 'item_count', item_count, 'sessions_count', sessions_count) from provision_cycles where id = cyc),
    'open_cycles_after', (select count(*) from provision_cycles where household_id = h and closed_at is null and deleted_at is null),
    'list_rows_open', (select count(*) from list_items where household_id = h and deleted_at is null and status in ('pending','bought')));
  insert into r(label, ok, detail) values ('home-only trip: snapshot', true, snap::text);
end $$;

-- ── household event e1 hosted by Harness A, created by A ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare h uuid := (select val::uuid from v where k = 'H'); e uuid; n int;
begin
  e := create_event('FX Thanksgiving', current_date + 30, current_date + 32, h, '{}'::jsonb);
  insert into v values ('e1', e::text);
  select count(*) into n from household_members where household_id = e;
  insert into r(label, ok, detail) values ('create_event with a host: an event hosted by Harness A, no member rows of its own',
    (select kind = 'event' and host_household_id = h from households where id = e) and n = 0, 'member rows ' || n);
  insert into r(label, ok, detail) values ('creator A reaches it through the host (is_member_of)', is_member_of(e), null);
  -- host rows for the guest's zeros (a global item on the list, a custom item, a meal, a staple)
  perform insert_list_item(h, (select val::uuid from v where k = 'g1'), 1, 'pending', (select uid from who where label = 'A'), null, null);
  perform insert_custom_catalog_item('FX host custom', 'Pantry', h, (select uid from who where label = 'A'));
  insert into meals (household_id, name, created_by) values (h, 'FX host meal', (select uid from who where label = 'A'));
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'A'), 'FXG' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('code_guest', (select code from household_invites where household_id = e order by created_at desc limit 1));
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'A'), 'FXH' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('code_host', (select code from household_invites where household_id = e and code like 'FXH%' limit 1));
end $$;

-- ── A2 (a host member, never invited) ──
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$
declare e uuid := (select val::uuid from v where k = 'e1'); res json; n int;
begin
  insert into r(label, ok, detail) values ('truth: member of H, not of E → ✅ (A2, no invite)', is_member_of(e), null);
  insert into r(label, ok, detail) values ('get_my_households: A2 gets e1 as via_host',
    exists (select 1 from get_my_households() where household_id = e and role = 'via_host' and kind = 'event'),
    (select string_agg(name || ':' || role, ', ') from get_my_households()));
  insert into r(label, ok, detail) values ('profiles to a host member: host members in full (email, clerk id)',
    exists (select 1 from get_household_member_profiles(e) p where p.via_host and p.email like '%@%' and p.clerk_id is not null and p.place_name = 'Harness A'), null);
  -- invites: a host member's tap is a no-op (join_household, then bootstrap)
  res := join_household((select val from v where k = 'code_host'));
  select count(*) into n from household_members where household_id = e and user_id = (select uid from who where label = 'A2');
  insert into r(label, ok, detail) values ('join_household: a host member''s tap is a no-op (no guest row, the code not used)',
    (res->>'household_id')::uuid = e and n = 0 and (select accepted_at is null from household_invites where code = (select val from v where k = 'code_host')), res::text || ' rows ' || n);
  res := bootstrap_new_user((select email from who where label = 'A2'), (select val from v where k = 'code_host'), null, null);
  select count(*) into n from household_members where household_id = e and user_id = (select uid from who where label = 'A2');
  insert into r(label, ok, detail) values ('bootstrap_new_user: the same tap is a no-op (joined_via_invite false, no row, the code not used)',
    (res->>'household_id')::uuid = e and (res->>'joined_via_invite')::boolean = false and n = 0
      and (select accepted_at is null from household_invites where code = (select val from v where k = 'code_host')), (res::jsonb - 'referral_code')::text);
end $$;

-- ── C, a guest (joins e1 by invite; a member of Harness C, not of Harness A) ──
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$
declare e uuid := (select val::uuid from v where k = 'e1'); h uuid := (select val::uuid from v where k = 'H');
  res json; z jsonb; prof jsonb; ok boolean;
begin
  res := join_household((select val from v where k = 'code_guest'));
  insert into r(label, ok, detail) values ('guest C joins e1 by invite', (res->>'household_id')::uuid = e, null);
  insert into r(label, ok, detail) values ('truth: member of E, not of H → E ✅, H ❌', is_member_of(e) and not is_member_of(h), null);
  z := jsonb_build_object(
    'list_items', (select count(*) from list_items where household_id = h),
    'catalog_items', (select count(*) from catalog_items where household_id = h),
    'meals', (select count(*) from meals where household_id = h),
    'household_staples', (select count(*) from household_staples where household_id = h),
    'contributors', (select count(*) from list_item_contributors c join list_items li on li.id = c.list_item_id where li.household_id = h),
    'household_row', (select count(*) from households where id = h),
    'invites', (select count(*) from household_invites where household_id = h));
  insert into r(label, ok, detail) values ('guest: 0 rows of the host (list, catalog, meals, staples, contributors, the household, invites)',
    (select bool_and(value::int = 0) from jsonb_each_text(z)), z::text);
  begin
    perform get_list_items_for_household(h);
    insert into r(label, ok, detail) values ('guest: the host''s list RPC refuses', false, 'answered');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('guest: the host''s list RPC refuses', true, sqlerrm);
  end;
  select jsonb_agg(to_jsonb(p)) into prof from get_household_member_profiles(e) p;
  ok := (select bool_and(x->>'email' is null and x->>'clerk_id' is null and x->>'full_name' !~ ' ' and x->>'place_name' = 'Harness A')
           from jsonb_array_elements(prof) x where (x->>'via_host')::boolean)
    and (select count(*) from jsonb_array_elements(prof) x where (x->>'via_host')::boolean) = 2
    and not exists (select 1 from jsonb_array_elements(prof) x where x::text ~ '@' and coalesce(x->>'user_id', '') <> (select uid::text from who where label = 'C'));
  insert into r(label, ok, detail) values ('E17: the guest sees host members as first name + place only; no email in the response but the guest''s own',
    ok, (select jsonb_agg(jsonb_build_object('via_host', x->'via_host', 'name', x->'full_name', 'place', x->'place_name', 'email', case when x->>'email' is null then null else 'present' end, 'clerk', case when x->>'clerk_id' is null then null else 'present' end)) from jsonb_array_elements(prof) x)::text);
  begin
    perform * from get_list_items_for_households(array[e, h]);
    insert into r(label, ok, detail) values ('combined list RPC refuses an id the caller can''t reach (guest: [e1, Harness A])', false, 'answered');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('combined list RPC refuses an id the caller can''t reach (guest: [e1, Harness A])', true, sqlerrm);
  end;
  insert into r(label, ok, detail) values ('get_my_households: the guest gets e1 directly, never Harness A',
    exists (select 1 from get_my_households() where household_id = e and role = 'member') and not exists (select 1 from get_my_households() where household_id = h), null);
end $$;

-- ── B, a member of neither; makes a standalone event ──
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$
declare e uuid := (select val::uuid from v where k = 'e1'); h uuid := (select val::uuid from v where k = 'H'); s uuid;
begin
  insert into r(label, ok, detail) values ('truth: member of neither → ❌', not is_member_of(e), null);
  begin
    perform get_household_member_profiles(e);
    insert into r(label, ok, detail) values ('profiles refuse a non-member', false, 'answered');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('profiles refuse a non-member', true, sqlerrm);
  end;
  begin
    perform create_event('FX not mine', current_date + 5, current_date + 6, h, '{}'::jsonb);
    insert into r(label, ok, detail) values ('create_event refuses a host the caller isn''t a member of', false, 'created');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('create_event refuses a host the caller isn''t a member of', true, sqlerrm);
  end;
  s := create_event('FX Bachelorette', current_date + 40, current_date + 42, null, '{}'::jsonb);
  insert into v values ('sB', s::text);
  insert into r(label, ok, detail) values ('truth: standalone, member of E → ✅ (B, its creator)', is_member_of(s), null);
  begin
    perform set_event_host(s, h);
    insert into r(label, ok, detail) values ('set_event_host refuses a host the caller isn''t a member of', false, 'set');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('set_event_host refuses a host the caller isn''t a member of', true, sqlerrm);
  end;
end $$;

-- ── A: refusals, a standalone event s2, attach / detach (E19) ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare e uuid := (select val::uuid from v where k = 'e1'); h uuid := (select val::uuid from v where k = 'H'); s uuid;
begin
  insert into r(label, ok, detail) values ('truth: standalone, member of neither → ❌ (A on B''s event)', not is_member_of((select val::uuid from v where k = 'sB')), null);
  begin
    perform create_event('FX hosted by an event', current_date + 5, current_date + 6, e, '{}'::jsonb);
    insert into r(label, ok, detail) values ('create_event refuses an event as a host', false, 'created');
  exception when invalid_parameter_value then
    insert into r(label, ok, detail) values ('create_event refuses an event as a host', true, sqlerrm);
  end;
  begin
    perform set_event_host((select val::uuid from v where k = 'sB'), h);
    insert into r(label, ok, detail) values ('set_event_host refuses a caller who isn''t a member of the event', false, 'set');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('set_event_host refuses a caller who isn''t a member of the event', true, sqlerrm);
  end;
  s := create_event('FX Thanksgiving 2027', current_date + 50, current_date + 51, null, '{}'::jsonb);
  insert into v values ('s2', s::text);
  begin
    perform set_event_host(s, e);
    insert into r(label, ok, detail) values ('set_event_host refuses an event as a host', false, 'set');
  exception when invalid_parameter_value then
    insert into r(label, ok, detail) values ('set_event_host refuses an event as a host', true, sqlerrm);
  end;
  perform set_event_host(s, h);
  insert into r(label, ok, detail) values ('set_event_host attaches Harness A to s2', (select host_household_id = h from households where id = s), null);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (s, (select uid from who where label = 'A'), 'FXS' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('code_s2', (select code from household_invites where household_id = s order by created_at desc limit 1));
end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare s uuid := (select val::uuid from v where k = 's2');
begin insert into r(label, ok, detail) values ('attach: A2 (host member) is aboard s2 with no invite', is_member_of(s), null); end $$;
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare s uuid := (select val::uuid from v where k = 's2');
begin perform set_event_host(s, null);
  insert into r(label, ok, detail) values ('set_event_host detaches (p_host null)', (select host_household_id is null from households where id = s), null); end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare s uuid := (select val::uuid from v where k = 's2'); res json;
begin
  insert into r(label, ok, detail) values ('detach: A2 is no longer aboard s2', not is_member_of(s), null);
  res := join_household((select val from v where k = 'code_s2'));   -- A2 invited as a guest while detached
end $$;
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ begin perform set_event_host((select val::uuid from v where k = 's2'), (select val::uuid from v where k = 'H'));
             perform set_event_host((select val::uuid from v where k = 's2'), null); end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare s uuid := (select val::uuid from v where k = 's2');
begin insert into r(label, ok, detail) values ('detach: a host member also invited as a guest stays aboard', is_member_of(s), null); end $$;

-- ── a combined trip from the host's All (A): one session in the host; each list's own cycle closed ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare h uuid := (select val::uuid from v where k = 'H'); e uuid := (select val::uuid from v where k = 'e1');
  me uuid := (select uid from who where label = 'A'); ih uuid; ie uuid; ch uuid; ce uuid; s uuid; rows_by jsonb; d jsonb;
begin
  ih := insert_list_item(h, (select val::uuid from v where k = 'g2'), 1, 'pending', me, null, null);
  ie := insert_list_item(e, (select val::uuid from v where k = 'g2'), 3, 'pending', me, null, null);
  select cycle_id into ch from list_items where id = ih;
  select cycle_id into ce from list_items where id = ie;
  select jsonb_object_agg(hid, n) into rows_by from (select household_id::text hid, count(*) n from get_list_items_for_households(array[h, e]) group by household_id) q;
  insert into r(label, ok, detail) values ('combined list RPC (host member): one call, rows tagged with each list''s household',
    (rows_by->>h::text)::int >= 1 and (rows_by->>e::text)::int = 1, rows_by::text);
  insert into shopping_sessions (household_id, user_id, cycle_id) values (h, me, ch) returning id into s;
  update list_items set status = 'bought', session_id = s, checked_by = me, status_changed_at = now() where id in (ih, ie);
  insert into list_item_events (household_id, list_item_id, catalog_item_id, user_id, session_id, cycle_id, event_type) values
    (h, ih, (select val::uuid from v where k = 'g2'), me, s, ch, 'checked'),
    (e, ie, (select val::uuid from v where k = 'g2'), me, s, ce, 'checked');
  perform archive_trip_items(h, '{}'::uuid[]); perform archive_trip_items(e, '{}'::uuid[]);
  perform close_cycle(ch, '{}'::uuid[]); perform close_cycle(ce, '{}'::uuid[]);
  d := jsonb_build_object(
    'sessions_on_trip', (select count(*) from shopping_sessions where id = s),
    'event_sessions', (select count(*) from shopping_sessions where household_id = e),
    'event_item_on_host_session', (select session_id = s and household_id = e from list_items where id = ie),
    'event_check_event', (select household_id = e and session_id = s and cycle_id = ce from list_item_events where list_item_id = ie and event_type = 'checked'),
    'host_cycle_closed', (select closed_at is not null from provision_cycles where id = ch),
    'event_cycle_closed', (select closed_at is not null from provision_cycles where id = ce));
  insert into r(label, ok, detail) values ('combined trip: one session (the host''s); the event check-off carries the host session_id; Wrap up closes both cycles',
    (d->>'sessions_on_trip')::int = 1 and (d->>'event_sessions')::int = 0 and (d->>'event_item_on_host_session')::boolean
      and (d->>'event_check_event')::boolean and (d->>'host_cycle_closed')::boolean and (d->>'event_cycle_closed')::boolean, d::text);
end $$;

-- ── leaving the host loses the event; a soft-deleted event is nobody's ──
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'e1'); h uuid := (select val::uuid from v where k = 'H'); res json;
begin
  res := leave_household(h);
  insert into r(label, ok, detail) values ('truth: left H → ❌ (A2 after leave_household, and gone from get_my_households)',
    not is_member_of(e) and not exists (select 1 from get_my_households() where household_id = e), res::text);
end $$;
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'e1');
begin perform delete_household(e); insert into r(label, ok, detail) values ('truth: E soft-deleted → ❌ (A, the host member)', not is_member_of(e), null); end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ declare e uuid := (select val::uuid from v where k = 'e1');
begin insert into r(label, ok, detail) values ('truth: E soft-deleted → ❌ (C, the guest)', not is_member_of(e), null); end $$;


reset role;
do $$ begin raise exception 'FXRESULTS %/% pass · fails: % · picked: %',
  (select count(*) filter (where ok) from r), (select count(*) from r),
  coalesce((select string_agg(n || ' ' || left(label, 60) || ' | ' || left(coalesce(detail, ''), 160), ' ;; ' order by n) from r where not ok), 'none'),
  coalesce((select string_agg(n || ' ' || left(coalesce(detail, ''), 700), ' ;; ' order by n) from r where n between 1 and 0), '-'); end $$;
