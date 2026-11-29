-- 090_list_items_deleted_by.sql
-- One add → dev promotion (Dan's prompt 2026-11-29: "Migration 090, deleted_by (additive only)").
--
-- WHY
--   The one-add List shows other people's changes in place. Adds carry added_by; removals carried nobody
--   (list_items had no deleted_by, list_item_events logs checks only), so a removal by someone else could only
--   read "Removed", and the List couldn't tell a member's own removal on another phone from someone else's.
--   With deleted_by the client names the remover ("Paige removed this"), says nothing for the member's own
--   removals on any device, and can tell a member arriving on the List who took what off while they were away.
--
-- WHAT (additive only — no existing function body, policy or grant changes)
--   §1 list_items.deleted_by uuid null references users(id) (NO ACTION, as added_by / checked_by / asks.deleted_by).
--      No backfill: rows removed before 090 stay unnamed (null), and the client shows nothing for them.
--   §2 list_items_stamp_deleted_by(), a BEFORE INSERT OR UPDATE trigger on list_items (087's asks pattern):
--        live → deleted (old.deleted_at null, new not null): deleted_by := get_current_user_id() — the JWT's user,
--          null without one (service role, sweeps);
--        deleted → live (a revive, any path): deleted_by := null;
--        anything else: deleted_by := old.deleted_by — nobody rewrites it;
--        INSERT: the JWT's user if the row is inserted already deleted, else null.
--      A client can't forge it: authenticated has UPDATE on list_items (table grant, unchanged), but whatever it
--      sends for deleted_by is overwritten here. security definer, search_path '' (087); no EXECUTE for anyone.
--   §3 get_list_removals(p_household_id, p_since) → (catalog_item_id, name, category, deleted_by, deleted_at):
--      this household's rows taken off the list (deleted_at > greatest(p_since, now() − 30 days); p_since null
--      → the last 24 h), still removed (a revived row isn't in it), status 'pending' when removed (a bought
--      row archived at Wrap up was bought, not removed), catalog item live. Newest first, at most 200.
--      Members only (42501). security definer, search_path ''. EXECUTE to authenticated only.
--
-- EVERY PATH THAT SOFT-DELETES A LIST ROW (dev, read 2026-11-29 from pg_proc + src/) — all stamped by §2:
--   1. remove_list_item (RPC) — the feeder's − to 0 via 2, the List's remove, harness tidies.
--   2. adjust_list_item_quantity at ≤ 0 → perform remove_list_item (Q3), in the caller's transaction.
--   3. Meal un-plan / takeMealOffList zeroing (lib/mealLinks → adjust_list_item_quantity −n) → 2.
--   4. delete-meal (useProvisions deleteMeal → removeMealFromList → takeMealOffList) → 3.
--   5. decrement_meal_from_list (RPC, the legacy meal decrement) → perform remove_list_item.
--   6. removeFromList (client): PATCH list_items set deleted_at — a direct column update, no RPC.
--   7. clearAll (client): PATCH list_items set deleted_at for the whole household's live list.
--   8. archive_trip_items (Wrap up): bought rows + the pending rows not rolled over → the person wrapping up.
--      (Bought rows are stamped too; get_list_removals leaves them out.)
--   9. delete_household: every row of the place (stamped; nothing reads it — the place is gone).
--   Not a soft delete: delete_custom_catalog_item hard-deletes the item's list rows (nothing to name).
--   WHY A TRIGGER, NOT EACH FUNCTION: 6 and 7 are direct client updates (phones on older JS too), and 2–5 all
--   end in remove_list_item; one trigger covers every path, present and future, and no body changes.
--   REVIVES (all clear it through §2's deleted → live edge, the same edge trg_list_items_resurrect fires on):
--   adjust_list_item_quantity (+), insert_list_item, add_meal_to_list, land_ask_picks, close_cycle.
--
-- SQLSTATES: 42501 not a member (get_list_removals).
-- GRANTS: list_items table grants, RLS and policies unchanged (read back below). get_list_removals: revoke from
--   public, anon, authenticated, service_role; EXECUTE to authenticated. list_items_stamp_deleted_by: revoked
--   from all (a trigger fires without it).
-- FIXTURE: as the owner inside `savepoint fixture` … `rollback to savepoint fixture` (085/087/088/089's pattern):
--   every path above that a SQL caller can drive, as `authenticated` with a fixture JWT. Nothing survives; the
--   closing SELECT reads fixture_rows back as 0.
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to
--   zxwtxjjmssykhqrghouf), never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`.
--   Then the closing SELECT and the ledger row (dev only). Run as postgres. Idempotent: add column if not exists,
--   create or replace, drop trigger if exists.
-- PROD (NOT APPLIED — for the experiment's prod promotion, later): apply 090 on prod BEFORE the one-add client
--   (the flag-on client calls get_list_removals; a flag-off client never does, and the trigger is invisible to
--   it, so 090 is safe on prod ahead of any client). Read back by object as on dev: the column, the two function
--   bodies (md5 below), ACLs, the trigger on, list_items grants / RLS / policies unchanged, fixture_rows 0.
--   Prod's read-only role can't read the ledger; the object read-back is the proof there.
-- ROLLBACK: 090_rollback.sql. Revert the client first (the flag-on client calls get_list_removals).
--
-- APPLIED ON DEV 2026-11-29 23:51 UTC (Claude Code, the CLI linked to zxwtxjjmssykhqrghouf, which_db
--   7642734024280108049): parse check first (rolled back, fixture_rows 0), a canary copy wanting 15 fixture checks
--   failed "090 fixture: 14 checks passed, want 15", then the real run. Closing SELECT: committed · col uuid/YES ·
--   col_fk 1 · trigger_on true · list_items_stamp_deleted_by 02f326bda9752f2a86cf1ec0dbc9d9d7, ACL '', secdef + "" ·
--   get_list_removals d87039c4cd65574c7f38835193103a72, ACL authenticated=EXECUTE, secdef + "" · list_items ACL,
--   RLS, 4 policies (5eee2395…) and remove / adjust / get_list_items / archive bodies unchanged · stamped_rows 0 ·
--   fixture_rows 0. Both bodies = this file's (md5 of the text between the $function$ quotes). Ledger
--   20261129235118 090_list_items_deleted_by. NOT ON PROD.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '090: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '090: run as postgres — current_user is %', current_user;
  end if;
  if to_regprocedure('public.get_current_user_id()') is null then
    raise exception '090: get_current_user_id() missing';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_list_items_resurrect' and tgrelid = 'public.list_items'::regclass) then
    raise exception '090: trg_list_items_resurrect missing';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items'
               and column_name = 'deleted_by' and data_type <> 'uuid') then
    raise exception '090: list_items.deleted_by exists with another type';
  end if;
end
$preflight$;

-- ═══ §1 the column ═══════════════════════════════════════════════════════════════════════════
alter table public.list_items add column if not exists deleted_by uuid null references public.users(id);
comment on column public.list_items.deleted_by is
  '090: who took the row off the list — stamped from the JWT by trg_list_items_stamp_deleted_by on the live → deleted edge, cleared on a revive, never written by a client. Null for rows removed before 090 or without a JWT user.';

-- ═══ §2 the stamp ════════════════════════════════════════════════════════════════════════════
create or replace function public.list_items_stamp_deleted_by()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' then
    new.deleted_by := case when new.deleted_at is not null then public.get_current_user_id() end;
  elsif old.deleted_at is null and new.deleted_at is not null then
    new.deleted_by := public.get_current_user_id();   -- live → deleted: the JWT's user (null without one)
  elsif old.deleted_at is not null and new.deleted_at is null then
    new.deleted_by := null;                           -- a revive: a new need, nobody removed it
  else
    new.deleted_by := old.deleted_by;                 -- nobody rewrites it
  end if;
  return new;
end;
$function$;
revoke all on function public.list_items_stamp_deleted_by() from public, anon, authenticated, service_role;

drop trigger if exists trg_list_items_stamp_deleted_by on public.list_items;
create trigger trg_list_items_stamp_deleted_by
  before insert or update on public.list_items
  for each row execute function public.list_items_stamp_deleted_by();

-- ═══ §3 the removals read ════════════════════════════════════════════════════════════════════
create or replace function public.get_list_removals(p_household_id uuid, p_since timestamptz default null)
returns table (catalog_item_id uuid, name text, category text, deleted_by uuid, deleted_at timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $function$
#variable_conflict use_column
begin
  if p_household_id is null or not public.is_member_of(p_household_id) then
    raise exception 'get_list_removals: not a member of household %', p_household_id using errcode = '42501';
  end if;
  return query
  select li.catalog_item_id, ci.name, ci.category, li.deleted_by, li.deleted_at
    from public.list_items li
    join public.catalog_items ci on ci.id = li.catalog_item_id
   where li.household_id = p_household_id
     and li.deleted_at is not null
     and li.deleted_at > greatest(coalesce(p_since, now() - interval '24 hours'), now() - interval '30 days')
     and li.status = 'pending'
     and ci.deleted_at is null
   order by li.deleted_at desc
   limit 200;
end;
$function$;
revoke all on function public.get_list_removals(uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.get_list_removals(uuid, timestamptz) to authenticated;

notify pgrst, 'reload schema';

-- ═══ VERIFY (inside the transaction) ═════════════════════════════════════════════════════════
do $verify$
declare
  v_bad text[] := array[]::text[];
  v_p   pg_proc%rowtype;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items'
                   and column_name = 'deleted_by' and data_type = 'uuid' and is_nullable = 'YES') then
    v_bad := v_bad || 'deleted_by column'::text;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.list_items'::regclass and contype = 'f'
                   and confrelid = 'public.users'::regclass
                   and conkey = array[(select attnum from pg_attribute where attrelid = 'public.list_items'::regclass and attname = 'deleted_by')]) then
    v_bad := v_bad || 'deleted_by FK'::text;
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_list_items_stamp_deleted_by' and tgrelid = 'public.list_items'::regclass and tgenabled = 'O') then
    v_bad := v_bad || 'trigger'::text;
  end if;
  select * into v_p from pg_proc where oid = to_regprocedure('public.get_list_removals(uuid, timestamp with time zone)');
  if v_p.oid is null or not v_p.prosecdef or v_p.proconfig is distinct from array['search_path=""'] then
    v_bad := v_bad || 'get_list_removals: secdef / search_path'::text;
  end if;
  if (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
        from aclexplode(v_p.proacl) a where a.grantee <> v_p.proowner) <> 'authenticated=EXECUTE' then
    v_bad := v_bad || 'get_list_removals: ACL'::text;
  end if;
  select * into v_p from pg_proc where oid = to_regprocedure('public.list_items_stamp_deleted_by()');
  if not v_p.prosecdef or v_p.proconfig is distinct from array['search_path=""']
     or exists (select 1 from aclexplode(v_p.proacl) a where a.grantee <> v_p.proowner) then
    v_bad := v_bad || 'list_items_stamp_deleted_by: secdef / search_path / ACL'::text;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.list_items'::regclass) then
    v_bad := v_bad || 'list_items RLS off'::text;
  end if;
  if cardinality(v_bad) > 0 then raise exception '090 VERIFY failed: %', v_bad; end if;
  raise warning '090 body list_items_stamp_deleted_by %', (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.list_items_stamp_deleted_by()'));
  raise warning '090 body get_list_removals %', (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.get_list_removals(uuid, timestamp with time zone)'));
end
$verify$;

-- ═══ FIXTURE (rolled back) ═══════════════════════════════════════════════════════════════════
savepoint fixture;

do $fixture$
declare
  v_tag  text := '090-fixture-' || gen_random_uuid()::text;
  v_a uuid; v_b uuid; v_c uuid;            -- A and B members of hh; C of hh2 only
  v_hh uuid; v_hh2 uuid;
  v_i  uuid[] := array[]::uuid[];          -- i1..i10 live custom items of hh
  v_id uuid;
  v_ca text; v_cb text; v_cc text;
  v_n  integer;
  v_ok integer := 0;
  v_li public.list_items%rowtype;
  v_cnt integer;
  v_t0 timestamptz;
begin
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-a', v_tag || '-a@fixture.invalid', '090 Alpha') returning id into v_a;
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-b', v_tag || '-b@fixture.invalid', '090 Bravo') returning id into v_b;
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-c', v_tag || '-c@fixture.invalid', '090 Charlie') returning id into v_c;
  insert into public.households (name, created_by) values (v_tag, v_a) returning id into v_hh;
  insert into public.households (name, created_by) values (v_tag || '-other', v_c) returning id into v_hh2;
  insert into public.household_members (household_id, user_id) values (v_hh, v_a), (v_hh, v_b), (v_hh2, v_c);
  for v_n in 1..10 loop
    insert into public.catalog_items (name, category, is_global, household_id, created_by)
    values (v_tag || '-item-' || v_n, 'Produce', false, v_hh, v_a) returning id into v_id;
    v_i := v_i || v_id;
  end loop;
  v_ca := json_build_object('sub', v_tag || '-a', 'role', 'authenticated')::text;
  v_cb := json_build_object('sub', v_tag || '-b', 'role', 'authenticated')::text;
  v_cc := json_build_object('sub', v_tag || '-c', 'role', 'authenticated')::text;
  perform set_config('request.jwt.claims', v_ca, true);
  if public.get_current_user_id() is distinct from v_a then raise exception '090 fixture: impersonation failed'; end if;

  -- A puts i1..i8 on the list (adjust +1, the app's add), as authenticated.
  execute 'set local role authenticated';
  for v_n in 1..8 loop perform public.adjust_list_item_quantity(v_hh, v_i[v_n], 1); end loop;
  execute 'reset role';
  if exists (select 1 from public.list_items where household_id = v_hh and deleted_by is not null) then
    raise exception '090 fixture (0): a new row carries deleted_by';
  end if;
  v_ok := v_ok + 1;

  -- (1) path 1: A removes i1 through remove_list_item → deleted_by A.
  execute 'set local role authenticated';
  perform public.remove_list_item(v_hh, v_i[1]);
  execute 'reset role';
  select * into v_li from public.list_items where household_id = v_hh and catalog_item_id = v_i[1];
  if v_li.deleted_at is null or v_li.deleted_by is distinct from v_a then raise exception '090 fixture (1): remove_list_item → %', v_li.deleted_by; end if;
  v_ok := v_ok + 1;

  -- (2) path 2: B takes i2 to 0 with adjust −1 → deleted_by B.
  perform set_config('request.jwt.claims', v_cb, true);
  execute 'set local role authenticated';
  perform public.adjust_list_item_quantity(v_hh, v_i[2], -1);
  execute 'reset role';
  select * into v_li from public.list_items where household_id = v_hh and catalog_item_id = v_i[2];
  if v_li.deleted_at is null or v_li.deleted_by is distinct from v_b then raise exception '090 fixture (2): adjust at 0 → %', v_li.deleted_by; end if;
  v_ok := v_ok + 1;

  -- (3) a revive clears it: B adds i1 back (adjust +1 on A's removed row) → live, deleted_by null.
  execute 'set local role authenticated';
  perform public.adjust_list_item_quantity(v_hh, v_i[1], 1);
  execute 'reset role';
  select * into v_li from public.list_items where household_id = v_hh and catalog_item_id = v_i[1];
  if v_li.deleted_at is not null or v_li.deleted_by is not null then raise exception '090 fixture (3): revive → % / %', v_li.deleted_at, v_li.deleted_by; end if;
  v_ok := v_ok + 1;

  -- (4) path 6: B's removeFromList — a direct PATCH of deleted_at as authenticated (RLS on) → deleted_by B.
  execute 'set local role authenticated';
  update public.list_items set deleted_at = now() where household_id = v_hh and catalog_item_id = v_i[3] and deleted_at is null;
  execute 'reset role';
  select * into v_li from public.list_items where household_id = v_hh and catalog_item_id = v_i[3];
  if v_li.deleted_at is null or v_li.deleted_by is distinct from v_b then raise exception '090 fixture (4): client PATCH → %', v_li.deleted_by; end if;
  v_ok := v_ok + 1;

  -- (5) forging: B sends deleted_by = A on its own removal, and later rewrites A's name onto i3 → B both times.
  execute 'set local role authenticated';
  update public.list_items set deleted_at = now(), deleted_by = v_a where household_id = v_hh and catalog_item_id = v_i[4] and deleted_at is null;
  update public.list_items set deleted_by = v_a where household_id = v_hh and catalog_item_id = v_i[3];
  update public.list_items set deleted_by = v_a where household_id = v_hh and catalog_item_id = v_i[5];   -- a live row
  execute 'reset role';
  if (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[4]) is distinct from v_b
     or (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[3]) is distinct from v_b
     or (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[5]) is not null then
    raise exception '090 fixture (5): a client wrote deleted_by';
  end if;
  v_ok := v_ok + 1;

  -- (6) a direct revive (deleted_at = null, as the old client's revive) clears it too.
  execute 'set local role authenticated';
  update public.list_items set deleted_at = null, quantity = 1, status = 'pending' where household_id = v_hh and catalog_item_id = v_i[4];
  execute 'reset role';
  if (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[4]) is not null then
    raise exception '090 fixture (6): a direct revive kept deleted_by';
  end if;
  v_ok := v_ok + 1;

  -- (7) path 8: A wraps up keeping i5: i6 bought, i4 / i7 / i8 pending not kept → all deleted_by A.
  perform set_config('request.jwt.claims', v_ca, true);
  update public.list_items set status = 'bought' where household_id = v_hh and catalog_item_id = v_i[6];
  execute 'set local role authenticated';
  perform public.archive_trip_items(v_hh, array[(select id from public.list_items where household_id = v_hh and catalog_item_id = v_i[5])]);
  execute 'reset role';
  select count(*) into v_cnt from public.list_items
   where household_id = v_hh and catalog_item_id = any(array[v_i[4], v_i[6], v_i[7], v_i[8], v_i[1]]) and deleted_at is not null and deleted_by = v_a;
  if v_cnt <> 5 or (select deleted_at from public.list_items where household_id = v_hh and catalog_item_id = v_i[5]) is not null then
    raise exception '090 fixture (7): archive_trip_items stamped % of 5 (or the kept row went)', v_cnt;
  end if;
  v_ok := v_ok + 1;

  -- (8) path 7 shape: clearAll — a bulk PATCH of the live list as authenticated (i5 left) → deleted_by B.
  perform set_config('request.jwt.claims', v_cb, true);
  execute 'set local role authenticated';
  update public.list_items set deleted_at = now() where household_id = v_hh and deleted_at is null;
  execute 'reset role';
  if (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[5]) is distinct from v_b then
    raise exception '090 fixture (8): clearAll did not stamp B';
  end if;
  v_ok := v_ok + 1;

  -- (9) no JWT user (service role, a sweep) → null.
  perform set_config('request.jwt.claims', v_ca, true);
  execute 'set local role authenticated';
  perform public.adjust_list_item_quantity(v_hh, v_i[9], 1);
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  update public.list_items set deleted_at = now() where household_id = v_hh and catalog_item_id = v_i[9];
  if (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[9]) is not null then
    raise exception '090 fixture (9): no JWT, yet deleted_by set';
  end if;
  v_ok := v_ok + 1;

  -- (10) an INSERT never takes a client's deleted_by; a row inserted live has none.
  perform set_config('request.jwt.claims', v_ca, true);
  insert into public.list_items (household_id, catalog_item_id, quantity, status, added_by, deleted_by)
  values (v_hh, v_i[10], 1, 'pending', v_a, v_b);
  if (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[10]) is not null then
    raise exception '090 fixture (10): an insert kept a client''s deleted_by';
  end if;
  v_ok := v_ok + 1;

  -- (11) get_list_removals as B: removed pending rows with their remover; not bought i6; not live i10; newest first.
  perform set_config('request.jwt.claims', v_cb, true);
  execute 'set local role authenticated';
  select count(*) into v_cnt from public.get_list_removals(v_hh, now() - interval '1 hour');
  execute 'reset role';
  -- removed + pending + live catalog: i1 (A, wrap-up), i2 (B), i3 (B), i4 (A), i5 (B), i7 (A), i8 (A), i9 (null)
  if v_cnt <> 8 then raise exception '090 fixture (11): get_list_removals returned % rows, want 8', v_cnt; end if;
  if exists (select 1 from public.get_list_removals(v_hh, now() - interval '1 hour') r where r.catalog_item_id in (v_i[6], v_i[10])) then
    raise exception '090 fixture (11): a bought or live row in the removals';
  end if;
  if (select r.deleted_by from public.get_list_removals(v_hh, now() - interval '1 hour') r where r.catalog_item_id = v_i[2]) is distinct from v_b
     or (select r.deleted_by from public.get_list_removals(v_hh, now() - interval '1 hour') r where r.catalog_item_id = v_i[7]) is distinct from v_a
     or (select r.deleted_by from public.get_list_removals(v_hh, now() - interval '1 hour') r where r.catalog_item_id = v_i[9]) is not null then
    raise exception '090 fixture (11): wrong remover in the read';
  end if;
  v_ok := v_ok + 1;

  -- (12) p_since: nothing after now; the 30-day floor.
  v_t0 := now() + interval '1 second';
  if exists (select 1 from public.get_list_removals(v_hh, v_t0)) then raise exception '090 fixture (12): p_since ignored'; end if;
  update public.list_items set deleted_at = now() - interval '31 days' where household_id = v_hh and catalog_item_id = v_i[3];
  if exists (select 1 from public.get_list_removals(v_hh, now() - interval '60 days') r where r.catalog_item_id = v_i[3]) then
    raise exception '090 fixture (12): a 31-day-old removal returned';
  end if;
  v_ok := v_ok + 1;

  -- (13) not a member → 42501; anon has no EXECUTE.
  perform set_config('request.jwt.claims', v_cc, true);
  begin
    execute 'set local role authenticated';
    perform public.get_list_removals(v_hh, null);
    execute 'reset role';
    raise exception '090 fixture (13): a non-member read the removals';
  exception when insufficient_privilege then execute 'reset role';
  end;
  if has_function_privilege('anon', 'public.get_list_removals(uuid, timestamp with time zone)', 'EXECUTE') then
    raise exception '090 fixture (13): anon can execute get_list_removals';
  end if;
  v_ok := v_ok + 1;

  raise warning '090 fixture: % checks passed', v_ok;
  if v_ok <> 14 then raise exception '090 fixture: % checks passed, want 14', v_ok; end if;
end
$fixture$;

rollback to savepoint fixture;

commit;

-- Which copy ran, in the Postgres log. Read-only.
do $which$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_by') then
    raise warning '090 COMMITTED — list_items.deleted_by present on %', (select system_identifier from pg_control_system());
  else
    raise warning '090 ROLLED BACK — parse check, nothing persisted on %', (select system_identifier from pg_control_system());
  end if;
end
$which$;

-- ═══ CLOSING VERIFY — one row (read-only; right after the commit) ═════════════════════════════
-- Expected: copy 'committed' · col 'uuid/YES' · col_fk 1 · trigger_on true · stamp_md5 / removals_md5 = the
--   "090 body" log lines · stamp_acl '' · removals_acl 'authenticated=EXECUTE' · both secdef + search_path "" ·
--   list_items_acl 'authenticated=arwd/postgres,postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres' ·
--   rls true · policies 4, policy_md5 5eee23951a6475a666c4fa523b8fd4d2 (unchanged) · remove_list_item
--   ad4c6c7b6db38f1701f88b7cbb2a3cb7 · adjust_list_item_quantity 511418033b7a5284aadd5257af06ee33 ·
--   get_list_items_for_household a504014b64b010cb2fb43653d8c7c26c · archive_trip_items
--   09e2a183f4e8b128d59d478e9a54bbdf (all four unchanged) · stamped_rows 0 (no backfill) · fixture_rows 0.
--   Dev which_db 7642734024280108049; prod 7606130613603586966.
-- After the parse-check copy: copy 'rolled back' · col null · trigger_on false · fixture_rows 0.
with f as (
  select p.proname, p.prosecdef and p.proconfig = array['search_path=""'] as secdef_sp,
         md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
            from aclexplode(p.proacl) a where a.grantee <> p.proowner) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('list_items_stamp_deleted_by', 'get_list_removals', 'remove_list_item', 'adjust_list_item_quantity',
                       'get_list_items_for_household', 'archive_trip_items')
)
select
  (select system_identifier from pg_control_system())::text                                        as which_db,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_by')
       then 'committed' else 'rolled back' end                                                      as copy,
  (select data_type || '/' || is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_by')    as col,
  (select count(*) from pg_constraint where conrelid = 'public.list_items'::regclass and contype = 'f' and confrelid = 'public.users'::regclass
     and pg_get_constraintdef(oid) like 'FOREIGN KEY (deleted_by)%')                                as col_fk,
  exists (select 1 from pg_trigger where tgname = 'trg_list_items_stamp_deleted_by' and tgenabled = 'O') as trigger_on,
  (select body from f where proname = 'list_items_stamp_deleted_by')                               as stamp_md5,
  (select acl from f where proname = 'list_items_stamp_deleted_by')                                as stamp_acl,
  (select secdef_sp from f where proname = 'list_items_stamp_deleted_by')                          as stamp_secdef_sp,
  (select body from f where proname = 'get_list_removals')                                         as removals_md5,
  (select acl from f where proname = 'get_list_removals')                                          as removals_acl,
  (select secdef_sp from f where proname = 'get_list_removals')                                    as removals_secdef_sp,
  (select array_to_string(array(select x::text from unnest(relacl) x order by 1), ',') from pg_class where oid = 'public.list_items'::regclass) as list_items_acl,
  (select relrowsecurity from pg_class where oid = 'public.list_items'::regclass)                  as rls,
  (select count(*) from pg_policy where polrelid = 'public.list_items'::regclass)                  as policies,
  (select md5(string_agg(pl.polname || '|' || pl.polcmd::text || '|' || pl.polpermissive::text || '|' || array_to_string(pl.polroles::regrole[]::text[], ',')
            || '|' || coalesce(pg_get_expr(pl.polqual, pl.polrelid), '') || '|' || coalesce(pg_get_expr(pl.polwithcheck, pl.polrelid), ''), E'\n' order by pl.polname))
     from pg_policy pl where pl.polrelid = 'public.list_items'::regclass)                          as policy_md5,
  (select body from f where proname = 'remove_list_item')                                          as remove_md5,
  (select body from f where proname = 'adjust_list_item_quantity')                                 as adjust_md5,
  (select body from f where proname = 'get_list_items_for_household')                              as get_list_md5,
  (select body from f where proname = 'archive_trip_items')                                        as archive_md5,
  -- (to_jsonb: this SELECT must also parse after the rolled-back copy, when the column doesn't exist)
  (select count(*) from public.list_items li where to_jsonb(li) ->> 'deleted_by' is not null)      as stamped_rows,
  (select count(*) from public.users where clerk_id like '090-fixture-%')
  + (select count(*) from public.households where name like '090-fixture-%')                      as fixture_rows;

-- LEDGER (dev only). The version is the apply time in UTC, like every other row in the ledger.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '090_list_items_deleted_by'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '090_list_items_deleted_by');
