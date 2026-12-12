-- 092_rollback.sql — puts back the state 092 replaced (dev live definitions, 2026-12-05):
--   contributors SELECT `true`, contributors INSERT's inline join, list_items INSERT/UPDATE WITH CHECK
--   is_member_of(household_id), and the bodies of insert_list_item (bedbc0a3…) and get_list_items_for_household
--   (a504014b…, stored with LF; md5(replace(prosrc, E'\r', '')) is unchanged). Reopens both gaps: use only to undo 092.
begin;
alter policy contributors_visible_to_household on public.list_item_contributors using (true);
alter policy contributors_insert_own on public.list_item_contributors
  with check (
    (user_id in (select users.id from public.users where users.clerk_id = (auth.jwt() ->> 'sub')))
    and (list_item_id in (select li.id from public.list_items li
                            join public.household_members hm on hm.household_id = li.household_id
                            join public.users u on u.id = hm.user_id
                           where u.clerk_id = (auth.jwt() ->> 'sub') and hm.deleted_at is null and li.deleted_at is null)));
alter policy list_items_write on public.list_items with check (is_member_of(household_id));
alter policy list_items_update on public.list_items with check (is_member_of(household_id));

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
    and ci.deleted_at is null;
end;
$function$;
commit;

select md5(replace(prosrc, E'\r', '')) from pg_proc
 where proname in ('insert_list_item', 'get_list_items_for_household') and pronamespace = 'public'::regnamespace order by proname;
-- expect: a504014b64b010cb2fb43653d8c7c26c (get_list_items_for_household), bedbc0a36b73d35ab4294dafea415bc7 (insert_list_item)
