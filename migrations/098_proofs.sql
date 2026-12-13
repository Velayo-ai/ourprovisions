-- 098_proofs.sql — the 098 fixtures (SPEC_swipe_remove_undo A1; prompt 84072bd), by SQL with real dev users' JWT
-- sessions (pool users A, A2 of Harness A; C of Harness C). One transaction that ends by RAISING its results, so every
-- write rolls back. Dev only. Run (under the house lock): npx --no-install supabase db query --linked -f migrations/098_proofs.sql
-- Before 098 is applied, 098's body (between its begin; and commit;) goes at the marked line (tools: the run's script
-- splices it in; this file keeps the marker).
-- Result on 2026-12-13: with 098's body inline (not yet applied) 20/20 (through the MCP connection; the CLI is down).
begin;
-- @@ 098 body here when it is not yet applied @@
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
insert into v select 'g' || row_number() over (order by name), id::text from (
  select id, name from catalog_items c
   where is_global and deleted_at is null
     and not exists (select 1 from list_items li where li.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and li.catalog_item_id = c.id
                       and li.deleted_at is null)   -- no live row (a removed one is revived: a clean start)
   order by name offset 30 limit 8) x;
grant select on who to authenticated;
grant select, insert, update on r, v to authenticated;
grant usage, select on sequence r_n_seq to authenticated;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated;
insert into r(label, ok, detail) select 'setup: pool users A, A2, C and 8 free items', count(*) = 3 and (select count(*) from v where k like 'g%') = 8,
  string_agg(label, ',') from who;

-- ── A adds rows g1..g6 (live, qty 3) ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare h uuid := (select val::uuid from v where k = 'H'); i int; id uuid;
begin
  for i in 1..6 loop
    id := insert_list_item(h, (select val::uuid from v where k = 'g' || i), 3, 'pending', null);
    insert into v values ('li' || i, id::text);
  end loop;
end $$;

-- ── as the owner: picks and meal links, as land_ask_picks / add_meal_to_list leave them ──
reset role;
do $$ declare h uuid := (select val::uuid from v where k = 'H'); m1 uuid; m2 uuid;
begin
  insert into meals (household_id, name) values (h, 'FX098 Pancakes') returning id into m1;
  insert into meals (household_id, name) values (h, 'FX098 Gone') returning id into m2;
  insert into v values ('m1', m1::text), ('m2', m2::text);
  update list_items set picked_by_labels = '{Kid}' where id in (select val::uuid from v where k in ('li1', 'li5', 'li6'));
  -- li1's check stamp from an hour before the remove (088's trigger doesn't fire: no status change, no revive)
  update list_items set status_changed_at = now() - interval '1 hour' where id = (select val::uuid from v where k = 'li1');
  insert into list_item_meals (list_item_id, meal_id, quantity_contributed, add_count)
    select val::uuid, m1, 2, 1 from v where k in ('li1', 'li5');
  insert into list_item_meals (list_item_id, meal_id, quantity_contributed, add_count)
    select val::uuid, m2, 1, 1 from v where k = 'li6';
  insert into list_item_contributors (list_item_id, user_id, quantity_added)
    select val::uuid, (select uid from who where label = 'A2'), 3 from v where k = 'li1';
end $$;

-- ── A removes li1, li3, li5, li6 the way the client does (a direct soft delete); A2 removes li2 ──
reset role; select pg_temp.as_('A'); set local role authenticated;
update list_items set deleted_at = now() where id in (select val::uuid from v where k in ('li1', 'li3', 'li5', 'li6'));
reset role; select pg_temp.as_('A2'); set local role authenticated;
update list_items set deleted_at = now() where id = (select val::uuid from v where k = 'li2');
-- li3 removed 11 minutes ago (the stamp trigger keeps deleted_by: a deleted → deleted edit)
reset role;
update list_items set deleted_at = now() - interval '11 minutes' where id = (select val::uuid from v where k = 'li3');
-- li4: Wrap up's archive, as archive_trip_items marks it (the owner, deleted_via 'wrap_up', A's JWT)
select pg_temp.as_('A');
update list_items set deleted_at = now(), deleted_via = 'wrap_up' where id = (select val::uuid from v where k = 'li4');
-- li6's meal goes away before the Undo
update meals set deleted_at = now() where id = (select val::uuid from v where k = 'm2');
insert into r(label, ok, detail) values ('setup: removed rows carry their remover and kept their picks and links',
  (select count(*) from list_items where id in (select val::uuid from v where k like 'li%') and deleted_at is not null) = 6
  and (select deleted_by from list_items where id = (select val::uuid from v where k = 'li2')) = (select uid from who where label = 'A2')
  and (select deleted_via from list_items where id = (select val::uuid from v where k = 'li4')) = 'wrap_up'
  and (select count(*) from list_item_meals where list_item_id in (select val::uuid from v where k in ('li1', 'li5', 'li6'))) = 3, null);

-- ── A's Undo ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare h uuid := (select val::uuid from v where k = 'H'); li uuid; ok boolean; x record;
begin
  li := (select val::uuid from v where k = 'li1');
  ok := undo_list_removal(li, h, 3);
  select * into x from list_items where id = li;
  insert into r(label, ok, detail) values ('1 a picked row with a meal link round-trips: true, same id live, quantity 3',
    ok and x.deleted_at is null and x.quantity = 3, ok::text || ' q=' || x.quantity);
  insert into r(label, ok, detail) values ('1 … "Picked by" back', x.picked_by_labels = '{Kid}', x.picked_by_labels::text);
  insert into r(label, ok, detail) values ('1 … its meal link back, as it was (2 contributed, 1 add)',
    exists (select 1 from list_item_meals where list_item_id = li and meal_id = (select val::uuid from v where k = 'm1')
             and quantity_contributed = 2 and add_count = 1), null);
  insert into r(label, ok, detail) values ('1 … deleted_by / deleted_via cleared', x.deleted_by is null and x.deleted_via is null, null);
  insert into r(label, ok, detail) values ('1 … status_changed_at back exactly (the stamp from before the remove)',
    x.status_changed_at = now() - interval '1 hour', x.status_changed_at::text);
  insert into r(label, ok, detail) values ('1 … contributors untouched (A2''s "Added by")',
    exists (select 1 from list_item_contributors where list_item_id = li and user_id = (select uid from who where label = 'A2') and deleted_at is null), null);
  ok := undo_list_removal(li, h, 3);
  insert into r(label, ok, detail) values ('5 a live row → false', ok = false, ok::text);

  li := (select val::uuid from v where k = 'li2');
  ok := undo_list_removal(li, h, 3);
  insert into r(label, ok, detail) values ('2 someone else''s remove (A2''s) → false, still removed',
    ok = false and (select deleted_at is not null from list_items where id = li), ok::text);

  li := (select val::uuid from v where k = 'li3');
  ok := undo_list_removal(li, h, 3);
  insert into r(label, ok, detail) values ('3 removed 11 minutes ago → false, still removed',
    ok = false and (select deleted_at is not null from list_items where id = li), ok::text);

  li := (select val::uuid from v where k = 'li4');
  ok := undo_list_removal(li, h, 3);
  insert into r(label, ok, detail) values ('7 Wrap up''s archive → false, still removed',
    ok = false and (select deleted_at is not null from list_items where id = li), ok::text);

  li := (select val::uuid from v where k = 'li6');
  ok := undo_list_removal(li, h, 2);
  insert into r(label, ok, detail) values ('8 a link whose meal is gone is skipped; the row and "Picked by" still come back at 2',
    ok and (select deleted_at is null and quantity = 2 and picked_by_labels = '{Kid}' from list_items where id = li)
       and not exists (select 1 from list_item_meals where list_item_id = li), ok::text);

  li := (select val::uuid from v where k = 'li5');
  ok := undo_list_removal(li, (select val::uuid from v where k = 'H'), 3);
  perform 1;
end $$;

-- ── a check queued offline before the remove (tapAt 30 min ago: after the stamp, before the Undo) lands after it,
--    as runCheckWrite sends it (088's conditional update) ──
reset role; select pg_temp.as_('A'); set local role authenticated;
with w as (
  update list_items set status = 'bought', status_changed_at = now() - interval '30 minutes'
   where id = (select val::uuid from v where k = 'li1') and household_id = (select val::uuid from v where k = 'H')
     and deleted_at is null and status <> 'bought' and status_changed_at < now() - interval '30 minutes'
  returning status)
insert into r(label, ok, detail) select '1d a queued-style check with an older tapAt lands after the Undo', count(*) = 1, count(*)::text from w;

-- ── A2 can undo its own remove ──
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare li uuid := (select val::uuid from v where k = 'li2'); ok boolean;
begin
  ok := undo_list_removal(li, (select val::uuid from v where k = 'H'), 3);
  insert into r(label, ok, detail) values ('2b A2 undoes its own remove → true', ok and (select deleted_at is null from list_items where id = li), ok::text);
end $$;

-- ── not a member ──
reset role; select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select '4 not a member → 42501',
  pg_temp.try(format('select undo_list_removal(%L, %L, 3)', (select val from v where k = 'li3'), (select val from v where k = 'H'))) = '42501',
  pg_temp.try(format('select undo_list_removal(%L, %L, 3)', (select val from v where k = 'li3'), (select val from v where k = 'H')));

-- ── a revive still starts clean: li5 removed again, then re-added through insert_list_item ──
reset role; select pg_temp.as_('A'); set local role authenticated;
update list_items set deleted_at = now() where id = (select val::uuid from v where k = 'li5');
do $$ declare h uuid := (select val::uuid from v where k = 'H'); li uuid := (select val::uuid from v where k = 'li5'); nid uuid;
begin
  insert into r(label, ok, detail) values ('6 setup: li5 was undone with its pick and link, then removed again',
    (select picked_by_labels = '{Kid}' from list_items where id = li) and exists (select 1 from list_item_meals where list_item_id = li), null);
  nid := insert_list_item(h, (select val::uuid from v where k = 'g5'), 1, 'pending', null);
  insert into r(label, ok, detail) values ('6 a revive through insert_list_item clears the pick and the meal link (same row)',
    nid = li and (select picked_by_labels is null and deleted_at is null from list_items where id = li)
      and not exists (select 1 from list_item_meals where list_item_id = li), null);
end $$;

-- ── a client still can't add a label (the guard is untouched) ──
insert into r(label, ok, detail) select 'guard: a client adding a label still → 42501',
  pg_temp.try(format('update list_items set picked_by_labels = %L where id = %L', '{Kid,Nope}', (select val from v where k = 'li1'))) = '42501', null;

reset role;
insert into r(label, ok, detail) values ('ACL undo_list_removal = postgres, authenticated',
  (select proacl::text from pg_proc where proname = 'undo_list_removal') = '{postgres=X/postgres,authenticated=X/postgres}',
  (select proacl::text from pg_proc where proname = 'undo_list_removal'));

do $$ begin raise exception 'FXRESULTS %/% pass · fails: %',
  (select count(*) filter (where ok) from r), (select count(*) from r),
  coalesce((select string_agg(n || ' ' || left(label, 70) || ' | ' || left(coalesce(detail, ''), 200), ' ;; ' order by n) from r where not ok), 'none'); end $$;
