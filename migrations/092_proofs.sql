-- 092_proofs.sql — the 092 harness proofs by SQL (Dan, 2026-12-05: this Mac can't run the browser harness).
-- Real dev users' JWT sessions (Harness A owner, A2, Harness B). Everything runs in one DO block that ends by raising
-- its results (P0099), so every write rolls back. Dev only. Run: supabase db query --linked -f migrations/092_proofs.sql
-- Result on 2026-12-06 (after 092): a_B_contributor_rows_visible_total 0 (of 107 on dev) · b_insert_list_item 42501 ·
--   b_direct_insert 42501 · b_patch_onto_A_item 42501 · b_read_names_A_item 0 · c_A_qty_global 3 · c_A_status_global
--   bought · c_A2_sees_added_by_rows 1 · c_contributors_after_A2_add 2 · c_meal_add_rows 2 · c_ask_landing_landed 1.
do $proof$
declare
  v_ha uuid := 'bed555d7-a56a-4dcd-a33b-12a1803c6b55';   -- Harness A (two members)
  v_hb uuid := 'c5efe7a7-35ed-4422-9cb1-e08118bdea34';   -- Harness B
  v_ca text; v_ca2 text; v_cb text;
  v_custom uuid; v_global uuid; v_global2 uuid; v_li uuid; v_meal uuid; v_ask uuid; v_pick uuid;
  v_n int; v_out jsonb := '{}'::jsonb; v_refused text; v_res json;
begin
  select u.clerk_id into v_ca from household_members hm join users u on u.id=hm.user_id where hm.household_id=v_ha and hm.deleted_at is null and hm.role='owner' limit 1;
  select u.clerk_id into v_ca2 from household_members hm join users u on u.id=hm.user_id where hm.household_id=v_ha and hm.deleted_at is null and u.clerk_id<>v_ca limit 1;
  select u.clerk_id into v_cb from household_members hm join users u on u.id=hm.user_id where hm.household_id=v_hb and hm.deleted_at is null limit 1;
  select id into v_global from catalog_items where is_global and deleted_at is null order by name limit 1;
  select id into v_global2 from catalog_items where is_global and deleted_at is null order by name offset 1 limit 1;
  insert into catalog_items (name, category, is_global, household_id, created_by)
    values ('092-proof custom ' || gen_random_uuid(), 'Produce', false, v_ha, (select id from users where clerk_id=v_ca)) returning id into v_custom;

  -- (c) normal flows as A (the owner) and A2 (the second member)
  perform set_config('request.jwt.claims', json_build_object('sub', v_ca, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  v_res := adjust_list_item_quantity(v_ha, v_custom, 1);                       -- add (A's custom)
  v_res := adjust_list_item_quantity(v_ha, v_global, 1);                       -- add (global)
  v_res := adjust_list_item_quantity(v_ha, v_global, 2);                       -- quantity +2 → 3
  update list_items set status='bought', status_changed_at=now() where household_id=v_ha and catalog_item_id=v_global;   -- check-off (the client's PATCH)
  select count(*) into v_n from get_list_items_for_household(v_ha) g where g.catalog_item_id in (v_custom, v_global) and g.added_by is not null;
  v_out := v_out || jsonb_build_object('c_A_list_rows_with_added_by', v_n,
           'c_A_qty_global', (select quantity from list_items where household_id=v_ha and catalog_item_id=v_global),
           'c_A_status_global', (select status from list_items where household_id=v_ha and catalog_item_id=v_global));
  select id into v_li from list_items where household_id=v_ha and catalog_item_id=v_custom;
  execute 'reset role';
  -- "Added by": A2 sees A's contributor rows on A's item
  perform set_config('request.jwt.claims', json_build_object('sub', v_ca2, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from list_item_contributors where list_item_id = v_li;
  v_out := v_out || jsonb_build_object('c_A2_sees_added_by_rows', v_n);
  v_res := adjust_list_item_quantity(v_ha, v_custom, 1);                       -- A2 adds one more (a second contributor)
  select count(distinct user_id) into v_n from list_item_contributors where list_item_id = v_li;
  v_out := v_out || jsonb_build_object('c_contributors_after_A2_add', v_n);
  execute 'reset role';
  -- meal add: a meal in A with the custom and a global ingredient
  insert into meals (household_id, name) values (v_ha, '092-proof meal') returning id into v_meal;
  insert into meal_ingredients (meal_id, catalog_item_id, quantity_per_serving, on_hand) values (v_meal, v_custom, 1, false), (v_meal, v_global2, 1, false);
  perform set_config('request.jwt.claims', json_build_object('sub', v_ca, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  v_n := add_meal_to_list(v_meal, 1);
  v_out := v_out || jsonb_build_object('c_meal_add_rows', v_n);
  execute 'reset role';
  -- Ask landing: a standing ask in A, one of its shelf items
  select s.ask_id, s.catalog_item_id into v_ask, v_pick from ask_shelf_items s join asks a on a.id=s.ask_id
   where a.household_id=v_ha and a.deleted_at is null limit 1;
  if v_ask is not null then
    execute 'set local role authenticated';
    v_n := land_ask_picks(v_ha, v_ask, array[v_pick]);
    execute 'reset role';
    v_out := v_out || jsonb_build_object('c_ask_landing_landed', v_n,
      'c_ask_row_live', (select count(*) from list_items where household_id=v_ha and catalog_item_id=v_pick and deleted_at is null));
  else
    v_out := v_out || jsonb_build_object('c_ask_landing', 'no shelf item in A');
  end if;

  -- (a) B reads zero contributor rows of A's items — and zero of any household but its own
  perform set_config('request.jwt.claims', json_build_object('sub', v_cb, 'role','authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from list_item_contributors where list_item_id = v_li;
  v_out := v_out || jsonb_build_object('a_B_contributor_rows_on_A_item', v_n);
  select count(*) into v_n from list_item_contributors;
  v_out := v_out || jsonb_build_object('a_B_contributor_rows_visible_total', v_n);
  execute 'reset role';
  v_out := v_out || jsonb_build_object('a_B_own_household_contributor_rows', (select count(*) from list_item_contributors c join list_items li on li.id=c.list_item_id where li.household_id=v_hb),
                                       'a_all_contributor_rows_on_dev', (select count(*) from list_item_contributors));

  -- (b) B is refused A's custom item: insert_list_item, a direct INSERT, a PATCH onto it
  execute 'set local role authenticated';
  v_refused := 'allowed';
  begin perform insert_list_item(v_hb, v_custom, 1, 'pending', null); exception when others then v_refused := sqlstate || ' ' || sqlerrm; end;
  v_out := v_out || jsonb_build_object('b_insert_list_item', v_refused);
  v_refused := 'allowed';
  begin insert into list_items (household_id, catalog_item_id, quantity, status) values (v_hb, v_custom, 1, 'pending'); exception when others then v_refused := sqlstate || ' ' || sqlerrm; end;
  v_out := v_out || jsonb_build_object('b_direct_insert', v_refused);
  v_res := adjust_list_item_quantity(v_hb, v_global, 1);
  v_refused := 'allowed';
  begin update list_items set catalog_item_id = v_custom where household_id=v_hb and catalog_item_id=v_global; exception when others then v_refused := sqlstate || ' ' || sqlerrm; end;
  v_out := v_out || jsonb_build_object('b_patch_onto_A_item', v_refused);
  v_refused := 'allowed';
  begin v_res := adjust_list_item_quantity(v_hb, v_custom, 1); exception when others then v_refused := sqlstate || ' ' || sqlerrm; end;
  v_out := v_out || jsonb_build_object('b_adjust_qty_today_add', v_refused);
  select count(*) into v_n from get_list_items_for_household(v_hb) g where g.catalog_item_id = v_custom;
  v_out := v_out || jsonb_build_object('b_read_names_A_item', v_n);
  execute 'reset role';

  raise exception 'PROOF %', v_out using errcode = 'P0099';   -- rolls everything back
end
$proof$;
