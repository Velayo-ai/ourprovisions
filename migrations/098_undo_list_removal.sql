-- 098_undo_list_removal.sql — an Undo is not a revive (SPEC_swipe_remove_undo rev 2, Amendment A1; prompt 84072bd).
--
-- Found on Dan's phone walk (dev 756d034): swipe Bananas ("Added by Cisco · Picked by Easton"), Undo, and it comes
-- back "Added by Cisco" only. The client's Undo un-deleted with a direct `update … set deleted_at = null`: the
-- deleted → live edge, so trg_list_items_resurrect (026, + 077) treats it as a new need — it deletes the row's
-- list_item_meals, re-homes cycle_id and nulls picked_by_labels. The client can't put the labels back
-- (trg_list_items_picked_by_guard refuses a client adding one). The details sheet's Undo (E23) has the same bug.
--
-- ★ An Undo is not a revive: taking back your own remove within moments restores the row exactly as it was —
--   quantity, contributors (never touched by a remove), pick labels and meal links. A revive (re-add, meal add,
--   Ask landing, roll-forward) still starts clean; no trigger body changes.
--
-- undo_list_removal(p_list_item_id, p_household_id, p_quantity) → boolean. SECURITY DEFINER, search_path pinned:
--   1. is_member_of(p_household_id), else 42501 (094: a household event's host members count).
--   2. The row is on p_household_id, removed (deleted_at not null), removed BY THE CALLER (090's deleted_by),
--      by a person's remove (091: deleted_via 'remove' or null, never Wrap up's archive), and within 10 minutes.
--      Otherwise false, nothing changed: already back, someone else's remove, too late (a re-add's job), Wrap up.
--   3. Snapshot picked_by_labels, status_changed_at and the row's list_item_meals rows (every column), the row
--      locked.
--   4. Un-delete at greatest(1, p_quantity). The resurrect trigger runs unchanged (clears both, re-homes cycle_id
--      on the current trip, which is right); 090's trigger clears deleted_by / deleted_via.
--   5. Put the labels back (as the owner, so the guard passes); put status_changed_at back in its own update of that
--      column only (088's trigger fires on a status change or a revive, neither here), so an offline check queued
--      before the remove (tapAt older than the remove) still lands after an Undo (Dan, 2026-12-13); re-insert the
--      snapshot's meal links whose meal is still live (list_item_meals has no placement column: a link belongs to
--      its meal).
--   6. True.
-- Grants: revoked from public, anon, authenticated, service_role; EXECUTE to authenticated. Read back exactly.
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to
--   zxwtxjjmssykhqrghouf), never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`.
--   Proofs: 098_proofs.sql (a fixture as real dev users, rolled back by RAISE). Run as postgres.
-- PROD (NOT APPLIED): its own prompt, on Dan's go, BEFORE the client promotion. Older clients keep the direct
--   update (and the bug) until they reload; 098 changes nothing for them.
-- ROLLBACK: 098_rollback.sql (drops the function; the client's Undo then fails into "Could not put it back").
--
-- APPLIED ON DEV 2026-12-13 14:41 UTC (Claude Code, through the Supabase MCP database connection: the CLI binary's
--   code signature is invalid and macOS kills it; Dan approved this route. Project ref zxwtxjjmssykhqrghouf, which_db
--   7642734024280108049, current_user postgres; LF sent, no CR). Before it: 098_proofs.sql with this body inline,
--   20/20, rolled back (two earlier fixture errors of mine: item numbering, an ambiguous column). Read back: body
--   fe350857b896f57a597b46dbcef1621f = this file's, ACL {postgres=X/postgres,authenticated=X/postgres}, secdef,
--   search_path=public; trigger bodies unchanged (resurrect 4ec43f53…, guard d2f7e0cf…, stamp cc6224af…, status
--   ac36b001…). Ledger 20261213144126 098_undo_list_removal. NOT ON PROD.
-- ADDENDUM (2026-12-13): APPLIED ON PROD 2026-12-13 19:22 UTC by Claude Code (Dan approved; after the full set on
--   6a8f1ee went green in one run) through the Homebrew CLI 3.5.0, `db query --remote=parpauldmbetptkmdwbd -f --yes`
--   (no link; the repo stays linked to dev). The prod copy: this file with its preflight expecting only prod's system
--   id 7606130613603586966 (no fixture block to strip; the ledger stays commented). Preflight, read-only, just before:
--   088 status_changed_at, 090 deleted_by, 091 deleted_via present; list_item_meals' columns = dev's; the four trigger
--   bodies = dev's. Read back: which_db 7606130613603586966, body fe350857b896f57a597b46dbcef1621f, ACL
--   {postgres=X/postgres,authenticated=X/postgres}, secdef, search_path=public, owner postgres; trigger bodies
--   unchanged (resurrect 4ec43f53…, guard d2f7e0cf…, stamp cc6224af…, status ac36b001…). Prod has no ledger: applied
--   = this read-back. Prod's client at the time (main 8387958) never calls it.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '098: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '098: run as postgres — current_user is %', current_user;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_via')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_by') then
    raise exception '098: 090 / 091 are not on this database (deleted_by / deleted_via missing)';
  end if;
end
$preflight$;

create or replace function public.undo_list_removal(p_list_item_id uuid, p_household_id uuid, p_quantity integer)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_caller uuid;
  v_row    list_items%rowtype;
  v_labels text[];
  v_stamp  timestamptz;
  v_links  list_item_meals[];
begin
  if not is_member_of(p_household_id) then
    raise exception 'undo_list_removal: not a member of household %', p_household_id using errcode = '42501';
  end if;
  v_caller := get_current_user_id();
  if v_caller is null then
    return false;
  end if;

  select * into v_row from list_items
   where id = p_list_item_id and household_id = p_household_id
   for update;
  if not found
     or v_row.deleted_at is null                                   -- already back
     or v_row.deleted_by is distinct from v_caller                 -- someone else's remove
     or (v_row.deleted_via is not null and v_row.deleted_via <> 'remove')   -- Wrap up's archive
     or v_row.deleted_at <= now() - interval '10 minutes' then     -- too late: a re-add's job
    return false;
  end if;

  v_labels := v_row.picked_by_labels;
  v_stamp  := v_row.status_changed_at;
  select coalesce(array_agg(m), '{}') into v_links from list_item_meals m where m.list_item_id = p_list_item_id;

  update list_items
     set deleted_at = null, quantity = greatest(1, coalesce(p_quantity, v_row.quantity, 1))
   where id = p_list_item_id and deleted_at is not null;

  if v_labels is not null then
    update list_items set picked_by_labels = v_labels where id = p_list_item_id;
  end if;

  update list_items set status_changed_at = v_stamp where id = p_list_item_id;

  insert into list_item_meals
  select l.* from unnest(v_links) l
   where exists (select 1 from meals ml where ml.id = l.meal_id and ml.deleted_at is null)
  on conflict (list_item_id, meal_id) do nothing;

  return true;
end;
$function$;

revoke all on function public.undo_list_removal(uuid, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.undo_list_removal(uuid, uuid, integer) to authenticated;

commit;

-- ═══ CLOSING VERIFY — one row (read-only) ════════════════════════════════════════════════════
-- Expected: which_db 7642734024280108049 (dev) · undo_md5 = this file's body · undo_acl 'authenticated=EXECUTE' ·
--   secdef true · config {search_path=public} · the four list_items trigger bodies unchanged (resurrect, guard,
--   stamp, status_changed_at, read before apply) · fixture_rows 0.
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body, p.prosecdef, p.proconfig,
         (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
            from aclexplode(p.proacl) a where a.grantee <> p.proowner) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('undo_list_removal', 'list_items_resurrect_cleanup', 'list_items_picked_by_guard',
                       'list_items_stamp_deleted_by', 'list_items_stamp_status_changed_at')
)
select
  (select system_identifier from pg_control_system())::text            as which_db,
  (select body from f where proname = 'undo_list_removal')             as undo_md5,
  (select acl from f where proname = 'undo_list_removal')              as undo_acl,
  (select prosecdef from f where proname = 'undo_list_removal')        as secdef,
  (select proconfig from f where proname = 'undo_list_removal')        as config,
  (select body from f where proname = 'list_items_resurrect_cleanup')  as resurrect_md5,
  (select body from f where proname = 'list_items_picked_by_guard')    as guard_md5,
  (select body from f where proname = 'list_items_stamp_deleted_by')   as stamp_md5,
  (select body from f where proname = 'list_items_stamp_status_changed_at') as status_md5;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '098_undo_list_removal'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '098_undo_list_removal');
