-- 095_proofs.sql — the 095 fixtures (prompt 9ce3884 Part 3), by SQL with real dev users' JWT sessions (pool users
-- A, A2 of Harness A; B of Harness B; C of Harness C; D of Harness D). One transaction that ends by RAISING its
-- results, so every write rolls back. Dev only. Run (under the house lock):
--   supabase db query --remote --yes -f migrations/095_proofs.sql
-- Before 095 is applied, paste 095's body (between its begin; and commit;) at the marked line.
-- Cases: (1) Cassy's — three guests of a standalone event who share no home: no email anywhere in any of their
-- answers but the caller's own; (2) a household event — host members see each other whole, a guest sees first name +
-- place; (3) two guests who share a home see each other whole, and the event's creator sees them first name only;
-- (4) homes unchanged — a home's members see each other whole.
-- Result on 2026-12-06: with 095's body inline (not yet applied) 15/15 pass; against 094's function (the control)
-- 6/15 (Cassy's three views and the raw answer leak the other guests' emails); after applying 095 on dev, 15/15.
begin;
-- @@ 095 body here when it is not yet applied @@
create temp table who(label text primary key, uid uuid, clerk text, email text, full_name text);
insert into who select 'A',  u.id, u.clerk_id, u.email, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A';
insert into who select 'A2', u.id, u.clerk_id, u.email, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'bed555d7-a56a-4dcd-a33b-12a1803c6b55' and hm.deleted_at is null and u.full_name = 'Harness A2';
insert into who select 'B',  u.id, u.clerk_id, u.email, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = 'c5efe7a7-35ed-4422-9cb1-e08118bdea34' and hm.deleted_at is null limit 1;
insert into who select 'C',  u.id, u.clerk_id, u.email, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '8a80f811-a0e4-49d6-9720-0c86d042b6fb' and hm.deleted_at is null limit 1;
insert into who select 'D',  u.id, u.clerk_id, u.email, u.full_name from users u join household_members hm on hm.user_id = u.id
  where hm.household_id = '83258dab-6875-4c83-bb17-2a78c345a6c0' and hm.deleted_at is null limit 1;
create temp table r(n serial, label text, ok boolean, detail text);
create temp table v(k text primary key, val text);
insert into v values ('H', 'bed555d7-a56a-4dcd-a33b-12a1803c6b55');
grant select on who to authenticated;
grant select, insert, update on r, v to authenticated;
grant usage, select on sequence r_n_seq to authenticated;
create function pg_temp.as_(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select clerk from who where label = p), 'role', 'authenticated')::text, true) $$;
-- The profiles answer as the current caller, as JSON with the emails / clerk ids marked (never printed).
create function pg_temp.prof(e uuid) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'who', coalesce((select label from who where uid = p.user_id), '?'), 'via_host', p.via_host, 'name', p.full_name, 'place', p.place_name,
    'email', p.email is not null, 'clerk', p.clerk_id is not null, 'at', coalesce(p.email, '') ~ '@' or coalesce(p.full_name, '') ~ '@')), '[]'::jsonb)
  from get_household_member_profiles(e) p $$;
-- whole(prof, label): that member came back whole (email + clerk id); bare(prof, label): first name only, no email,
-- no clerk id, no '@' anywhere.
create function pg_temp.whole(j jsonb, l text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(j) x where x->>'who' = l and (x->>'email')::boolean and (x->>'clerk')::boolean) $$;
create function pg_temp.bare(j jsonb, l text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(j) x where x->>'who' = l)
     and not exists (select 1 from jsonb_array_elements(j) x where x->>'who' = l
       and ((x->>'email')::boolean or (x->>'clerk')::boolean or (x->>'at')::boolean or coalesce(x->>'name', '') ~ ' ')) $$;
grant execute on function pg_temp.prof(uuid), pg_temp.whole(jsonb, text), pg_temp.bare(jsonb, text) to authenticated;
insert into r(label, ok, detail) select 'setup: pool users A, A2, B, C, D found', count(*) = 5, string_agg(label, ',') from who;
insert into r(label, ok, detail) select 'setup: B, C, D share no home (live members of a common kind=home household: none)',
  not exists (select 1 from household_members a join household_members b on b.household_id = a.household_id and b.user_id <> a.user_id
    join households h on h.id = a.household_id and h.kind = 'home' and h.deleted_at is null
    where a.user_id in (select uid from who where label in ('B','C','D')) and b.user_id in (select uid from who where label in ('B','C','D'))
      and a.deleted_at is null and b.deleted_at is null), null;

-- ── (1) Cassy's case: B makes a standalone event; C and D join by invite ──
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$
declare e uuid;
begin
  e := create_event('FX Cassy party', current_date + 20, current_date + 20, null, '{}'::jsonb);
  insert into v values ('eS', e::text);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'B'), 'FXS' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'B'), 'FXT' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('codeS1', (select code from household_invites where household_id = e and code like 'FXS%' limit 1));
  insert into v values ('codeS2', (select code from household_invites where household_id = e and code like 'FXT%' limit 1));
end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ begin perform join_household((select val from v where k = 'codeS1')); end $$;
reset role; select pg_temp.as_('D'); set local role authenticated;
do $$ begin perform join_household((select val from v where k = 'codeS2')); end $$;
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eS'));
begin insert into r(label, ok, detail) values ('Cassy (B, the creator): C and D first name only, no email, no clerk id; B''s own row whole',
  jsonb_array_length(j) = 3 and pg_temp.bare(j, 'C') and pg_temp.bare(j, 'D') and pg_temp.whole(j, 'B'), j::text); end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eS'));
begin insert into r(label, ok, detail) values ('Cassy (C, a guest): B and D first name only, no email, no clerk id; C''s own row whole',
  jsonb_array_length(j) = 3 and pg_temp.bare(j, 'B') and pg_temp.bare(j, 'D') and pg_temp.whole(j, 'C'), j::text); end $$;
reset role; select pg_temp.as_('D'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eS'));
begin insert into r(label, ok, detail) values ('Cassy (D, a guest): B and C first name only, no email, no clerk id; D''s own row whole',
  jsonb_array_length(j) = 3 and pg_temp.bare(j, 'B') and pg_temp.bare(j, 'C') and pg_temp.whole(j, 'D'), j::text); end $$;
-- the raw answer, as C: the only email in it is C's own
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ declare n int;
begin
  select count(*) into n from get_household_member_profiles((select val::uuid from v where k = 'eS')) p
    where p.email is not null and p.email <> (select email from who where label = 'C');
  insert into r(label, ok, detail) values ('Cassy (C): no email in the raw answer but C''s own', n = 0, 'others'' emails ' || n);
end $$;

-- ── (2) a household event: hosted by Harness A (A, A2), C a guest ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$
declare h uuid := (select val::uuid from v where k = 'H'); e uuid;
begin
  e := create_event('FX household feast', current_date + 30, current_date + 31, h, '{}'::jsonb);
  insert into v values ('eH', e::text);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'A'), 'FXU' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('codeH', (select code from household_invites where household_id = e and code like 'FXU%' limit 1));
end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ begin perform join_household((select val from v where k = 'codeH')); end $$;
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eH'));
begin insert into r(label, ok, detail) values ('household event (A, host member): A2 whole (they share Harness A); C, the guest, first name only',
  pg_temp.whole(j, 'A2') and pg_temp.whole(j, 'A') and pg_temp.bare(j, 'C'), j::text); end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eH'));
begin insert into r(label, ok, detail) values ('household event (A2, host member): A whole; C first name only',
  pg_temp.whole(j, 'A') and pg_temp.whole(j, 'A2') and pg_temp.bare(j, 'C'), j::text); end $$;
reset role; select pg_temp.as_('C'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eH'));
begin insert into r(label, ok, detail) values ('household event (C, a guest): A and A2 first name + place (Harness A), no email, no clerk id',
  pg_temp.bare(j, 'A') and pg_temp.bare(j, 'A2') and pg_temp.whole(j, 'C')
    and (select bool_and(x->>'place' = 'Harness A') from jsonb_array_elements(j) x where (x->>'via_host')::boolean)
    and (select count(*) from jsonb_array_elements(j) x where (x->>'via_host')::boolean) = 2, j::text); end $$;

-- ── (3) two guests who share a home: B makes a standalone event; A and A2 join it as guests ──
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$
declare e uuid;
begin
  e := create_event('FX B picnic', current_date + 40, current_date + 40, null, '{}'::jsonb);
  insert into v values ('eG', e::text);
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'B'), 'FXV' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into household_invites (household_id, created_by, code, expires_at)
    values (e, (select uid from who where label = 'B'), 'FXW' || upper(substr(md5(random()::text), 1, 5)), now() + interval '1 day');
  insert into v values ('codeG1', (select code from household_invites where household_id = e and code like 'FXV%' limit 1));
  insert into v values ('codeG2', (select code from household_invites where household_id = e and code like 'FXW%' limit 1));
end $$;
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ begin perform join_household((select val from v where k = 'codeG1')); end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ begin perform join_household((select val from v where k = 'codeG2')); end $$;
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eG'));
begin insert into r(label, ok, detail) values ('two guests who share a home (A): A2 whole; B, who shares no home with A, first name only',
  jsonb_array_length(j) = 3 and pg_temp.whole(j, 'A2') and pg_temp.bare(j, 'B'), j::text); end $$;
reset role; select pg_temp.as_('A2'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eG'));
begin insert into r(label, ok, detail) values ('two guests who share a home (A2): A whole; B first name only',
  pg_temp.whole(j, 'A') and pg_temp.bare(j, 'B'), j::text); end $$;
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'eG'));
begin insert into r(label, ok, detail) values ('two guests who share a home (B, the creator): A and A2 first name only',
  pg_temp.bare(j, 'A') and pg_temp.bare(j, 'A2') and pg_temp.whole(j, 'B'), j::text); end $$;

-- ── (4) homes unchanged ──
reset role; select pg_temp.as_('A'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof((select val::uuid from v where k = 'H'));
begin insert into r(label, ok, detail) values ('home (A at Harness A): every member whole, full names as stored, no via_host rows',
  jsonb_array_length(j) >= 2 and (select bool_and((x->>'email')::boolean and (x->>'clerk')::boolean and not (x->>'via_host')::boolean) from jsonb_array_elements(j) x)
    and (select bool_and(x->>'name' = (select full_name from who where label = x->>'who')) from jsonb_array_elements(j) x where x->>'who' <> '?'), j::text); end $$;
reset role; select pg_temp.as_('B'); set local role authenticated;
do $$ declare j jsonb := pg_temp.prof('c5efe7a7-35ed-4422-9cb1-e08118bdea34');
begin insert into r(label, ok, detail) values ('home (B at Harness B): every member whole',
  jsonb_array_length(j) >= 1 and (select bool_and((x->>'email')::boolean and (x->>'clerk')::boolean) from jsonb_array_elements(j) x), j::text); end $$;
-- a non-member still refused
reset role; select pg_temp.as_('D'); set local role authenticated;
do $$ begin
  begin
    perform get_household_member_profiles((select val::uuid from v where k = 'H'));
    insert into r(label, ok, detail) values ('a non-member (D at Harness A) is refused, 42501', false, 'answered');
  exception when insufficient_privilege then
    insert into r(label, ok, detail) values ('a non-member (D at Harness A) is refused, 42501', true, sqlerrm);
  end;
end $$;

reset role;
do $$ begin raise exception 'FXRESULTS %/% pass · fails: % · picked: %',
  (select count(*) filter (where ok) from r), (select count(*) from r),
  coalesce((select string_agg(n || ' ' || left(label, 60) || ' | ' || left(coalesce(detail, ''), 300), ' ;; ' order by n) from r where not ok), 'none'),
  coalesce((select string_agg(n || ' ' || left(coalesce(detail, ''), 700), ' ;; ' order by n) from r where n between 1 and 0), '-'); end $$;
