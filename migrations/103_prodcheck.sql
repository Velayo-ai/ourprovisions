-- 103_prodcheck.sql — read-only, user-free (Dan's rule 2026-12-20: never create or impersonate users on prod). Run on
-- prod BEFORE and AFTER 103_created_by_lock, and on dev for comparison:
--   npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes -f migrations/103_prodcheck.sql
-- BEFORE expect: body 8ab09ffae6fc85cb6536ad9078ca95ce (096). AFTER expect: body 8b8f9467b4a0a55ebf13cad0480aa486 (103,
-- the body dev's proofs ran against, 18/18). Both: acl {postgres=X/postgres}, invoker, search_path="", the trigger on every
-- update and row, and the same owner counts (103 touches no data).
--   owner_mismatch: live homes and standalone events whose created_by isn't exactly one live role='owner' member row.
--     Not 0 can mean a created_by already PATCHed through the hole, or an older data shape; it is listed, never changed.
select
  (select system_identifier from pg_control_system())::text as which_db,
  md5(replace(p.prosrc, E'\r', '')) as body,
  p.proacl::text as acl,
  case when p.prosecdef then 'definer' else 'invoker' end as security,
  array_to_string(p.proconfig, ';') as config,
  (select pg_get_triggerdef(t.oid) from pg_trigger t
    where t.tgrelid = 'public.households'::regclass and t.tgname = 'trg_households_lock_event_columns') as trigger,
  (select count(*) from public.households h where h.deleted_at is null) as live_places,
  (select count(*) from public.households h
    where h.deleted_at is null and h.host_household_id is null
      and (select count(*) from public.household_members m
            where m.household_id = h.id and m.role = 'owner' and m.deleted_at is null and m.user_id = h.created_by) <> 1)
    as owner_mismatch,
  (select coalesce(string_agg(h.id::text || ':' || h.kind || ':' ||
            case when h.created_by is null then 'by-null'
                 when exists (select 1 from public.household_members m where m.household_id = h.id and m.user_id = h.created_by
                               and m.deleted_at is null) then 'by-member' else 'by-nonmember' end || ':owners=' ||
            (select count(*) from public.household_members m where m.household_id = h.id and m.role = 'owner'
              and m.deleted_at is null), ' ' order by h.created_at), '')
     from public.households h
    where h.deleted_at is null and h.host_household_id is null
      and (select count(*) from public.household_members m
            where m.household_id = h.id and m.role = 'owner' and m.deleted_at is null and m.user_id = h.created_by) <> 1)
    as mismatches
  from pg_proc p where p.oid = 'public.households_lock_event_columns()'::regprocedure;
