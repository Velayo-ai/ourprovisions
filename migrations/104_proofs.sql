-- 104_proofs.sql — SPEC_account_deletion Verify, the database part (written 2026-12-23 as 103; run on dev as 104 the same
-- says nothing touches a database until Dan's go). One transaction that ends by RAISING its results, so every write
-- rolls back. Dev only, under the house lock:
--   npx --no-install supabase db query --linked -f migrations/104_proofs.sql
-- Before 104 is applied, 104's body (between its begin; and commit;) goes at the marked line.
--
-- FIXTURES ARE INVENTED PEOPLE (users rows made here, rolled back): X is deleted with the switch OFF, W with it ON,
-- N (no email: joined by phone) with the switch OFF.
-- No real account is touched; the only real data read is the row counts of every other household (unchanged) and the
-- owner-consistency count (D7).
--   X  "Xavierfx Test"  owner of H1 (with Y, Z), H2 (alone), E1 (with guest G), E2 (alone); member of H3 (Y's);
--                       creator of E3 (hosted by H3), E4 (hosted by H2, guest G), E5 (hosted by H2, no guest),
--                       H4 (soft-deleted earlier, Y's row still live); guest of E6 (Z's)
--   expected plan:  H1 hand_over→Y · H2 purge · H3 leave · H4 purge (deleted earlier) · E1 hand_over→G · E2 purge ·
--                   E6 leave · E3 creator_moves→Y · E4 detach_hand_over→G · E5 purge
--   W  "Wilmafx Test"   member of H1, a recipe + its photo + an item photo + a gift of it; deleted with the switch ON
-- NOT PROVABLE HERE (the Edge Function's part, proved on its own dry run): the Storage API removal of objects, the
-- Clerk Backend API delete, the fva check, kill-after-each-step re-runs across separate transactions, two requests
-- from two connections at the same moment.
begin;
-- @@ 104 body here when it is not yet applied @@
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, id uuid);
grant select on v to authenticated, anon, service_role;
grant select, insert on r to authenticated, anon, service_role;
grant usage, select on sequence r_n_seq to authenticated, anon, service_role;
create function pg_temp.id(k text) returns uuid language sql as $$ select id from v where k = $1 $$;
grant execute on function pg_temp.id(text) to authenticated, anon, service_role;
create function pg_temp.try(q text) returns text language plpgsql as $$
begin execute q; return ''; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.try(text) to authenticated, anon, service_role;
create function pg_temp.val(q text) returns text language plpgsql as $$
declare x text; begin execute q into x; return coalesce(x, '∅'); exception when others then return 'ERR:' || sqlstate; end $$;
grant execute on function pg_temp.val(text) to authenticated, anon, service_role;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'fx103_clerk_' || lower(p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.lbl(u uuid) returns text language sql as $$ select coalesce((select k from v where id = u), 'null') $$;
grant execute on function pg_temp.lbl(uuid) to authenticated, anon, service_role;

-- every (table.column) with a foreign key to users or households: the A5 / A6 coverage list. A new one fails proof 2.
create temp table known_fk(col text primary key);
insert into known_fk values
  ('users.referred_by'), ('velayo_crews.created_by'), ('households.created_by'), ('velayo_crew_members.user_id'),
  ('velayo_crew_members.invited_by'), ('household_members.user_id'), ('household_invites.created_by'),
  ('household_invites.accepted_by'), ('catalog_items.created_by'), ('provision_cycles.created_by'),
  ('known_stores.added_by'), ('list_items.added_by'), ('list_items.checked_by'), ('list_items.deleted_by'),
  ('shopping_sessions.user_id'), ('list_item_contributors.user_id'), ('waste_events.logged_by'), ('meals.created_by'),
  ('list_item_events.user_id'), ('meal_placements.updated_by'), ('meal_cooks.cooked_by'), ('meal_ready_events.created_by'),
  ('meal_photos.uploaded_by'), ('meal_photos.showcased_by'), ('meal_cook_ratings.user_id'), ('meal_gifts.given_by'),
  ('meal_gift_receipts.accepted_by'), ('asks.created_by'), ('asks.deleted_by'), ('household_item_photos.created_by'),
  ('household_categories.created_by'), ('trip_records.wrapped_by'), ('account_deletions.user_id'),
  ('households.host_household_id'), ('households.brought_back_from'), ('household_members.household_id'),
  ('household_invites.household_id'), ('catalog_items.household_id'), ('provision_cycles.household_id'),
  ('known_stores.household_id'), ('list_items.household_id'), ('shopping_sessions.household_id'),
  ('waste_events.household_id'), ('household_staples.household_id'), ('meals.household_id'),
  ('list_item_events.household_id'), ('meal_placements.household_id'), ('meal_cooks.household_id'),
  ('meal_ready_events.household_id'), ('meal_photos.household_id'), ('meal_cook_ratings.household_id'),
  ('meal_gifts.from_household_id'), ('meal_gift_receipts.to_household_id'), ('asks.household_id'),
  ('household_item_photos.household_id'), ('ask_landings.household_id'), ('household_categories.household_id'),
  ('trip_records.household_id');
create temp table fk as
  select cl.relname || '.' || a.attname as col, c.confrelid::regclass::text as target, cl.relname as tbl, a.attname as colname
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid and cl.relnamespace = 'public'::regnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
   where c.contype = 'f' and c.confrelid in ('public.users'::regclass, 'public.households'::regclass);

-- row counts of every OTHER household, per (table.column) with a household FK, before and after
create function pg_temp.others() returns table(col text, n bigint) language plpgsql as $$
declare f record; c bigint;
begin
  for f in select * from fk where target = 'households' and colname not in ('host_household_id', 'brought_back_from') loop
    execute format('select count(*) from public.%I where %I is not null and not (%I = any ($1))', f.tbl, f.colname, f.colname)
      into c using array(select id from v where k ~ '^[HE][0-9]$');
    col := f.col; n := c; return next;
  end loop;
  col := 'households.id';
  n := (select count(*) from public.households h where not (h.id = any (array(select id from v where k ~ '^[HE][0-9]$'))));
  return next;
end $$;
-- every text / json / array column of every public table that contains any needle (the account_deletions guard row
-- is excepted: it holds the old clerk_id for 24 h by design, A8)
create function pg_temp.scan(p text[]) returns text language plpgsql as $$
declare c record; k bigint; hits text := '';
begin
  for c in select col.table_name, col.column_name from information_schema.columns col
             join information_schema.tables t on t.table_schema = col.table_schema and t.table_name = col.table_name
            where col.table_schema = 'public' and t.table_type = 'BASE TABLE' and col.table_name <> 'account_deletions'
              and col.data_type in ('text', 'character varying', 'jsonb', 'json', 'ARRAY') loop
    execute format('select count(*) from public.%I where %I::text ilike any ($1)', c.table_name, c.column_name) into k using p;
    if k > 0 then hits := hits || c.table_name || '.' || c.column_name || '=' || k || ' '; end if;
  end loop;
  return hits;
end $$;

-- ── fixtures (postgres) ──
insert into v select k, gen_random_uuid() from unnest(array['X','Y','Z','G','W','O',
  'H1','H2','H3','H4','E1','E2','E3','E4','E5','E6','ci2','m1','m2','mW','ck1','g1','gW','cy1','cy2','s1','s2']) k;
insert into users (id, clerk_id, email, full_name)
select id, 'fx103_clerk_' || lower(k), 'fx103.' || lower(k) || '@example.invalid',
       case k when 'X' then 'Xavierfx Test' when 'Y' then 'Yolandafx Test' when 'Z' then 'Zedfx Test'
              when 'G' then 'Gusfx Test' when 'W' then 'Wilmafx Test' else 'Otherfx Test' end
  from v where k in ('X','Y','Z','G','W','O');
update users set referred_by = pg_temp.id('X') where id = pg_temp.id('Z');
insert into households (id, name, created_by) values
  (pg_temp.id('H1'), 'FX103 H1', pg_temp.id('X')), (pg_temp.id('H2'), 'FX103 H2', pg_temp.id('X')),
  (pg_temp.id('H3'), 'FX103 H3', pg_temp.id('Y')), (pg_temp.id('H4'), 'FX103 H4', pg_temp.id('X'));
update households set deleted_at = now() - interval '30 days' where id = pg_temp.id('H4');
insert into households (id, name, created_by, kind, host_household_id, starts_on, ends_on) values
  (pg_temp.id('E1'), 'FX103 E1', pg_temp.id('X'), 'event', null, current_date + 5, current_date + 6),
  (pg_temp.id('E2'), 'FX103 E2', pg_temp.id('X'), 'event', null, current_date + 5, current_date + 6),
  (pg_temp.id('E3'), 'FX103 E3', pg_temp.id('X'), 'event', pg_temp.id('H3'), current_date + 5, current_date + 6),
  (pg_temp.id('E4'), 'FX103 E4', pg_temp.id('X'), 'event', pg_temp.id('H2'), current_date + 5, current_date + 6),
  (pg_temp.id('E5'), 'FX103 E5', pg_temp.id('X'), 'event', pg_temp.id('H2'), current_date + 5, current_date + 6),
  (pg_temp.id('E6'), 'FX103 E6', pg_temp.id('Z'), 'event', null, current_date + 5, current_date + 6);
insert into household_members (household_id, user_id, role, joined_at) values
  (pg_temp.id('H1'), pg_temp.id('X'), 'owner',  now() - interval '10 days'),
  (pg_temp.id('H1'), pg_temp.id('Y'), 'member', now() - interval '9 days'),
  (pg_temp.id('H1'), pg_temp.id('Z'), 'member', now() - interval '8 days'),
  (pg_temp.id('H1'), pg_temp.id('W'), 'member', now() - interval '7 days'),
  (pg_temp.id('H2'), pg_temp.id('X'), 'owner',  now() - interval '10 days'),
  (pg_temp.id('H3'), pg_temp.id('Y'), 'owner',  now() - interval '10 days'),
  (pg_temp.id('H3'), pg_temp.id('X'), 'member', now() - interval '9 days'),
  (pg_temp.id('H4'), pg_temp.id('X'), 'owner',  now() - interval '40 days'),
  (pg_temp.id('H4'), pg_temp.id('Y'), 'member', now() - interval '39 days'),
  (pg_temp.id('E1'), pg_temp.id('X'), 'owner',  now() - interval '3 days'),
  (pg_temp.id('E1'), pg_temp.id('G'), 'member', now() - interval '2 days'),
  (pg_temp.id('E2'), pg_temp.id('X'), 'owner',  now() - interval '3 days'),
  (pg_temp.id('E4'), pg_temp.id('G'), 'member', now() - interval '2 days'),
  (pg_temp.id('E6'), pg_temp.id('Z'), 'owner',  now() - interval '3 days'),
  (pg_temp.id('E6'), pg_temp.id('X'), 'member', now() - interval '2 days');
-- H1: X's traces in a place that carries on
create temp table seed as select id from catalog_items where is_global and deleted_at is null order by name limit 2;
insert into provision_cycles (id, household_id, started_at, closed_at) values
  (pg_temp.id('cy1'), pg_temp.id('H1'), now() - interval '3 days', now() - interval '2 days'),
  (pg_temp.id('cy2'), pg_temp.id('H2'), now() - interval '3 days', now() - interval '2 days');
insert into shopping_sessions (id, household_id, cycle_id, user_id, gps_lat, gps_lng, started_at) values
  (pg_temp.id('s1'), pg_temp.id('H1'), pg_temp.id('cy1'), pg_temp.id('X'), 43.1, -70.9, now() - interval '3 days'),
  (pg_temp.id('s2'), pg_temp.id('H2'), pg_temp.id('cy2'), pg_temp.id('X'), 43.2, -70.8, now() - interval '3 days');
insert into list_items (household_id, catalog_item_id, added_by, checked_by, checked_lat, checked_lng, cycle_id)
  select pg_temp.id('H1'), id, pg_temp.id('X'), pg_temp.id('X'), 43.1, -70.9, pg_temp.id('cy1') from seed limit 1;
insert into known_stores (household_id, name, lat, lng, added_by) values (pg_temp.id('H1'), 'FX103 Market', 43.1, -70.9, pg_temp.id('X'));
insert into meals (id, household_id, name, created_by) values
  (pg_temp.id('m1'), pg_temp.id('H1'), 'FX103 Soup', pg_temp.id('X')),
  (pg_temp.id('mW'), pg_temp.id('H1'), 'FX103 Wilma Stew', pg_temp.id('W')),
  (pg_temp.id('m2'), pg_temp.id('H2'), 'FX103 Solo Pie', pg_temp.id('X'));
insert into meal_photos (household_id, meal_id, uploaded_by, thumb_path, view_path) values
  (pg_temp.id('H1'), pg_temp.id('m1'), pg_temp.id('X'), pg_temp.id('H1') || '/' || pg_temp.id('m1') || '/a-thumb.webp', pg_temp.id('H1') || '/' || pg_temp.id('m1') || '/a-view.webp'),
  (pg_temp.id('H1'), pg_temp.id('mW'), pg_temp.id('W'), pg_temp.id('H1') || '/' || pg_temp.id('mW') || '/w-thumb.webp', pg_temp.id('H1') || '/' || pg_temp.id('mW') || '/w-view.webp');
insert into household_item_photos (household_id, catalog_item_id, created_by, thumb_path, view_path)
  select pg_temp.id('H1'), id, pg_temp.id('W'), pg_temp.id('H1') || '/' || id || '/i-thumb.webp', pg_temp.id('H1') || '/' || id || '/i-view.webp'
    from seed limit 1;
insert into meal_cooks (id, household_id, meal_id, cooked_by) values (pg_temp.id('ck1'), pg_temp.id('H1'), pg_temp.id('m1'), pg_temp.id('Y'));
insert into meal_cook_ratings (household_id, meal_cook_id, user_id, rating, note) values
  (pg_temp.id('H1'), pg_temp.id('ck1'), pg_temp.id('X'), 3, 'Xavierfx loved it');
insert into meal_gifts (id, code, from_household_id, given_by, source_meal_id, snapshot) values
  (pg_temp.id('g1'), 'FXAAAAAAAAAAAAAA', pg_temp.id('H1'), pg_temp.id('X'), pg_temp.id('m1'),
   jsonb_build_object('name', 'FX103 Soup', 'giver_first_name', 'Xavierfx')),
  (pg_temp.id('gW'), 'FXBBBBBBBBBBBBBB', pg_temp.id('H1'), pg_temp.id('W'), pg_temp.id('mW'),
   jsonb_build_object('name', 'FX103 Wilma Stew', 'giver_first_name', 'Wilmafx'));
insert into household_invites (household_id, created_by, code, expires_at) values
  (pg_temp.id('H1'), pg_temp.id('X'), 'FX103INVITEX', now() + interval '3 days');
insert into trip_records (household_id, cycle_id, session_id, wrapped_by, wrapped_at, cart_items, priced_items, cart_total) values
  (pg_temp.id('H1'), pg_temp.id('cy1'), pg_temp.id('s1'), pg_temp.id('X'), now() - interval '2 days', 3, 2, 12.47),
  (pg_temp.id('H2'), pg_temp.id('cy2'), pg_temp.id('s2'), pg_temp.id('X'), now() - interval '2 days', 1, 1, 4.00);
insert into user_hidden_items (clerk_id, catalog_item_id) select 'fx103_clerk_x', id from seed limit 1;
insert into beta_signups (name, email) values ('Xavierfx Test', 'FX103.X@example.invalid');
-- H2: a solo place with its own custom item, list, category, staple, and a gift H3 received (D2)
insert into catalog_items (id, name, category, household_id, is_global, created_by)
  values (pg_temp.id('ci2'), 'FX103 Custom', 'Pantry', pg_temp.id('H2'), false, pg_temp.id('X'));
insert into list_items (household_id, catalog_item_id, added_by, cycle_id) values (pg_temp.id('H2'), pg_temp.id('ci2'), pg_temp.id('X'), pg_temp.id('cy2'));
insert into household_staples (household_id, catalog_item_id) values (pg_temp.id('H2'), pg_temp.id('ci2'));
insert into household_categories (household_id, name, created_by) values (pg_temp.id('H2'), 'FX103 Shelf', pg_temp.id('X'));
insert into meal_gifts (code, from_household_id, given_by, source_meal_id, snapshot) values
  ('FXCCCCCCCCCCCCCC', pg_temp.id('H2'), pg_temp.id('X'), pg_temp.id('m2'), jsonb_build_object('name', 'FX103 Solo Pie'));
insert into meal_gift_receipts (gift_id, to_household_id, accepted_by)
  select g.id, pg_temp.id('H3'), pg_temp.id('Y') from meal_gifts g where g.code = 'FXCCCCCCCCCCCCCC';
-- design review fixes (prompt 76dedf5): an open invite to E2 made by Y, not X (fix 2); X alone in crew C1, which H3
-- uses, and with Y in C2 (fix 6); H1's header photo uploaded by W, H3's by X (fix 5)
insert into household_invites (household_id, created_by, code, expires_at) values
  (pg_temp.id('E2'), pg_temp.id('Y'), 'FX103INVITEE2', now() + interval '3 days');
insert into v values ('C1', gen_random_uuid()), ('C2', gen_random_uuid());
insert into velayo_crews (id, name, created_by) values (pg_temp.id('C1'), 'FX103 Crew 1', pg_temp.id('X')), (pg_temp.id('C2'), 'FX103 Crew 2', pg_temp.id('Y'));
insert into velayo_crew_members (crew_id, user_id, role) values
  (pg_temp.id('C1'), pg_temp.id('X'), 'owner'), (pg_temp.id('C2'), pg_temp.id('Y'), 'owner'), (pg_temp.id('C2'), pg_temp.id('X'), 'member');
update households set crew_id = pg_temp.id('C1') where id = pg_temp.id('H3');
insert into storage.objects (bucket_id, name, owner_id) values
  ('household-photos', pg_temp.id('H1') || '/header.jpg', 'fx103_clerk_w'),
  ('household-photos', pg_temp.id('H3') || '/header.jpg', 'fx103_clerk_x');
update households set photo_path = id || '/header.jpg', photo_position_x = 30, photo_position_y = 70, photo_zoom = 120
 where id in (pg_temp.id('H1'), pg_temp.id('H3'));
insert into r(label, ok, detail) select 'setup: 6 people, 10 places', (select count(*) from users where clerk_id like 'fx103_clerk_%') = 6
  and (select count(*) from households where name like 'FX103 %') = 10, '';

-- ── 1–3. grants, the lock, coverage ──
insert into r(label, ok, detail) select 'account_deletions: no grant to PUBLIC / anon / authenticated / service_role; RLS on, no policy',
  x = '' and (select relrowsecurity from pg_class where oid = 'public.account_deletions'::regclass)
  and (select count(*) from pg_policy where polrelid = 'public.account_deletions'::regclass) = 0, x from (
  select coalesce(string_agg(grantee || '=' || privilege_type, ','), '') x from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'account_deletions' and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) q;
insert into r(label, ok, detail) select 'every FK to users / households is on the A5 / A6 list (a new one fails here)',
  x = '', x from (select coalesce(string_agg(col, ', '), '') x from fk where col not in (select col from known_fk)) q;
insert into r(label, ok, detail) select 'function ACLs exactly as granted', x =
  'account_deletion_dry_run=service_role=EXECUTE;account_deletion_mark=service_role=EXECUTE;account_deletion_plan=;account_deletion_preview=authenticated=EXECUTE;account_deletion_settle=;account_deletion_state=;account_deletion_stick=;account_deletion_successor=;account_deletions_due=service_role=EXECUTE;delete_account_begin=service_role=EXECUTE;household_set_owner=;purge_household=service_role=EXECUTE;transfer_household_owner=authenticated=EXECUTE;users_refuse_deleted_clerk=',
  x from (select string_agg(p.proname || '=' || coalesce((select string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',')
                 from aclexplode(p.proacl) a where a.grantee <> p.proowner), ''), ';' order by p.proname) x
            from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('users_refuse_deleted_clerk', 'account_deletion_successor', 'account_deletion_plan', 'household_set_owner',
                               'account_deletion_state', 'transfer_household_owner', 'account_deletion_preview', 'delete_account_begin',
                               'purge_household', 'account_deletion_mark', 'account_deletions_due', 'account_deletion_settle',
                               'account_deletion_stick', 'account_deletion_dry_run')) q;
select pg_temp.as_('Y'); set local role authenticated;
insert into r(label, ok, detail) select 'C3: a member can''t PATCH created_by any more', x = '42501', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('Y'), pg_temp.id('H1'))) x) q;
insert into r(label, ok, detail) select 'C3: a member still renames the place', x = '', x from (
  select pg_temp.try(format('update public.households set name = name where id = %L', pg_temp.id('H1'))) x) q;
reset role;
insert into r(label, ok, detail) select 'D7 (real data): every home / standalone event whose owner row and created_by disagree is the pre-owner-row shape (creator a live member, no owner row)', x = '0', x from (
  select count(*)::text x from public.households h where h.deleted_at is null and h.host_household_id is null and h.name not like 'FX103 %'
   and (select count(*) from public.household_members m where m.household_id = h.id and m.role = 'owner' and m.deleted_at is null
          and m.user_id = h.created_by) <> 1
   and not (not exists (select 1 from public.household_members m where m.household_id = h.id and m.role = 'owner' and m.deleted_at is null)
            and exists (select 1 from public.household_members m where m.household_id = h.id and m.user_id = h.created_by and m.deleted_at is null))) q;

-- ── 4. the plan and the preview ──
insert into r(label, ok, detail) select 'plan for X: each place''s outcome and new owner', x =
  'E1:hand_over:G E2:purge:null E3:creator_moves:Y E4:detach_hand_over:G E5:purge:null E6:leave:null H1:hand_over:Y H2:purge:null H3:leave:null H4:purge:null',
  x from (select string_agg(pg_temp.lbl(p.household_id) || ':' || p.outcome || ':' || pg_temp.lbl(p.new_owner), ' ' order by pg_temp.lbl(p.household_id)) x
            from public.account_deletion_plan(pg_temp.id('X')) p) q;
select pg_temp.as_('X'); set local role authenticated;
insert into r(label, ok, detail) select 'preview as X: 10 places, the switch shows, H1''s new owner by first name only', x = '10 true Yolandafx', x from (
  select pg_temp.val($q$ select jsonb_array_length(j -> 'places') || ' ' || (j ->> 'content_switch') || ' ' ||
         (select e ->> 'new_owner_first_name' from jsonb_array_elements(j -> 'places') e where e ->> 'name' = 'FX103 H1')
         from (select public.account_deletion_preview() j) z $q$) x) q;
insert into r(label, ok, detail) select 'X can''t start a deletion, purge or read the dry run (service role only)', x = '42501 42501 42501', x from (
  select pg_temp.try($q$ select public.account_deletion_dry_run('fx103_clerk_x') $q$) || ' ' || q0.x x from (
  select pg_temp.try($q$ select public.delete_account_begin('fx103_clerk_x', false, null) $q$) || ' ' ||
         pg_temp.try(format('select public.purge_household(%L, %L)', gen_random_uuid(), pg_temp.id('H2'))) x) q0) q;
reset role; set local role anon;
insert into r(label, ok, detail) select 'anon: no preview, no deletion', x = '42501 42501', x from (
  select pg_temp.try('select public.account_deletion_preview()') || ' ' ||
         pg_temp.try($q$ select public.delete_account_begin('fx103_clerk_x', false, null) $q$) x) q;
reset role;

set local role service_role;
insert into r(label, ok, detail) select 'dry run for X (service role): counts by outcome, the switch, not deleting yet', x = '10 3 2 1 4 true false', x from (
  select pg_temp.val($q$ select concat_ws(' ', j ->> 'places', j ->> 'hand_over', j ->> 'leave', j ->> 'creator_moves', j ->> 'purge', j ->> 'content_switch', j ->> 'already_deleting')
                       from (select public.account_deletion_dry_run('fx103_clerk_x') j) z $q$) x) q;
reset role;
insert into r(label, ok, detail) select 'dry run wrote nothing; an unknown or closed account is P0002', x = '0 P0002', x from (
  select (select count(*) from account_deletions where user_id = pg_temp.id('X')) || ' ' ||
         pg_temp.try($q$ select public.account_deletion_dry_run('fx103_clerk_nobody') $q$) x) q;

-- ── 5. hand over (A13) ──
select pg_temp.as_('Y'); set local role authenticated;
insert into r(label, ok, detail) select 'hand over refused for a non-owner', x = '42501', x from (
  select pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('H1'), pg_temp.id('Y'))) x) q;
reset role; select pg_temp.as_('X'); set local role authenticated;
insert into r(label, ok, detail) select 'hand over refused: a non-member target, yourself, a household event', x = '42501 22023 42501', x from (
  select pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('H1'), pg_temp.id('O'))) || ' ' ||
         pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('H1'), pg_temp.id('X'))) || ' ' ||
         pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('E3'), pg_temp.id('Y'))) x) q;
insert into r(label, ok, detail) select 'hand over H1 to Z, then Z hands it back', x = '|', x from (
  select pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('H1'), pg_temp.id('Z'))) || '|' x) q;
reset role;
insert into r(label, ok, detail) select 'after: one owner row, it is Z, and created_by is Z', x = 'Z Z 1', x from (
  select pg_temp.lbl((select user_id from household_members where household_id = pg_temp.id('H1') and role = 'owner' and deleted_at is null limit 1)) || ' ' ||
         pg_temp.lbl((select created_by from households where id = pg_temp.id('H1'))) || ' ' ||
         (select count(*) from household_members where household_id = pg_temp.id('H1') and role = 'owner' and deleted_at is null) x) q;
select pg_temp.as_('Z'); set local role authenticated;
insert into r(label, ok, detail) select 'Z hands it back to X', x = '', x from (
  select pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('H1'), pg_temp.id('X'))) x) q;
reset role;
update users set deleted_at = now() where id = pg_temp.id('O');
insert into household_members (household_id, user_id, role) values (pg_temp.id('H1'), pg_temp.id('O'), 'member');
select pg_temp.as_('X'); set local role authenticated;
insert into r(label, ok, detail) select 'hand over refused to a closed account', x = '42501', x from (
  select pg_temp.try(format('select public.transfer_household_owner(%L, %L)', pg_temp.id('H1'), pg_temp.id('O'))) x) q;
reset role;

-- ── 6. delete X, the switch OFF ──
create temp table before as select * from pg_temp.others();
create temp table xbefore as select email, clerk_id from users where id = pg_temp.id('X');
set local role service_role;
insert into r(label, ok, detail) select 'fix 3: the screen showed E2 E5 H2, not H4 → its own code, OPD01', x = 'OPD01', x from (
  select pg_temp.try($q$ select public.delete_account_begin('fx103_clerk_x', false, array[pg_temp.id('E2'), pg_temp.id('E5'), pg_temp.id('H2')]) $q$) x) q;
reset role;
insert into r(label, ok, detail) select 'fix 3: … and nothing changed: no deletion row, X open and still in H1', x = '0 true true', x from (
  select (select count(*) from public.account_deletions where clerk_id = 'fx103_clerk_x') || ' ' ||
         (select deleted_at is null from users where id = pg_temp.id('X'))::text || ' ' ||
         exists (select 1 from household_members where household_id = pg_temp.id('H1') and user_id = pg_temp.id('X') and deleted_at is null)::text x) q;
set local role service_role;
insert into r(label, ok, detail) select 'begin X (service role): 4 places to purge (E2 E5 H2 H4), hosted E5 before its host H2',
  x ~ '^E5 ' and string_to_array(x, ' ') @> array['E2','E5','H2','H4'] and cardinality(string_to_array(x, ' ')) = 4, x from (
  select pg_temp.val($q$ select string_agg(pg_temp.lbl(p::uuid), ' ' order by o) from
         jsonb_array_elements_text(public.delete_account_begin('fx103_clerk_x', false,
           array[pg_temp.id('E2'), pg_temp.id('E5'), pg_temp.id('H2'), pg_temp.id('H4'), pg_temp.id('H1')]) -> 'places_left') with ordinality as t(p, o) $q$) x) q;
reset role;
insert into r(label, ok, detail) select 'fix 2: every open invite to a place being purged is closed, whoever made it (Y''s to E2)', x = '0', x from (
  select count(*)::text x from household_invites where household_id in (pg_temp.id('E2'), pg_temp.id('E5'), pg_temp.id('H2'), pg_temp.id('H4'))
     and accepted_at is null and deleted_at is null) q;
insert into r(label, ok, detail) select 'fix 6: X''s crew C1 (X alone) is gone and H3 lets go of it; C2 stays with Y', x = '0 null 1 1', x from (
  select (select count(*) from velayo_crews where id = pg_temp.id('C1')) || ' ' ||
         pg_temp.lbl((select crew_id from households where id = pg_temp.id('H3'))) || ' ' ||
         (select count(*) from velayo_crews where id = pg_temp.id('C2')) || ' ' ||
         (select count(*) from velayo_crew_members where crew_id = pg_temp.id('C2')) x) q;
insert into r(label, ok, detail) select 'fix 5, switch OFF: X''s header photo on H3 (carries on) stays; no household-photos path to remove', x = 'true 0', x from (
  select (select photo_path is not null from households where id = pg_temp.id('H3'))::text || ' ' ||
         (select count(*) from account_deletions d, jsonb_array_elements(d.pending_objects) o
           where d.user_id = pg_temp.id('X') and o ->> 'bucket' = 'household-photos') x) q;
insert into v select 'D', id from account_deletions where user_id = pg_temp.id('X');
insert into r(label, ok, detail) select 'the empty marker: random-id clerk_id and email, no name, no referral, closed', x = 'ok', x from (
  select case when u.clerk_id = 'deleted:' || u.id and u.email = 'deleted-' || u.id || '@deleted.invalid' and u.full_name is null
               and u.referral_code is null and u.referred_by is null and u.deleted_at is not null and not coalesce(u.data_sharing_consent, false)
              then 'ok' else to_jsonb(u)::text end x from users u where u.id = pg_temp.id('X')) q;
insert into r(label, ok, detail) select 'A4: H1→Y, E1→G (role and created_by), E3 created_by Y, E4 standalone and G''s', x = 'Y Y G G Y null G', x from (
  select pg_temp.lbl((select created_by from households where id = pg_temp.id('H1'))) || ' ' ||
         pg_temp.lbl((select user_id from household_members where household_id = pg_temp.id('H1') and role = 'owner' and deleted_at is null)) || ' ' ||
         pg_temp.lbl((select created_by from households where id = pg_temp.id('E1'))) || ' ' ||
         pg_temp.lbl((select user_id from household_members where household_id = pg_temp.id('E1') and role = 'owner' and deleted_at is null)) || ' ' ||
         pg_temp.lbl((select created_by from households where id = pg_temp.id('E3'))) || ' ' ||
         pg_temp.lbl((select host_household_id from households where id = pg_temp.id('E4'))) || ' ' ||
         pg_temp.lbl((select created_by from households where id = pg_temp.id('E4'))) x) q;
insert into r(label, ok, detail) select 'A5: X is in no place any more', x = '0', x from (
  select count(*)::text x from household_members where user_id = pg_temp.id('X')) q;
insert into r(label, ok, detail) select 'A5: no coordinates of X (session, check, known store)', x = '0 0 0', x from (
  select (select count(*) from shopping_sessions where user_id = pg_temp.id('X') and gps_lat is not null) || ' ' ||
         (select count(*) from list_items where checked_by = pg_temp.id('X') and checked_lat is not null) || ' ' ||
         (select count(*) from known_stores where added_by = pg_temp.id('X') and lat is not null) x) q;
insert into r(label, ok, detail) select 'A5: the store''s name and visits stay; the list row stays (no name on it)', x = '1 1', x from (
  select (select count(*) from known_stores where household_id = pg_temp.id('H1') and name = 'FX103 Market') || ' ' ||
         (select count(*) from list_items where household_id = pg_temp.id('H1')) x) q;
insert into r(label, ok, detail) select 'A5: rating gone, hidden items gone, invite closed, beta signup gone', x = '0 0 0 0', x from (
  select (select count(*) from meal_cook_ratings where user_id = pg_temp.id('X')) || ' ' ||
         (select count(*) from user_hidden_items where clerk_id = 'fx103_clerk_x') || ' ' ||
         (select count(*) from household_invites where created_by = pg_temp.id('X') and deleted_at is null and accepted_at is null) || ' ' ||
         (select count(*) from beta_signups where lower(email) = 'fx103.x@example.invalid') x) q;
insert into r(label, ok, detail) select 'A5: the gift link still works, no giver: given_by null, no giver_first_name, not revoked', x = 'null false false', x from (
  select pg_temp.lbl(given_by) || ' ' || (snapshot ? 'giver_first_name')::text || ' ' || (revoked_at is not null)::text x
    from meal_gifts where id = pg_temp.id('g1')) q;
insert into r(label, ok, detail) select 'prompt: trip_records.wrapped_by cleared; H1''s record stays', x = '0 1', x from (
  select (select count(*) from trip_records where wrapped_by = pg_temp.id('X')) || ' ' ||
         (select count(*) from trip_records where household_id = pg_temp.id('H1')) x) q;
insert into r(label, ok, detail) select 'switch OFF: X''s recipe and photo stay in H1, without a name', x = '1 1', x from (
  select (select count(*) from meals where id = pg_temp.id('m1')) || ' ' ||
         (select count(*) from meal_photos where meal_id = pg_temp.id('m1')) x) q;
insert into r(label, ok, detail) select 'Z''s referred_by no longer points at X', x = 'null', x from (
  select pg_temp.lbl(referred_by) x from users where id = pg_temp.id('Z')) q;
insert into r(label, ok, detail) select 'no text / json / array column anywhere holds X''s email, name or Clerk id', x = '', x from (
  select pg_temp.scan(array['%fx103.x@example.invalid%', '%Xavierfx%', '%fx103_clerk_x%']) x) q;
insert into r(label, ok, detail) select 'a second request returns the same deletion and does no more', x = 'same', x from (
  select case when (pg_temp.val($q$ select public.delete_account_begin('fx103_clerk_x', false, '{}') ->> 'deletion_id' $q$)) = pg_temp.id('D')::text
              then 'same' else 'different' end x) q;
reset role;
insert into r(label, ok, detail) select 'the old Clerk id can''t come back; the same email can, with a new Clerk id', x = '42501|', x from (
  select pg_temp.try($q$ insert into public.users (clerk_id, email) values ('fx103_clerk_x', 'fx103.x.again@example.invalid') $q$) || '|' ||
         pg_temp.try($q$ insert into public.users (clerk_id, email) values ('fx103_clerk_x_new', 'fx103.x@example.invalid') $q$) x) q;
delete from users where clerk_id = 'fx103_clerk_x_new';

-- ── 7. purge (A6) ──
set local role service_role;
insert into r(label, ok, detail) select 'purge refused: a place not on this deletion''s plan (H1), and the host before its events (H2)', x = '42501 55000', x from (
  select pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('D'), pg_temp.id('H1'))) || ' ' ||
         pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('D'), pg_temp.id('H2'))) x) q;
reset role;
insert into household_members (household_id, user_id, role) values (pg_temp.id('E2'), pg_temp.id('Z'), 'member');
set local role service_role;
insert into r(label, ok, detail) select 'fix 2, the guard: E2 gained a live member after the plan → not deleted: handed to Z (owner row and created_by), off the purge list', x = 'true 1 Z Z false', x from (
  select pg_temp.val(format('select public.purge_household(%L, %L) ->> %L', pg_temp.id('D'), pg_temp.id('E2'), 'handed_over')) x) q;
reset role;
-- (read in later statements: a query doesn't see what a function it calls changed)
update r set detail = detail || ' ' || (select count(*) from households where id = pg_temp.id('E2')) || ' ' ||
         pg_temp.lbl((select user_id from household_members where household_id = pg_temp.id('E2') and role = 'owner' and deleted_at is null)) || ' ' ||
         pg_temp.lbl((select created_by from households where id = pg_temp.id('E2'))) || ' ' ||
         (select (pg_temp.id('E2') = any (places_purge))::text from account_deletions where id = pg_temp.id('D'))
 where n = (select max(n) from r);
update r set ok = (detail = 'true 1 Z Z false') where n = (select max(n) from r);
set local role service_role;
insert into r(label, ok, detail) select 'purge E5, H4 (deleted earlier, D3), H2: each returns its objects; E2 is no longer this deletion''s', x = '|||42501', x from (
  select pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('D'), pg_temp.id('E5'))) || '|' ||
         pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('D'), pg_temp.id('H4'))) || '|' ||
         pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('D'), pg_temp.id('H2'))) || '|' ||
         pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('D'), pg_temp.id('E2'))) x) q;
insert into r(label, ok, detail) select 'a purge run again does nothing more', x = 'true', x from (
  select pg_temp.val(format('select public.purge_household(%L, %L) ->> %L', pg_temp.id('D'), pg_temp.id('H2'), 'already')) x) q;
reset role;
do $$
declare f record; c bigint; hits text := '';
begin
  for f in select * from fk where target = 'households' loop
    execute format('select count(*) from public.%I where %I = any ($1)', f.tbl, f.colname) into c
      using array(select id from v where k in ('H2', 'H4', 'E5'));
    if c > 0 then hits := hits || f.col || '=' || c || ' '; end if;
  end loop;
  c := (select count(*) from public.households where id = any (array(select id from v where k in ('H2', 'H4', 'E5'))));
  if c > 0 then hits := hits || 'households.id=' || c; end if;
  insert into r(label, ok, detail) values ('purged places: zero rows in every table with a household FK, and no households row', hits = '', hits);
end $$;
insert into r(label, ok, detail) select 'D2: H3''s receipt of H2''s gift went with it (the one cross-place loss)', x = '0', x from (
  select count(*)::text x from meal_gift_receipts where to_household_id = pg_temp.id('H3')) q;
insert into r(label, ok, detail) select 'every OTHER household''s row counts are unchanged', x = '', x from (
  select coalesce(string_agg(b.col || ' ' || b.n || '→' || a.n, ', '), '') x
    from before b join pg_temp.others() a on a.col = b.col where a.n <> b.n) q;
insert into r(label, ok, detail) select 'the objects to remove: each purged place''s three folders and its gift folder (E2 handed over, not purged)', x = '10', x from (
  select jsonb_array_length(pending_objects)::text x from account_deletions where id = pg_temp.id('D')) q;

-- ── 8. the stamps and the daily job ──
set local role service_role;
insert into r(label, ok, detail) select 'complete refused before Clerk and the objects; then clerk → objects → complete', x = '55000|||', x from (
  select pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('D'), 'complete')) || '|' ||
         pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('D'), 'clerk')) || '|' ||
         pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('D'), 'objects')) || '|' ||
         pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('D'), 'complete')) x) q;
reset role;
update account_deletions set completed_at = now() - interval '25 hours' where id = pg_temp.id('D');
set local role service_role;
insert into r(label, ok, detail) select 'the daily job clears clerk_id 24 h after completion; X is no longer due', x = '0', x from (
  select pg_temp.val($q$ select count(*) from public.account_deletions_due() j where j ->> 'clerk_id' = 'fx103_clerk_x' $q$) x) q;
reset role;
insert into r(label, ok, detail) select 'what stays of X''s deletion: a random id and dates', x = 'null', x from (
  select coalesce(clerk_id, 'null') x from account_deletions where id = pg_temp.id('D')) q;

-- ── 9. delete W, the switch ON (A7) ──
set local role service_role;
insert into r(label, ok, detail) select 'begin W with the switch ON', x = '', x from (
  select pg_temp.try($q$ select public.delete_account_begin('fx103_clerk_w', true, '{}') $q$) x) q;
reset role;
insert into r(label, ok, detail) select 'A7: W''s recipe, its photo and W''s item photo are gone; H1 carries on', x = '0 0 0 1', x from (
  select (select count(*) from meals where id = pg_temp.id('mW')) || ' ' ||
         (select count(*) from meal_photos where meal_id = pg_temp.id('mW') or uploaded_by = pg_temp.id('W')) || ' ' ||
         (select count(*) from household_item_photos where created_by = pg_temp.id('W')) || ' ' ||
         (select count(*) from households where id = pg_temp.id('H1')) x) q;
insert into r(label, ok, detail) select 'A7: the gift of W''s recipe is revoked; X''s recipe (switch off) is untouched', x = 'true 1', x from (
  select (select (revoked_at is not null)::text from meal_gifts where id = pg_temp.id('gW')) || ' ' ||
         (select count(*) from meals where id = pg_temp.id('m1')) x) q;
insert into r(label, ok, detail) select 'fix 5, switch ON: H1''s header photo (W uploaded it) goes: H1''s photo columns cleared (no path, 50 50 100)', x = 'null 50 50 100', x from (
  select coalesce(photo_path, 'null') || ' ' || photo_position_x || ' ' || photo_position_y || ' ' || photo_zoom x
    from households where id = pg_temp.id('H1')) q;
insert into r(label, ok, detail) select 'fix 5: … and its object is on W''s list to remove (household-photos, H1/header.jpg)', x = '1', x from (
  select count(*)::text x from account_deletions d, jsonb_array_elements(d.pending_objects) o
   where d.user_id = pg_temp.id('W') and o ->> 'bucket' = 'household-photos' and o ->> 'path' = pg_temp.id('H1') || '/header.jpg') q;
insert into r(label, ok, detail) select 'A7: the objects to remove name the photos'' paths, the gift''s folder and the header photo', x = '6', x from (
  select jsonb_array_length(d.pending_objects)::text x from account_deletions d where d.user_id = pg_temp.id('W')) q;

-- ── 10. no email (SPEC_account_deletion 2026-12-23: people can join by phone; SPEC_welcome_and_sign_in Migration B) ──
-- Migration B makes users.email nullable (still unique); that change is made here, inside this rolled-back run, as B will.
-- The phone number itself is Clerk's alone (we keep no copy), so "the same number can sign up fresh" is Clerk's delete:
-- the Edge Function's dry run, not provable here.
alter table public.users alter column email drop not null;
insert into v values ('N', gen_random_uuid()), ('H9', gen_random_uuid());
insert into users (id, clerk_id, email, full_name) values (pg_temp.id('N'), 'fx103_clerk_n', null, 'Nadiafx Test');
insert into households (id, name, created_by) values (pg_temp.id('H9'), 'FX103 H9', pg_temp.id('N'));
insert into household_members (household_id, user_id, role, joined_at) values (pg_temp.id('H9'), pg_temp.id('N'), 'owner', now() - interval '3 days');
create temp table bnull as select count(*) n from beta_signups;
set local role service_role;
insert into r(label, ok, detail) select 'no email: begin N (joined by phone, no email); its one place, H9, to purge', x = 'H9', x from (
  select pg_temp.val($q$ select string_agg(pg_temp.lbl(p::uuid), ' ' order by o) from
         jsonb_array_elements_text(public.delete_account_begin('fx103_clerk_n', false, array[pg_temp.id('H9')]) -> 'places_left') with ordinality as t(p, o) $q$) x) q;
reset role;
insert into v select 'DN', id from account_deletions where user_id = pg_temp.id('N');
set local role service_role;
insert into r(label, ok, detail) select 'no email: H9 purges', x = '', x from (
  select pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('DN'), pg_temp.id('H9'))) x) q;
reset role;
insert into r(label, ok, detail) select 'no email: the same empty marker (random-id clerk_id and email, no name, closed); no beta signup touched', x = 'ok 0', x from (
  select case when u.clerk_id = 'deleted:' || u.id and u.email = 'deleted-' || u.id || '@deleted.invalid' and u.full_name is null and u.deleted_at is not null
              then 'ok' else to_jsonb(u)::text end || ' ' || ((select n from bnull) - (select count(*) from beta_signups)) x
    from users u where u.id = pg_temp.id('N')) q;
insert into r(label, ok, detail) select 'no email: N is in no place, H9 is gone, and no column anywhere holds N''s name or Clerk id', x = '0 0 ', x from (
  select (select count(*) from household_members where user_id = pg_temp.id('N')) || ' ' ||
         (select count(*) from households where id = pg_temp.id('H9')) || ' ' ||
         pg_temp.scan(array['%Nadiafx%', '%fx103_clerk_n%']) x) q;
insert into r(label, ok, detail) select 'no email: two more people with no email can join after it (empty emails don''t clash; the marker doesn''t either)', x = '|', x from (
  select pg_temp.try($q$ insert into public.users (clerk_id, email) values ('fx103_clerk_n2', null) $q$) || '|' ||
         pg_temp.try($q$ insert into public.users (clerk_id, email) values ('fx103_clerk_n3', null) $q$) x) q;

-- ── 11. the design review's fixes 1, 2 (a host gains a member) and 4 (prompt 76dedf5) ──
-- M: owner of H6 with K (K joined later), alone in H7 (one custom item that Y's H3 lists: D4) and in H8, which hosts
-- E8 (M's, no guests). K: member of H6.
insert into v values ('M', gen_random_uuid()), ('K', gen_random_uuid()), ('H6', gen_random_uuid()), ('H7', gen_random_uuid()),
                     ('H8', gen_random_uuid()), ('E8', gen_random_uuid()), ('ci7', gen_random_uuid());
insert into users (id, clerk_id, email, full_name) values
  (pg_temp.id('M'), 'fx103_clerk_m', 'fx103.m@example.invalid', 'Mollyfx Test'),
  (pg_temp.id('K'), 'fx103_clerk_k', 'fx103.k@example.invalid', 'Kitfx Test');
insert into households (id, name, created_by) values
  (pg_temp.id('H6'), 'FX103 H6', pg_temp.id('M')), (pg_temp.id('H7'), 'FX103 H7', pg_temp.id('M')), (pg_temp.id('H8'), 'FX103 H8', pg_temp.id('M'));
insert into households (id, name, created_by, kind, host_household_id, starts_on, ends_on) values
  (pg_temp.id('E8'), 'FX103 E8', pg_temp.id('M'), 'event', pg_temp.id('H8'), current_date + 5, current_date + 6);
insert into household_members (household_id, user_id, role, joined_at) values
  (pg_temp.id('H6'), pg_temp.id('M'), 'owner',  now() - interval '9 days'),
  (pg_temp.id('H6'), pg_temp.id('K'), 'member', now() - interval '8 days'),
  (pg_temp.id('H7'), pg_temp.id('M'), 'owner',  now() - interval '9 days'),
  (pg_temp.id('H8'), pg_temp.id('M'), 'owner',  now() - interval '9 days');
insert into catalog_items (id, name, category, household_id, is_global, created_by)
  values (pg_temp.id('ci7'), 'FX103 Molly Jam', 'Pantry', pg_temp.id('H7'), false, pg_temp.id('M'));
insert into list_items (household_id, catalog_item_id, added_by) values (pg_temp.id('H3'), pg_temp.id('ci7'), pg_temp.id('Y'));
insert into r(label, ok, detail) select 'plan for M: H6 hand_over→K, H7 H8 E8 purge', x = 'E8:purge:null H6:hand_over:K H7:purge:null H8:purge:null', x from (
  select string_agg(pg_temp.lbl(p.household_id) || ':' || p.outcome || ':' || pg_temp.lbl(p.new_owner), ' ' order by pg_temp.lbl(p.household_id)) x
    from public.account_deletion_plan(pg_temp.id('M')) p) q;
set local role service_role;
insert into r(label, ok, detail) select 'begin M (the screen showed H7 H8 E8)', x = '', x from (
  select pg_temp.try($q$ select public.delete_account_begin('fx103_clerk_m', false, array[pg_temp.id('H7'), pg_temp.id('H8'), pg_temp.id('E8')]) $q$) x) q;
reset role;
insert into v select 'DM', id from account_deletions where user_id = pg_temp.id('M');
-- fix 2, a host gains a member: Y joins H8 after the plan; purging E8 then hands H8 to Y, and E8 follows its host
insert into household_members (household_id, user_id, role) values (pg_temp.id('H8'), pg_temp.id('Y'), 'member');
set local role service_role;
insert into r(label, ok, detail) select 'fix 2: H8 gained Y after the plan → purging E8 hands H8 to Y (owner row, created_by), E8 follows it (created_by Y, still hosted), both off the list', false, x from (
  select pg_temp.val(format('select public.purge_household(%L, %L) ->> %L', pg_temp.id('DM'), pg_temp.id('E8'), 'follows_host')) x) q;
reset role;
update r set detail = case when detail ~ '^[0-9a-f-]{36}$' then pg_temp.lbl(detail::uuid) else detail end || ' ' ||
         pg_temp.lbl((select user_id from public.household_members where household_id = pg_temp.id('H8') and role = 'owner' and deleted_at is null)) || ' ' ||
         pg_temp.lbl((select created_by from public.households where id = pg_temp.id('H8'))) || ' ' ||
         pg_temp.lbl((select created_by from public.households where id = pg_temp.id('E8'))) || ' ' ||
         pg_temp.lbl((select host_household_id from public.households where id = pg_temp.id('E8'))) || ' ' ||
         coalesce((select string_agg(pg_temp.lbl(t.p::uuid), ' ') from jsonb_array_elements_text(public.account_deletion_state(pg_temp.id('DM')) -> 'places_left') t(p)), '')
 where n = (select max(n) from r);
update r set ok = (detail = 'H8 Y Y Y H8 H7') where n = (select max(n) from r);
set local role service_role;
insert into r(label, ok, detail) select 'fix 2: … H8 is no longer M''s deletion''s to purge', x = '42501', x from (
  select pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('DM'), pg_temp.id('H8'))) x) q;
-- fix 4: H7 is stuck (Y's H3 lists its item); the rest finishes, and it's reported until it's resolved
insert into r(label, ok, detail) select 'fix 4: H7 (another place uses its item) → stuck, not an error; nothing of it deleted', x = 'items_in_use 1', x from (
  select pg_temp.val(format('select public.purge_household(%L, %L) ->> %L', pg_temp.id('DM'), pg_temp.id('H7'), 'stuck')) || ' ' ||
         (select count(*) from public.households where id = pg_temp.id('H7')) x) q;
reset role;
insert into r(label, ok, detail) select 'fix 4: … recorded as stuck, still left, and every other place done: purged_at is set', x = 'H7 H7 true', x from (
  select (select string_agg(pg_temp.lbl(p), ' ') from account_deletions d, unnest(d.places_stuck) p where d.id = pg_temp.id('DM')) || ' ' ||
         (select string_agg(pg_temp.lbl(t.p::uuid), ' ') from jsonb_array_elements_text(public.account_deletion_state(pg_temp.id('DM')) -> 'places_left') t(p)) || ' ' ||
         (select (purged_at is not null)::text from account_deletions where id = pg_temp.id('DM')) x) q;
set local role service_role;
insert into r(label, ok, detail) select 'fix 4: … so Clerk, the objects and complete can be stamped', x = '||', x from (
  select pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('DM'), 'clerk')) || '|' ||
         pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('DM'), 'objects')) || '|' ||
         pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('DM'), 'complete')) x) q;
insert into r(label, ok, detail) select 'fix 4: … and the daily job still reports it, with the stuck place', x = '1 1', x from (
  select pg_temp.val($q$ select count(*) from public.account_deletions_due() j where j ->> 'deletion_id' = pg_temp.id('DM')::text $q$) || ' ' ||
         pg_temp.val($q$ select max(jsonb_array_length(j -> 'places_stuck')) from public.account_deletions_due() j where j ->> 'deletion_id' = pg_temp.id('DM')::text $q$) x) q;
reset role;
insert into r(label, ok, detail) select 'fix 4: the "no coming back" guard holds within the 24 h', x = '42501', x from (
  select pg_temp.try($q$ insert into public.users (clerk_id, email) values ('fx103_clerk_m', 'fx103.m.again@example.invalid') $q$) x) q;
update account_deletions set completed_at = now() - interval '25 hours' where id = pg_temp.id('DM');
set local role service_role;
insert into r(label, ok, detail) select 'fix 4: 24 h after complete, clerk_id is cleared though H7 is still stuck (and still reported)', x = 'null 1', x from (
  select pg_temp.val($q$ select coalesce(max(j ->> 'clerk_id'), 'null') || ' ' || count(*) from public.account_deletions_due() j where j ->> 'deletion_id' = pg_temp.id('DM')::text $q$) x) q;
reset role;
delete from list_items where household_id = pg_temp.id('H3') and catalog_item_id = pg_temp.id('ci7');
set local role service_role;
insert into r(label, ok, detail) select 'fix 4: resolved (H3 no longer lists it) → the next try purges H7; it leaves the stuck list', false, x from (
  select pg_temp.val(format('select (public.purge_household(%L, %L) ? %L)::text', pg_temp.id('DM'), pg_temp.id('H7'), 'stuck')) x) q;
reset role;
update r set detail = detail || ' ' || (select count(*) from public.households where id = pg_temp.id('H7')) || ' ' ||
                      (select cardinality(places_stuck) from account_deletions where id = pg_temp.id('DM')) where n = (select max(n) from r);
update r set ok = (detail = 'false 0 0') where n = (select max(n) from r);
set local role service_role;
insert into r(label, ok, detail) select 'fix 4: … its folders are listed (reported again); once removed, the daily job stops reporting M', x = '1 0', x from (
  select pg_temp.val($q$ select count(*) from public.account_deletions_due() j where j ->> 'deletion_id' = pg_temp.id('DM')::text $q$) || ' ' ||
         pg_temp.try(format('select public.account_deletion_mark(%L, %L)', pg_temp.id('DM'), 'objects')) ||
         pg_temp.val($q$ select count(*) from public.account_deletions_due() j where j ->> 'deletion_id' = pg_temp.id('DM')::text $q$) x) q;
reset role;
-- fix 1, two members of one place deleting: the lock makes the second wait and plan with the first gone. One session
-- can't run two at once; it shows the outcome the lock guarantees: M went first and handed H6 to K, so K's plan purges it
insert into r(label, ok, detail) select 'fix 1: after M, H6 is K''s (owner row, created_by) and K''s plan purges it (nobody left)', x = 'K K H6:purge', x from (
  select pg_temp.lbl((select user_id from household_members where household_id = pg_temp.id('H6') and role = 'owner' and deleted_at is null)) || ' ' ||
         pg_temp.lbl((select created_by from households where id = pg_temp.id('H6'))) || ' ' ||
         (select string_agg(pg_temp.lbl(p.household_id) || ':' || p.outcome, ' ') from public.account_deletion_plan(pg_temp.id('K')) p) x) q;
set local role service_role;
insert into r(label, ok, detail) select 'fix 1: K deletes (the screen showed H6)', x = '', x from (
  select pg_temp.try($q$ select public.delete_account_begin('fx103_clerk_k', false, array[pg_temp.id('H6')]) $q$) x) q;
reset role;
insert into v select 'DK', id from account_deletions where user_id = pg_temp.id('K');
set local role service_role;
insert into r(label, ok, detail) select 'fix 1: … H6 purges: no place is left behind, owned by a closed account', false, x from (
  select pg_temp.try(format('select public.purge_household(%L, %L)', pg_temp.id('DK'), pg_temp.id('H6'))) x) q;
reset role;
update r set detail = detail || ' ' || (select count(*) from public.households where id = pg_temp.id('H6')) where n = (select max(n) from r);
update r set ok = (detail = ' 0') where n = (select max(n) from r);

-- ── the result: RAISE rolls every write back ──
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'104 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
