-- 091_list_items_deleted_via.sql
-- Dan's ruling 2026-11-29 (on 090's Part 1 report): "Wrap up isn't a removal. Keep stamping deleted_by on rows
-- archive_trip_items drops, but exclude Wrap-up archival from get_list_removals' results (and so from the arrival
-- line and the live ghost). Removals by a person's own action only."
--
-- WHY
--   090 stamps deleted_by on every soft delete, Wrap up's archive included, and get_list_removals returned the
--   pending rows a Wrap up dropped (not rolled forward) as removals by the person who wrapped up. A trigger can't
--   tell which statement fired it, so the row has to say how it left the list.
--
-- WHAT (additive; one existing body changes: archive_trip_items' two archiving updates also set deleted_via)
--   §1 list_items.deleted_via text null, check in ('remove', 'wrap_up'): how the row left the list. Null while
--      live, and for rows removed before 091 (no backfill).
--   §2 list_items_stamp_deleted_by() (090's trigger function) also stamps deleted_via on the live → deleted edge:
--      'wrap_up' only when the statement itself wrote 'wrap_up' AND the writer is not a client role (current_user
--      not authenticated / anon — inside a security definer function it is the owner; trg_list_items_picked_by_guard's
--      test), else 'remove'; null on a revive; kept otherwise (a client can't write or rewrite it). deleted_by is
--      stamped exactly as in 090.
--      SECURITY INVOKER now (090 made it definer): inside a definer function current_user is always the owner, so
--      the client test needs the invoker's role — a client's PATCH runs it as authenticated, archive_trip_items (a
--      definer function) as its owner. It calls only get_current_user_id() (definer; EXECUTE to authenticated) and
--      writes only NEW. A trigger function needs no EXECUTE grant to fire; still revoked from everyone.
--      (A first draft signalled Wrap up with a transaction-local setting; replaced before any apply, so the marker
--      is the row's own write and nothing depends on a setting's lifetime inside nested definer functions.)
--   §3 archive_trip_items: 090's body (md5 09e2a183…) with `deleted_via = 'wrap_up'` added to its two archiving
--      updates. Old clients wrap up through this same RPC (online and the offline queue's flush), so they are
--      marked too. Signature, security definer, search_path ('public', 'extensions') and ACL unchanged.
--   §4 get_list_removals: 090's body plus `and li.deleted_via is distinct from 'wrap_up'`. Same signature, ACL.
--
-- FIXTURE: as the owner inside `savepoint fixture` … `rollback to savepoint fixture` (090's pattern). Nothing
--   survives; the closing SELECT reads fixture_rows back as 0.
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to
--   zxwtxjjmssykhqrghouf), never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`.
--   Then the closing SELECT and the ledger row (dev only). Run as postgres. Needs 090.
-- PROD (NOT APPLIED): with 090, in order 090 → 091, BEFORE the one-add client. Read back by object as on dev.
-- ROLLBACK: 091_rollback.sql (puts back 090's three bodies and drops deleted_via).
--
-- APPLIED ON DEV 2026-11-30 01:06 UTC (Claude Code, the CLI linked to zxwtxjjmssykhqrghouf, which_db
--   7642734024280108049). Before it: three parse checks caught (a) a fixture error of mine (the first Wrap up kept
--   only one row, so later checks hit archived rows) and (b) a real one — a SECURITY DEFINER stamp function sees
--   current_user = owner, so a client could have claimed 'wrap_up'; fixed by making it SECURITY INVOKER. Then a clean
--   parse check, a canary wanting 6 fixture checks failed "091 fixture: 5 checks passed, want 6", and the real run.
--   Closing SELECT: committed · via_col text/YES · via_check 1 · trigger_on · list_items_stamp_deleted_by
--   cc6224af4bc4b8fa511c08bb1f35642b (invoker, ACL '') · archive_trip_items 9759058741ea85950e0514d9c26cd2ef
--   (ACL authenticated=EXECUTE, unchanged) · get_list_removals 33190616bbd9f04aa5209a9d1b7f98ef (ACL
--   authenticated=EXECUTE) · list_items ACL / RLS / 4 policies (5eee2395…) and remove / adjust / get_list_items
--   bodies unchanged · fixture_rows 0. All three bodies = this file's. Ledger 20261130010625
--   091_list_items_deleted_via. NOT ON PROD.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '091: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '091: run as postgres — current_user is %', current_user;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_by')
     or not exists (select 1 from pg_trigger where tgname = 'trg_list_items_stamp_deleted_by' and tgrelid = 'public.list_items'::regclass) then
    raise exception '091: 090 is not on this database (deleted_by / its trigger missing)';
  end if;
  -- 090's bodies (or 091's already: a re-run).
  if (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.archive_trip_items(uuid, uuid[])'))
       not in ('09e2a183f4e8b128d59d478e9a54bbdf')
     and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_via') then
    raise exception '091: archive_trip_items is not the body 091 was written against (09e2a183…)';
  end if;
end
$preflight$;

-- ═══ §1 the column ═══════════════════════════════════════════════════════════════════════════
alter table public.list_items add column if not exists deleted_via text null;
do $chk$
begin
  if not exists (select 1 from pg_constraint where conname = 'list_items_deleted_via_check' and conrelid = 'public.list_items'::regclass) then
    alter table public.list_items add constraint list_items_deleted_via_check check (deleted_via in ('remove', 'wrap_up'));
  end if;
end
$chk$;
comment on column public.list_items.deleted_via is
  '091: how the row left the list — ''wrap_up'' (archive_trip_items: a Wrap up dropped it), else ''remove'' (a person took it off). Stamped by trg_list_items_stamp_deleted_by with deleted_by; null while live or for rows removed before 091; never written by a client.';

-- ═══ §2 the stamp ════════════════════════════════════════════════════════════════════════════
create or replace function public.list_items_stamp_deleted_by()
returns trigger
language plpgsql
security invoker
set search_path to ''
as $function$
declare
  -- 091: only a definer function (archive_trip_items) may say a row left at Wrap up; a client's value never counts.
  v_via text := case when new.deleted_via = 'wrap_up' and current_user not in ('authenticated', 'anon') then 'wrap_up' else 'remove' end;
begin
  if tg_op = 'INSERT' then
    new.deleted_by := case when new.deleted_at is not null then public.get_current_user_id() end;
    new.deleted_via := case when new.deleted_at is not null then v_via end;
  elsif old.deleted_at is null and new.deleted_at is not null then
    new.deleted_by := public.get_current_user_id();   -- live → deleted: the JWT's user (null without one)
    new.deleted_via := v_via;                         -- 091: Wrap up's archive, or a person's removal
  elsif old.deleted_at is not null and new.deleted_at is null then
    new.deleted_by := null;                           -- a revive: a new need, nobody removed it
    new.deleted_via := null;
  else
    new.deleted_by := old.deleted_by;                 -- nobody rewrites them
    new.deleted_via := old.deleted_via;
  end if;
  return new;
end;
$function$;
revoke all on function public.list_items_stamp_deleted_by() from public, anon, authenticated, service_role;

-- ═══ §3 archive_trip_items marks its own rows ═════════════════════════════════════════════════
create or replace function public.archive_trip_items(p_household_id uuid, p_keep_item_ids uuid[])
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_item_id uuid;
begin
  if not is_member_of(p_household_id) then
    raise exception 'archive_trip_items: not a member of household %', p_household_id using errcode = '42501';
  end if;

  -- Archive all bought items (091: deleted_via 'wrap_up' — a Wrap up, not a removal; kept by the stamp trigger)
  update list_items
  set deleted_at = now(), deleted_via = 'wrap_up'
  where household_id = p_household_id
    and status = 'bought'
    and deleted_at is null;

  -- Archive pending items NOT in the keep list
  update list_items
  set deleted_at = now(), deleted_via = 'wrap_up'
  where household_id = p_household_id
    and status = 'pending'
    and deleted_at is null
    and (
      array_length(p_keep_item_ids, 1) is null
      or id != all(p_keep_item_ids)
    );

  -- 080: clear contributor badges, except on rolled items
  -- Archived rows lose attribution (a re-add starts fresh); rolled rows
  -- (p_keep_item_ids) keep it, and close_cycle carries it forward (079)
  delete from list_item_contributors
  where list_item_id in (
    select id from list_items
    where household_id = p_household_id
  )
    and (
      array_length(p_keep_item_ids, 1) is null
      or list_item_id != all(p_keep_item_ids)
    );

end;
$function$;

-- ═══ §4 the removals read leaves Wrap up out ═════════════════════════════════════════════════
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
     and li.deleted_via is distinct from 'wrap_up'   -- 091: Wrap up isn't a removal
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
                   and column_name = 'deleted_via' and data_type = 'text' and is_nullable = 'YES') then
    v_bad := v_bad || 'deleted_via column'::text;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'list_items_deleted_via_check') then
    v_bad := v_bad || 'deleted_via check'::text;
  end if;
  select * into v_p from pg_proc where oid = to_regprocedure('public.archive_trip_items(uuid, uuid[])');
  if not v_p.prosecdef or v_p.proconfig is distinct from array['search_path=public, extensions']
     or (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
           from aclexplode(v_p.proacl) a where a.grantee <> v_p.proowner) <> 'authenticated=EXECUTE' then
    v_bad := v_bad || 'archive_trip_items: secdef / search_path / ACL changed'::text;
  end if;
  select * into v_p from pg_proc where oid = to_regprocedure('public.get_list_removals(uuid, timestamp with time zone)');
  if not v_p.prosecdef or v_p.proconfig is distinct from array['search_path=""']
     or (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
           from aclexplode(v_p.proacl) a where a.grantee <> v_p.proowner) <> 'authenticated=EXECUTE' then
    v_bad := v_bad || 'get_list_removals: secdef / search_path / ACL'::text;
  end if;
  select * into v_p from pg_proc where oid = to_regprocedure('public.list_items_stamp_deleted_by()');
  if v_p.prosecdef or v_p.proconfig is distinct from array['search_path=""']
     or exists (select 1 from aclexplode(v_p.proacl) a where a.grantee <> v_p.proowner) then
    v_bad := v_bad || 'list_items_stamp_deleted_by: invoker / search_path / ACL'::text;
  end if;
  if cardinality(v_bad) > 0 then raise exception '091 VERIFY failed: %', v_bad; end if;
end
$verify$;

-- ═══ FIXTURE (rolled back) ═══════════════════════════════════════════════════════════════════
savepoint fixture;

do $fixture$
declare
  v_tag text := '091-fixture-' || gen_random_uuid()::text;
  v_a uuid; v_b uuid;
  v_hh uuid;
  v_i uuid[] := array[]::uuid[];
  v_id uuid;
  v_ca text; v_cb text;
  v_n integer;
  v_ok integer := 0;
  v_li public.list_items%rowtype;
begin
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-a', v_tag || '-a@fixture.invalid', '091 Alpha') returning id into v_a;
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-b', v_tag || '-b@fixture.invalid', '091 Bravo') returning id into v_b;
  insert into public.households (name, created_by) values (v_tag, v_a) returning id into v_hh;
  insert into public.household_members (household_id, user_id) values (v_hh, v_a), (v_hh, v_b);
  for v_n in 1..6 loop
    insert into public.catalog_items (name, category, is_global, household_id, created_by)
    values (v_tag || '-item-' || v_n, 'Produce', false, v_hh, v_a) returning id into v_id;
    v_i := v_i || v_id;
  end loop;
  v_ca := json_build_object('sub', v_tag || '-a', 'role', 'authenticated')::text;
  v_cb := json_build_object('sub', v_tag || '-b', 'role', 'authenticated')::text;
  perform set_config('request.jwt.claims', v_ca, true);
  execute 'set local role authenticated';
  for v_n in 1..6 loop perform public.adjust_list_item_quantity(v_hh, v_i[v_n], 1); end loop;
  execute 'reset role';

  -- (1) B wraps up: i1 bought, i3 dropped; i2, i4, i5, i6 rolled (kept) → i1 / i3 deleted_by B, deleted_via
  --     'wrap_up'; the kept rows live and unmarked.
  update public.list_items set status = 'bought' where household_id = v_hh and catalog_item_id = v_i[1];
  perform set_config('request.jwt.claims', v_cb, true);
  execute 'set local role authenticated';
  perform public.archive_trip_items(v_hh, array(select id from public.list_items where household_id = v_hh
                                                  and catalog_item_id = any(array[v_i[2], v_i[4], v_i[5], v_i[6]])));
  execute 'reset role';
  if (select count(*) from public.list_items where household_id = v_hh and catalog_item_id = any(array[v_i[1], v_i[3]])
        and deleted_at is not null and deleted_by = v_b and deleted_via = 'wrap_up') <> 2
     or exists (select 1 from public.list_items where household_id = v_hh and catalog_item_id = any(array[v_i[2], v_i[4], v_i[5], v_i[6]])
                  and (deleted_at is not null or deleted_via is not null or deleted_by is not null)) then
    raise exception '091 fixture (1): the Wrap up was not stamped wrap_up / by B (or touched a kept row)';
  end if;
  v_ok := v_ok + 1;

  -- (2) after the archive, in the same transaction, B removes i4 → 'remove' (nothing carries over).
  execute 'set local role authenticated';
  perform public.remove_list_item(v_hh, v_i[4]);
  execute 'reset role';
  select * into v_li from public.list_items where household_id = v_hh and catalog_item_id = v_i[4];
  if v_li.deleted_by is distinct from v_b or v_li.deleted_via is distinct from 'remove' then
    raise exception '091 fixture (2): a removal after the archive → % / %', v_li.deleted_by, v_li.deleted_via;
  end if;
  v_ok := v_ok + 1;

  -- (3) a client PATCH (removeFromList) is a removal, and can't claim Wrap up or rewrite either column.
  execute 'set local role authenticated';
  update public.list_items set deleted_at = now(), deleted_via = 'wrap_up' where household_id = v_hh and catalog_item_id = v_i[5] and deleted_at is null;
  update public.list_items set deleted_via = 'remove' where household_id = v_hh and catalog_item_id = v_i[3];
  execute 'reset role';
  if (select deleted_via from public.list_items where household_id = v_hh and catalog_item_id = v_i[5]) is distinct from 'remove'
     or (select deleted_by from public.list_items where household_id = v_hh and catalog_item_id = v_i[5]) is distinct from v_b   -- invoker still stamps the JWT user
     or (select deleted_via from public.list_items where household_id = v_hh and catalog_item_id = v_i[3]) is distinct from 'wrap_up' then
    raise exception '091 fixture (3): a client wrote deleted_via';
  end if;
  v_ok := v_ok + 1;

  -- (4) get_list_removals (as A): i4 and i5 (B's removals); not i3 (dropped at Wrap up), not i1 (bought).
  perform set_config('request.jwt.claims', v_ca, true);
  execute 'set local role authenticated';
  if (select array_agg(r.catalog_item_id order by r.catalog_item_id) from public.get_list_removals(v_hh, now() - interval '1 hour') r)
       is distinct from (select array_agg(x order by x) from unnest(array[v_i[4], v_i[5]]) x) then
    execute 'reset role';
    raise exception '091 fixture (4): the read is not exactly B''s two removals';
  end if;
  execute 'reset role';
  v_ok := v_ok + 1;

  -- (5) a revive clears both: A adds i3 back.
  execute 'set local role authenticated';
  perform public.adjust_list_item_quantity(v_hh, v_i[3], 1);
  execute 'reset role';
  select * into v_li from public.list_items where household_id = v_hh and catalog_item_id = v_i[3];
  if v_li.deleted_at is not null or v_li.deleted_by is not null or v_li.deleted_via is not null then
    raise exception '091 fixture (5): a revive kept deleted_by / deleted_via';
  end if;
  v_ok := v_ok + 1;

  raise warning '091 fixture: % checks passed', v_ok;
  if v_ok <> 5 then raise exception '091 fixture: % checks passed, want 5', v_ok; end if;
end
$fixture$;

rollback to savepoint fixture;

commit;

-- ═══ CLOSING VERIFY — one row (read-only) ════════════════════════════════════════════════════
-- Expected: copy 'committed' · via_col 'text/YES' · via_check 1 · trigger_on true · the three md5s = the file's
--   bodies (stamp, archive, removals) · archive_acl 'authenticated=EXECUTE' · removals_acl 'authenticated=EXECUTE' ·
--   stamp_acl '' · stamp_secdef false (invoker) · list_items ACL / RLS / 4 policies (5eee2395…) unchanged · remove_list_item ad4c6c7b… ·
--   adjust_list_item_quantity 51141803… · get_list_items_for_household a504014b… (unchanged) · fixture_rows 0.
-- After the parse-check copy: copy 'rolled back' · via_col null · archive_md5 09e2a183… · fixture_rows 0.
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
            from aclexplode(p.proacl) a where a.grantee <> p.proowner) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('list_items_stamp_deleted_by', 'archive_trip_items', 'get_list_removals', 'remove_list_item',
                       'adjust_list_item_quantity', 'get_list_items_for_household')
)
select
  (select system_identifier from pg_control_system())::text                                        as which_db,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_via')
       then 'committed' else 'rolled back' end                                                      as copy,
  (select data_type || '/' || is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_via')   as via_col,
  (select count(*) from pg_constraint where conname = 'list_items_deleted_via_check')               as via_check,
  exists (select 1 from pg_trigger where tgname = 'trg_list_items_stamp_deleted_by' and tgenabled = 'O') as trigger_on,
  (select body from f where proname = 'list_items_stamp_deleted_by')                               as stamp_md5,
  (select acl from f where proname = 'list_items_stamp_deleted_by')                                as stamp_acl,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.list_items_stamp_deleted_by()'))  as stamp_secdef,
  (select body from f where proname = 'archive_trip_items')                                        as archive_md5,
  (select acl from f where proname = 'archive_trip_items')                                         as archive_acl,
  (select body from f where proname = 'get_list_removals')                                         as removals_md5,
  (select acl from f where proname = 'get_list_removals')                                          as removals_acl,
  (select array_to_string(array(select x::text from unnest(relacl) x order by 1), ',') from pg_class where oid = 'public.list_items'::regclass) as list_items_acl,
  (select relrowsecurity from pg_class where oid = 'public.list_items'::regclass)                  as rls,
  (select count(*) from pg_policy where polrelid = 'public.list_items'::regclass)                  as policies,
  (select md5(string_agg(pl.polname || '|' || pl.polcmd::text || '|' || pl.polpermissive::text || '|' || array_to_string(pl.polroles::regrole[]::text[], ',')
            || '|' || coalesce(pg_get_expr(pl.polqual, pl.polrelid), '') || '|' || coalesce(pg_get_expr(pl.polwithcheck, pl.polrelid), ''), E'\n' order by pl.polname))
     from pg_policy pl where pl.polrelid = 'public.list_items'::regclass)                          as policy_md5,
  (select body from f where proname = 'remove_list_item')                                          as remove_md5,
  (select body from f where proname = 'adjust_list_item_quantity')                                 as adjust_md5,
  (select body from f where proname = 'get_list_items_for_household')                              as get_list_md5,
  (select count(*) from public.users where clerk_id like '091-fixture-%')
  + (select count(*) from public.households where name like '091-fixture-%')                      as fixture_rows;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '091_list_items_deleted_via'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '091_list_items_deleted_via');
