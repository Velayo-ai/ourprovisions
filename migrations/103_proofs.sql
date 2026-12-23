-- 103_proofs.sql — the created_by lock (103_created_by_lock). One transaction that ends by RAISING its results, so
-- every write rolls back. Dev only, under the house lock:
--   npx --no-install supabase db query --linked -f <this file, with 103's body spliced in at the marker before 103 is
--   applied; as it is after>
-- FIXTURES ARE INVENTED PEOPLE (users rows made here, rolled back; Dan's rule: never a real account):
--   A  "Ambrosefx Test"  owner of home H and standalone event S; created_by of household event E (hosted by H)
--   B  "Bettinafx Test"  member of H and S
--   C  "Cyrusfx Test"    a member of nothing here
-- Before 103 is applied, proof 2 shows the hole on 096's body (B makes themselves H's owner); after, it is skipped.
-- Prod: never run (it creates users). Prod's proof is the read-back plus 103_prodcheck.sql (user-free).
begin;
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
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'fx103_clerk_' || lower(p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.owner_of(k text) returns text language sql security definer as $$
  select coalesce((select v2.k from public.households h join v v2 on v2.id = h.created_by where h.id = pg_temp.id($1)), 'other') $$;
grant execute on function pg_temp.owner_of(text) to authenticated, anon, service_role;
create function pg_temp.is_096() returns boolean language sql as $$
  select md5(replace(prosrc, E'\r', '')) = '8ab09ffae6fc85cb6536ad9078ca95ce'
    from pg_proc where oid = 'public.households_lock_event_columns()'::regprocedure $$;

-- ── fixtures (postgres) ──
insert into v select k, gen_random_uuid() from unnest(array['A','B','C','H','S','E']) k;
insert into v values ('pre096', case when pg_temp.is_096() then gen_random_uuid() end);
insert into users (id, clerk_id, email, full_name)
select id, 'fx103_clerk_' || lower(k), 'fx103.' || lower(k) || '@example.invalid',
       case k when 'A' then 'Ambrosefx Test' when 'B' then 'Bettinafx Test' else 'Cyrusfx Test' end
  from v where k in ('A','B','C');
insert into households (id, name, created_by) values (pg_temp.id('H'), 'FX103 Home', pg_temp.id('A'));
insert into households (id, name, created_by, kind, host_household_id, starts_on, ends_on) values
  (pg_temp.id('S'), 'FX103 Standalone', pg_temp.id('A'), 'event', null,           current_date + 5, current_date + 6),
  (pg_temp.id('E'), 'FX103 Hosted',     pg_temp.id('A'), 'event', pg_temp.id('H'), current_date + 5, current_date + 6);
insert into household_members (household_id, user_id, role, joined_at) values
  (pg_temp.id('H'), pg_temp.id('A'), 'owner',  now() - interval '10 days'),
  (pg_temp.id('H'), pg_temp.id('B'), 'member', now() - interval '9 days'),
  (pg_temp.id('S'), pg_temp.id('A'), 'owner',  now() - interval '3 days'),
  (pg_temp.id('S'), pg_temp.id('B'), 'member', now() - interval '2 days');
insert into r(label, ok, detail) select '1 setup: 3 invented people, 3 places, all created by A',
  (select count(*) from users where clerk_id like 'fx103_clerk_%') = 3
  and (select count(*) from households where name like 'FX103 %' and created_by = pg_temp.id('A')) = 3, '';

-- ── 2. the hole, on 096's body (only before 103 is applied) ──
select pg_temp.as_('B'); set local role authenticated;
insert into r(label, ok, detail) select '2 before 103 (096 body; skipped once applied): B, a member, PATCHes H''s created_by to themselves',
  case when pg_temp.id('pre096') is null then true else x = '' end,
  case when pg_temp.id('pre096') is null then 'skipped: 103 already applied' else x end from (
  select case when pg_temp.id('pre096') is null then 'skip'
              else pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('H'))) end x) q;
reset role;
insert into r(label, ok, detail) select '2b ...and it lands: H''s owner is now B (the hole is real; skipped once applied)',
  case when pg_temp.id('pre096') is null then true else x = 'B' end,
  case when pg_temp.id('pre096') is null then 'skipped: 103 already applied' else x end from (
  select pg_temp.owner_of('H') x) q;
update households set created_by = pg_temp.id('A') where id = pg_temp.id('H');

-- @@ 103 body here when it is not yet applied @@

-- ── 3. the body ──
insert into r(label, ok, detail) select '3 the lock now names created_by; invoker, search_path "", ACL postgres only', x = 'true invoker search_path="" {postgres=X/postgres}', x from (
  select (prosrc like '%new.created_by is distinct from old.created_by%')::text || ' '
         || case when prosecdef then 'definer' else 'invoker' end || ' ' || array_to_string(proconfig, ';') || ' ' || proacl::text x
    from pg_proc where oid = 'public.households_lock_event_columns()'::regprocedure) q;
insert into r(label, ok, detail) select '3b the trigger: every update, every row, on households', x = 'true', x from (
  select coalesce((select (pg_get_triggerdef(t.oid) = 'CREATE TRIGGER trg_households_lock_event_columns BEFORE UPDATE ON public.households FOR EACH ROW EXECUTE FUNCTION households_lock_event_columns()')::text
    from pg_trigger t where t.tgrelid = 'public.households'::regclass and t.tgname = 'trg_households_lock_event_columns'), 'missing') x) q;

-- ── 4. client roles can't move it ──
select pg_temp.as_('B'); set local role authenticated;
insert into r(label, ok, detail) select '4 B (member) → created_by on home H: refused 42501', x = '42501', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('H'))) x) q;
insert into r(label, ok, detail) select '4b B (member) → created_by on standalone event S: refused 42501', x = '42501', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('S'))) x) q;
insert into r(label, ok, detail) select '4c B (host member) → created_by on hosted event E: refused 42501', x = '42501', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('E'))) x) q;
insert into r(label, ok, detail) select '4d B → created_by null on H: refused 42501', x = '42501', x from (
  select pg_temp.try(format('update public.households set created_by = null where id = %L', pg_temp.id('H'))) x) q;
-- ── 5. the edits the app makes still work ──
insert into r(label, ok, detail) select '5 B renames H, sets its budget goal and banner (the app''s three PATCHes)', x = '  ', x from (
  select pg_temp.try(format('update public.households set name = %L where id = %L', 'FX103 Home renamed', pg_temp.id('H'))) || ' '
      || pg_temp.try(format('update public.households set budget_goal = 150 where id = %L', pg_temp.id('H'))) || ' '
      || pg_temp.try(format('update public.households set photo_zoom = 120, photo_position_x = 40, banner_wordmark = %L where id = %L', 'small', pg_temp.id('H'))) x) q;
insert into r(label, ok, detail) select '5b a PATCH that sends created_by unchanged is not refused', x = '', x from (
  select pg_temp.try(format('update public.households set name = %L, created_by = %L where id = %L', 'FX103 Home', pg_temp.id('A'), pg_temp.id('H'))) x) q;
-- ── 6. the older locks still hold ──
insert into r(label, ok, detail) select '6 B → kind on H, combined_view on E: still 42501', x = '42501 42501', x from (
  select pg_temp.try(format('update public.households set kind = %L where id = %L', 'event', pg_temp.id('H'))) || ' '
      || pg_temp.try(format('update public.households set combined_view = %L where id = %L', 'never', pg_temp.id('E'))) x) q;
reset role;
select pg_temp.as_('A'); set local role authenticated;
insert into r(label, ok, detail) select '7 A, the owner, can''t PATCH it either (only a function moves it)', x = '42501', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('H'))) x) q;
reset role;
select pg_temp.as_('C'); set local role authenticated;
insert into r(label, ok, detail) select '8 C (not a member): the PATCH reaches no row (RLS), nothing changes', x = '', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('C'), pg_temp.id('H'))) x) q;
reset role;
insert into r(label, ok, detail) select '9 after every client try: H, S, E still created by A; H''s name and goal took',
  x = 'A A A FX103 Home 150', x from (
  select pg_temp.owner_of('H') || ' ' || pg_temp.owner_of('S') || ' ' || pg_temp.owner_of('E') || ' '
         || (select name || ' ' || budget_goal::int from households where id = pg_temp.id('H')) x) q;
-- ── 10. the server's paths stay open ──
set local role service_role;
insert into r(label, ok, detail) select '10 service_role (the Edge Function) can move it', x = '', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('S'))) x) q;
reset role;
insert into r(label, ok, detail) select '10b postgres (a security definer function''s current_user) can move it', x = '', x from (
  select pg_temp.try(format('update public.households set created_by = %L where id = %L', pg_temp.id('B'), pg_temp.id('H'))) x) q;
insert into r(label, ok, detail) select '10c ...and both landed', x = 'B B', x from (
  select pg_temp.owner_of('H') || ' ' || pg_temp.owner_of('S') x) q;

-- ── the result: RAISE rolls every write back ──
do $$
declare v_t text; v_ok int; v_n int;
begin
  select string_agg(format('%s %s %s%s', r.n, case when r.ok then 'PASS' else 'FAIL' end, r.label, case when r.ok or coalesce(r.detail, '') = '' then '' else '  [' || r.detail || ']' end), E'\n' order by r.n),
         count(*) filter (where r.ok), count(*) into v_t, v_ok, v_n from r;
  raise exception E'103 proofs: %/% \n%', v_ok, v_n, v_t;
end $$;
