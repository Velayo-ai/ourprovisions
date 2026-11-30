-- 091_rollback.sql — undoes 091_list_items_deleted_via.sql. NEVER APPLIED unless 091 must be undone.
-- Puts back 090's three bodies, copied verbatim (md5 of the text between the $function$ quotes):
--   list_items_stamp_deleted_by 02f326bda9752f2a86cf1ec0dbc9d9d7 (090) · get_list_removals d87039c4cd65574c7f38835193103a72
--   (090) · archive_trip_items 09e2a183f4e8b128d59d478e9a54bbdf (unchanged since 080, read from dev 2026-11-29);
--   then drops list_items.deleted_via and its check. Wrap up's dropped rows read as removals again (090's behaviour).
-- No client change needed first: the client never reads deleted_via.
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). PARSE CHECK = this file with
--   `commit;` → `rollback;`. Run as postgres. Dev: delete the 091 ledger row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '091 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '091 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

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

create or replace function public.archive_trip_items(p_household_id uuid, p_keep_item_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_item_id uuid;
begin
  if not is_member_of(p_household_id) then
    raise exception 'archive_trip_items: not a member of household %', p_household_id using errcode = '42501';
  end if;

  -- Archive all bought items
  update list_items
  set deleted_at = now()
  where household_id = p_household_id
    and status = 'bought'
    and deleted_at is null;

  -- Archive pending items NOT in the keep list
  update list_items
  set deleted_at = now()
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

alter table public.list_items drop constraint if exists list_items_deleted_via_check;
alter table public.list_items drop column if exists deleted_via;

notify pgrst, 'reload schema';

commit;

select
  (select system_identifier from pg_control_system())::text as which_db,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'list_items' and column_name = 'deleted_via') as via_left,
  (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.list_items_stamp_deleted_by()')) as stamp_md5,
  (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.archive_trip_items(uuid, uuid[])')) as archive_md5,
  (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.get_list_removals(uuid, timestamp with time zone)')) as removals_md5;

-- delete from supabase_migrations.schema_migrations where name = '091_list_items_deleted_via';
