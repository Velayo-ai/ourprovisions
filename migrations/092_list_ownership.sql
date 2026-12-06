-- 092_list_ownership.sql
-- Security fix for today's app (SPEC_events rev 5 §3 "Security in 092", items 3–4; Step 0 relay b65b71d #1 and #5).
-- Ships ahead of Events, on its own; Events slice 1 is 093.
--
-- WHY
--   (a) list_item_contributors' SELECT policy is `true`: any signed-in user reads every household's "Added by" rows.
--   (b) A member who knows another household's custom catalog_item_id can put it on their own list (insert_list_item,
--       or a direct INSERT / UPDATE of list_items) and read its name back through get_list_items_for_household
--       (a security definer join with no ownership filter).
--
-- WHAT (no client change; no new objects, no new grants)
--   §1 list_item_contributors:
--      contributors_visible_to_household (SELECT): `true` → membership through the parent row:
--        exists (select 1 from list_items li where li.id = list_item_id and is_member_of(li.household_id))
--      contributors_insert_own (INSERT): the inline household_members ⋈ users join → is_member_of(li.household_id).
--        Same meaning, plus is_member_of's two extra exclusions (a closed account, a soft-deleted household).
--        The user_id = caller half and `li.deleted_at is null` are unchanged.
--   §2 insert_list_item: the live dev body (md5 bedbc0a3…) with ONE block added after the membership check: the item
--      must be global or p_household_id's own, else 42501. Every other line identical. (The client no longer calls this
--      RPC — qtyCallers.test.js forbids it — but it is granted to authenticated, so it is a door.)
--   §3 get_list_items_for_household: the live dev body (md5 a504014b…) with ONE line added to the WHERE:
--      `and (ci.is_global or ci.household_id = p_household_id)`. A foreign custom row is filtered out, never named.
--      The stored body had CRLF line endings (an SQL-editor paste); it is stored with LF from here on, which is why
--      the read-back is md5(replace(prosrc, E'\r', '')).
--   §4 list_items_write (INSERT) and list_items_update (UPDATE) WITH CHECK: is_member_of(household_id) AND the same
--      ownership rule. NOT in the prompt; added because the client's direct upsert (useProvisions.js addWithPrice path)
--      and any REST INSERT / PATCH of catalog_item_id would otherwise keep (b) open. USING clauses unchanged.
--      The subquery reads catalog_items under its own RLS (is_global or is_member_of(household_id), no deleted_at
--      filter), so a check-off on a row whose custom item was soft-deleted still passes.
--   Already safe, unchanged: adjust_list_item_quantity (today's add) and land_ask_picks check is_global / ownership;
--   add_meal_to_list and close_cycle only copy the household's own rows. Dev had 0 cross-household custom rows in
--   list_items (live or deleted), meal_ingredients and household_staples before the apply.
--
-- FIXTURE: as the owner inside `savepoint fixture` … `rollback to savepoint fixture`. Nothing survives.
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to zxwtxjjmssykhqrghouf),
--   never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`. Run as postgres.
-- PROD (NOT APPLIED): first count cross-household custom rows on prod (must be 0, or decide first); then 092 through
--   the CLI; read back by object. No client change, so main doesn't move.
-- ROLLBACK: 092_rollback.sql.
--
-- APPLIED ON DEV 2026-12-06 03:04 UTC (Claude Code, the CLI linked to zxwtxjjmssykhqrghouf, which_db
--   7642734024280108049). Before it: a parse check (rolled back; closing SELECT read the old state: insert bedbc0a3…,
--   get a504014b…, contributors_select 'true') and a canary wanting 8 fixture checks failed "092 fixture: 7 checks
--   passed, want 8". Then the real run. Closing SELECT: insert_list_item 43cb8b6830750bcf0be3389896fc958b · get_list_items_
--   for_household 2cea2b9640491b41cd41ccc8d10f58b8 (both = this file's; ACL authenticated=EXECUTE, unchanged) ·
--   adjust 51141803… / land_ask_picks 9d80b8ab… unchanged · contributors SELECT / INSERT and list_items INSERT / UPDATE
--   WITH CHECK as §1 / §4 · 4 + 4 policies · fixture_rows 0. Ledger 20261206030422 092_list_ownership.
--   Proofs on real dev data as Harness A / A2 / B sessions (092_proofs.sql, rolled back by its own raise): B reads 0 of
--   the 107 contributor rows on dev; B refused A's custom item by insert_list_item, a direct INSERT and a PATCH (42501);
--   A's add, quantity, check-off, "Added by", meal add and Ask landing unchanged. NOT ON PROD.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '092: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '092: run as postgres — current_user is %', current_user;
  end if;
  -- The bodies 092 was written against (or 092's already: a re-run).
  if (select md5(replace(prosrc, E'\r', '')) from pg_proc
       where oid = to_regprocedure('public.insert_list_item(uuid, uuid, integer, text, uuid, uuid, numeric)'))
       not in ('bedbc0a36b73d35ab4294dafea415bc7', '43cb8b6830750bcf0be3389896fc958b') then
    raise exception '092: insert_list_item is not the body 092 was written against (bedbc0a3…)';
  end if;
  if (select md5(replace(prosrc, E'\r', '')) from pg_proc
       where oid = to_regprocedure('public.get_list_items_for_household(uuid)'))
       not in ('a504014b64b010cb2fb43653d8c7c26c', '2cea2b9640491b41cd41ccc8d10f58b8') then
    raise exception '092: get_list_items_for_household is not the body 092 was written against (a504014b…)';
  end if;
  -- Rows the new rule would hide or refuse: must be none (decide first if any).
  if exists (select 1 from public.list_items li join public.catalog_items ci on ci.id = li.catalog_item_id
              where not ci.is_global and ci.household_id is distinct from li.household_id) then
    raise exception '092: list_items holds another household''s custom item — resolve before applying';
  end if;
end
$preflight$;

-- ═══ §1 list_item_contributors: read and write by membership ═════════════════════════════════
alter policy contributors_visible_to_household on public.list_item_contributors
  using (exists (select 1 from public.list_items li
                  where li.id = list_item_contributors.list_item_id
                    and public.is_member_of(li.household_id)));

alter policy contributors_insert_own on public.list_item_contributors
  with check (
    user_id in (select users.id from public.users where users.clerk_id = (auth.jwt() ->> 'sub'))
    and exists (select 1 from public.list_items li
                 where li.id = list_item_contributors.list_item_id
                   and li.deleted_at is null
                   and public.is_member_of(li.household_id)));

-- ═══ §2 insert_list_item: global or this household's own ═════════════════════════════════════
CREATE OR REPLACE FUNCTION public.insert_list_item(p_household_id uuid, p_catalog_item_id uuid, p_quantity integer, p_status text, p_added_by uuid, p_cycle_id uuid DEFAULT NULL::uuid, p_price_per_unit numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_cycle_id uuid;
  v_id       uuid;
  v_caller   uuid;
BEGIN
  IF NOT is_member_of(p_household_id) THEN
    RAISE EXCEPTION 'insert_list_item: not a member of household %', p_household_id USING ERRCODE = '42501';
  END IF;
  -- 092: the item must be global or this household's own custom item.
  IF NOT EXISTS (SELECT 1 FROM catalog_items ci
                  WHERE ci.id = p_catalog_item_id
                    AND (ci.is_global OR ci.household_id = p_household_id)) THEN
    RAISE EXCEPTION 'insert_list_item: catalog item % is not global or owned by household %', p_catalog_item_id, p_household_id USING ERRCODE = '42501';
  END IF;
  -- 051: added_by is the caller. p_added_by stays in the signature (037) and
  -- is ignored.
  v_caller := get_current_user_id();

  -- Serialize per-household so two concurrent adds can't open two cycles.
  PERFORM pg_advisory_xact_lock(hashtext(p_household_id::text));

  -- Resolve the open cycle server-side (p_cycle_id = hint only).
  IF p_cycle_id IS NOT NULL THEN
    SELECT id INTO v_cycle_id FROM provision_cycles
      WHERE id = p_cycle_id AND household_id = p_household_id
        AND closed_at IS NULL AND deleted_at IS NULL;
  END IF;
  IF v_cycle_id IS NULL THEN
    SELECT id INTO v_cycle_id FROM provision_cycles
      WHERE household_id = p_household_id
        AND closed_at IS NULL AND deleted_at IS NULL
      ORDER BY started_at DESC LIMIT 1;
  END IF;
  IF v_cycle_id IS NULL THEN
    INSERT INTO provision_cycles (household_id, cycle_type, created_by)
      VALUES (p_household_id, 'planned', v_caller)
      RETURNING id INTO v_cycle_id;
  END IF;

  INSERT INTO list_items (
    household_id, catalog_item_id, quantity, status,
    added_by, cycle_id, price_per_unit
  )
  VALUES (
    p_household_id, p_catalog_item_id, p_quantity, p_status,
    v_caller, v_cycle_id, p_price_per_unit
  )
  ON CONFLICT (household_id, catalog_item_id)
  DO UPDATE SET
    quantity       = EXCLUDED.quantity,
    status         = 'pending',
    deleted_at     = NULL,
    cycle_id       = v_cycle_id,
    price_per_unit = COALESCE(EXCLUDED.price_per_unit, list_items.price_per_unit),
    updated_at     = now()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

-- ═══ §3 get_list_items_for_household: never name another household's custom item ═══════════════
CREATE OR REPLACE FUNCTION public.get_list_items_for_household(p_household_id uuid)
 RETURNS TABLE(id uuid, catalog_item_id uuid, quantity integer, price_per_unit numeric, status text, added_by uuid, name text, category text, is_staple boolean, picked_by_labels text[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  if not is_member_of(p_household_id) then
    raise exception 'get_list_items_for_household: not a member of household %', p_household_id using errcode = '42501';
  end if;

  return query
  select
    li.id, li.catalog_item_id, li.quantity, li.price_per_unit,
    li.status, li.added_by,
    ci.name, ci.category,
    exists (
      select 1 from household_staples hs
      where hs.household_id = p_household_id
        and hs.catalog_item_id = ci.id
    ) as is_staple,
    li.picked_by_labels
  from list_items li
  join catalog_items ci on ci.id = li.catalog_item_id
  where li.household_id = p_household_id
    and li.deleted_at is null
    and li.status in ('pending','bought')
    and ci.deleted_at is null
    and (ci.is_global or ci.household_id = p_household_id);   -- 092: never another household's custom item
end;
$function$;

-- ═══ §4 list_items INSERT / UPDATE: the same ownership rule on direct writes ═══════════════════
alter policy list_items_write on public.list_items
  with check (
    public.is_member_of(household_id)
    and exists (select 1 from public.catalog_items ci
                 where ci.id = list_items.catalog_item_id
                   and (ci.is_global or ci.household_id = list_items.household_id)));

alter policy list_items_update on public.list_items
  with check (
    public.is_member_of(household_id)
    and exists (select 1 from public.catalog_items ci
                 where ci.id = list_items.catalog_item_id
                   and (ci.is_global or ci.household_id = list_items.household_id)));

-- ═══ VERIFY (in the transaction) ═════════════════════════════════════════════════════════════
do $verify$
declare
  v_p pg_proc%rowtype;
  v_bad text[] := array[]::text[];
  v_acl text;
begin
  foreach v_acl in array array['public.insert_list_item(uuid, uuid, integer, text, uuid, uuid, numeric)',
                               'public.get_list_items_for_household(uuid)'] loop
    select * into v_p from pg_proc where oid = to_regprocedure(v_acl);
    if not v_p.prosecdef
       or (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
             from aclexplode(v_p.proacl) a where a.grantee <> v_p.proowner) <> 'authenticated=EXECUTE' then
      v_bad := v_bad || (v_acl || ': secdef / ACL')::text;
    end if;
  end loop;
  if (select pg_get_expr(polqual, polrelid) from pg_policy
       where polrelid = 'public.list_item_contributors'::regclass and polname = 'contributors_visible_to_household') = 'true' then
    v_bad := v_bad || 'contributors SELECT still true'::text;
  end if;
  if cardinality(v_bad) > 0 then raise exception '092 VERIFY failed: %', v_bad; end if;
end
$verify$;

-- ═══ FIXTURE (rolled back) ═══════════════════════════════════════════════════════════════════
savepoint fixture;

do $fixture$
declare
  v_tag text := '092-fixture-' || gen_random_uuid()::text;
  v_a uuid; v_b uuid;
  v_ha uuid; v_hb uuid;
  v_ca_item uuid; v_cb_item uuid; v_global uuid;
  v_li uuid;
  v_ja text; v_jb text;
  v_n integer;
  v_ok integer := 0;
  v_refused boolean;
begin
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-a', v_tag || '-a@fixture.invalid', '092 Alpha') returning id into v_a;
  insert into public.users (clerk_id, email, full_name) values (v_tag || '-b', v_tag || '-b@fixture.invalid', '092 Bravo') returning id into v_b;
  insert into public.households (name, created_by) values (v_tag || '-A', v_a) returning id into v_ha;
  insert into public.households (name, created_by) values (v_tag || '-B', v_b) returning id into v_hb;
  insert into public.household_members (household_id, user_id) values (v_ha, v_a), (v_hb, v_b);
  insert into public.catalog_items (name, category, is_global, household_id, created_by)
    values (v_tag || '-a-custom', 'Produce', false, v_ha, v_a) returning id into v_ca_item;
  insert into public.catalog_items (name, category, is_global, household_id, created_by)
    values (v_tag || '-b-custom', 'Produce', false, v_hb, v_b) returning id into v_cb_item;
  select id into v_global from public.catalog_items where is_global and deleted_at is null order by id limit 1;
  v_ja := json_build_object('sub', v_tag || '-a', 'role', 'authenticated')::text;
  v_jb := json_build_object('sub', v_tag || '-b', 'role', 'authenticated')::text;

  -- A adds its own custom item and a global one (today's add, then the old RPC): both land.
  perform set_config('request.jwt.claims', v_ja, true);
  execute 'set local role authenticated';
  perform public.adjust_list_item_quantity(v_ha, v_ca_item, 1);
  perform public.insert_list_item(v_ha, v_global, 1, 'pending', null);
  select count(*) into v_n from public.get_list_items_for_household(v_ha);
  execute 'reset role';
  if v_n <> 2 then raise exception '092 fixture (1): A''s list has % rows, want 2', v_n; end if;
  v_ok := v_ok + 1;
  select id into v_li from public.list_items where household_id = v_ha and catalog_item_id = v_ca_item;
  if not exists (select 1 from public.list_item_contributors where list_item_id = v_li) then
    insert into public.list_item_contributors (list_item_id, user_id) values (v_li, v_a);
  end if;

  -- (2) A reads its own contributor rows.
  execute 'set local role authenticated';
  select count(*) into v_n from public.list_item_contributors where list_item_id = v_li;
  execute 'reset role';
  if v_n < 1 then raise exception '092 fixture (2): A cannot read its own contributor rows'; end if;
  v_ok := v_ok + 1;

  -- (3) B reads zero contributor rows of A's items.
  perform set_config('request.jwt.claims', v_jb, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.list_item_contributors c join public.list_items li on li.id = c.list_item_id where li.household_id = v_ha;
  select count(*) + v_n into v_n from public.list_item_contributors where list_item_id = v_li;
  execute 'reset role';
  if v_n <> 0 then raise exception '092 fixture (3): B reads % of A''s contributor rows', v_n; end if;
  v_ok := v_ok + 1;

  -- (4) B: insert_list_item with A's custom item is refused (42501).
  v_refused := false;
  execute 'set local role authenticated';
  begin
    perform public.insert_list_item(v_hb, v_ca_item, 1, 'pending', null);
  exception when insufficient_privilege then v_refused := true;
  end;
  execute 'reset role';
  if not v_refused then raise exception '092 fixture (4): B put A''s custom item on its list via insert_list_item'; end if;
  v_ok := v_ok + 1;

  -- (5) B: a direct INSERT of A's custom item is refused by the policy; a PATCH swapping its own row to it too.
  v_refused := false;
  execute 'set local role authenticated';
  begin
    insert into public.list_items (household_id, catalog_item_id, quantity, status) values (v_hb, v_ca_item, 1, 'pending');
  exception when insufficient_privilege then v_refused := true;
  end;
  execute 'reset role';
  if not v_refused then raise exception '092 fixture (5a): direct INSERT of A''s custom item allowed'; end if;
  execute 'set local role authenticated';
  perform public.adjust_list_item_quantity(v_hb, v_cb_item, 1);
  v_refused := false;
  begin
    update public.list_items set catalog_item_id = v_ca_item where household_id = v_hb and catalog_item_id = v_cb_item;
  exception when insufficient_privilege then v_refused := true;
  end;
  execute 'reset role';
  if not v_refused then raise exception '092 fixture (5b): PATCH to A''s custom item allowed'; end if;
  v_ok := v_ok + 1;

  -- (6) the read never names a foreign custom row (planted as the owner, which bypasses RLS).
  insert into public.list_items (household_id, catalog_item_id, quantity, status) values (v_hb, v_ca_item, 1, 'pending');
  execute 'set local role authenticated';
  select count(*) into v_n from public.get_list_items_for_household(v_hb) where catalog_item_id = v_ca_item;
  execute 'reset role';
  if v_n <> 0 then raise exception '092 fixture (6): the read returned A''s custom item to B'; end if;
  v_ok := v_ok + 1;

  -- (7) B's own flows: check-off (status PATCH) and quantity still work on its own row.
  execute 'set local role authenticated';
  update public.list_items set status = 'bought' where household_id = v_hb and catalog_item_id = v_cb_item;
  perform public.adjust_list_item_quantity(v_hb, v_global, 2);
  select count(*) into v_n from public.get_list_items_for_household(v_hb);
  execute 'reset role';
  if v_n <> 2 or (select status from public.list_items where household_id = v_hb and catalog_item_id = v_cb_item) <> 'bought' then
    raise exception '092 fixture (7): B''s own check-off / add broke (% rows)', v_n;
  end if;
  v_ok := v_ok + 1;

  raise warning '092 fixture: % checks passed', v_ok;
  if v_ok <> 7 then raise exception '092 fixture: % checks passed, want 7', v_ok; end if;
end
$fixture$;

rollback to savepoint fixture;

commit;

-- ═══ CLOSING VERIFY — one row (read-only) ════════════════════════════════════════════════════
-- Expected after the real run: insert_md5 / get_md5 = this file's bodies · both ACLs
--   'authenticated=EXECUTE' · contributors_select = the membership EXISTS · list_items policies 4 ·
--   fixture_rows 0. After the parse-check copy: insert_md5 bedbc0a3… · get_md5 a504014b… · contributors_select 'true'.
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
            from aclexplode(p.proacl) a where a.grantee <> p.proowner) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('insert_list_item', 'get_list_items_for_household', 'adjust_list_item_quantity', 'land_ask_picks')
)
select
  (select system_identifier from pg_control_system())::text                                        as which_db,
  (select body from f where proname = 'insert_list_item')                                          as insert_md5,
  (select acl from f where proname = 'insert_list_item')                                           as insert_acl,
  (select body from f where proname = 'get_list_items_for_household')                              as get_md5,
  (select acl from f where proname = 'get_list_items_for_household')                               as get_acl,
  (select body from f where proname = 'adjust_list_item_quantity')                                 as adjust_md5_unchanged,
  (select body from f where proname = 'land_ask_picks')                                            as land_md5_unchanged,
  (select pg_get_expr(polqual, polrelid) from pg_policy where polrelid = 'public.list_item_contributors'::regclass
     and polname = 'contributors_visible_to_household')                                            as contributors_select,
  (select pg_get_expr(polwithcheck, polrelid) from pg_policy where polrelid = 'public.list_item_contributors'::regclass
     and polname = 'contributors_insert_own')                                                      as contributors_insert,
  (select pg_get_expr(polwithcheck, polrelid) from pg_policy where polrelid = 'public.list_items'::regclass
     and polname = 'list_items_write')                                                             as list_items_insert_check,
  (select pg_get_expr(polwithcheck, polrelid) from pg_policy where polrelid = 'public.list_items'::regclass
     and polname = 'list_items_update')                                                            as list_items_update_check,
  (select count(*) from pg_policy where polrelid = 'public.list_items'::regclass)                  as list_items_policies,
  (select count(*) from pg_policy where polrelid = 'public.list_item_contributors'::regclass)      as contributors_policies,
  (select count(*) from public.users where clerk_id like '092-fixture-%')
  + (select count(*) from public.households where name like '092-fixture-%')                      as fixture_rows;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '092_list_ownership'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '092_list_ownership');
