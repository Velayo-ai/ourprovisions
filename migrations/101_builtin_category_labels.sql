-- 101_builtin_category_labels.sql — a household's own category can't take a built-in's on-screen label either
-- (Dan 2026-12-18, after 100 on dev: "Refuse a custom category name that matches any built-in's raw name or its
-- on-screen label, ignoring case ('Bakery & Bread' included)").
--
-- 100 refused only the raw names (Produce, Meat & Seafood, Dairy, Pantry, Beverages, Household, Bakery, Other), so a
-- household could save "Bakery & Bread" next to the built-in that already reads "Bakery & Bread" on screen.
-- The client's labels (App.js CATEGORY_LABEL) match the raw names for every built-in but one: Bakery → "Bakery & Bread".
-- Other is "Other" on screen.
--
-- WHAT THIS CHANGES
--   · public.is_standard_category(text): the raw names plus "bakery & bread", compared trimmed and ignoring case.
--       Everything that calls it follows: create and rename refuse the label (22023 "that is a built-in category"),
--       the trigger never saves it, and the table's check constraint refuses it.
--   · public.delete_household_category: a move target given as a label lands under the raw name ("Bakery & Bread" →
--       "Bakery"). 100's body looked the target up in a list of the raw names only, so with the wider check a
--       label target would have set the moved items' category to null. Otherwise unchanged from 100.
--   · The check constraint household_categories_not_standard is dropped and added again, so every saved row is
--       validated against the new rule. Replacing a function a check calls never re-checks rows already stored.
--       The preflight stops first if any saved name is a label (Step 0, 2026-12-18: none on dev; prod has no table
--       yet and no item named "Bakery & Bread").
--   · Grants as in 100: is_standard_category to nobody; delete_household_category EXECUTE to authenticated only.
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`), under the house lock. PARSE
--   CHECK = this file with `commit;` → `rollback;`. Proofs: 101_proofs.sql, plus 100_proofs.sql again (its 53 still
--   hold). PROD (NOT APPLIED): 101_builtin_category_labels_prod.sql, right after 100's prod copy, on Dan's yes only.
-- ROLLBACK: 101_rollback.sql (100's two bodies and the constraint again).
--
-- APPLIED ON DEV 2026-12-18 05:57 UTC (Claude Code through the CLI linked to zxwtxjjmssykhqrghouf; LF sent, house lock
--   held). Before it: the parse check (rolled back; 100's bodies read back after) and 101_proofs.sql with this body
--   spliced in, 34/34 (against 100 alone, 22/34: the proofs bite). Read back: which_db 7642734024280108049;
--   is_standard_category granted to nobody, body 0ff5a20f…; delete_household_category authenticated=EXECUTE only,
--   definer, search_path "", body 0652e978… (both = this file's); household_categories_not_standard validated; table
--   grants authenticated=SELECT; saved built-ins 0. After: 101_proofs 34/34, 100_proofs 53/53. Ledger 20261218055733
--   101_builtin_category_labels. NOT ON PROD.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '101: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '101: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.household_categories') is null
     or to_regprocedure('public.is_standard_category(text)') is null
     or to_regprocedure('public.delete_household_category(uuid, text, text)') is null then
    raise exception '101: 100 is not applied here (household_categories / is_standard_category / delete_household_category)';
  end if;
  if exists (select 1 from public.household_categories where lower(btrim(name)) in ('bakery & bread')) then
    raise exception '101: a saved category is named after a built-in label — rename or delete it first';
  end if;
end
$preflight$;

-- ── the built-in names: raw names and on-screen labels ─────────────────────────────────────────────────────────────
create or replace function public.is_standard_category(p_name text)
 returns boolean
 language sql
 immutable
 set search_path to ''
as $function$
  select lower(btrim(coalesce(p_name, ''))) in
    ('produce', 'meat & seafood', 'dairy', 'pantry', 'beverages', 'household', 'bakery', 'other',
     'bakery & bread');
$function$;

revoke all on function public.is_standard_category(text) from public, anon, authenticated, service_role;

-- ── delete: a label as the move target lands under its raw name ────────────────────────────────────────────────────
create or replace function public.delete_household_category(p_household_id uuid, p_name text, p_move_to text)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_name  text := btrim(coalesce(p_name, ''));
  v_to    text := btrim(coalesce(p_move_to, ''));
  v_id    uuid;
  v_items integer;
  v_n     integer := 0;
begin
  if p_household_id is null or not public.is_member_of(p_household_id) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if v_name = '' or public.is_standard_category(v_name) then
    raise exception 'only the household''s own categories can be deleted' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_household_id::text));
  select c.id into v_id
    from public.household_categories c
   where c.household_id = p_household_id and lower(btrim(c.name)) = lower(v_name);
  if not found then
    raise exception 'category not found' using errcode = '22023';
  end if;
  select count(*) into v_items
    from public.catalog_items ci
   where ci.household_id = p_household_id and ci.is_global = false and ci.deleted_at is null
     and lower(btrim(ci.category)) = lower(v_name);
  if v_items > 0 then
    if v_to = '' or lower(v_to) = lower(v_name) then
      raise exception 'a category with items needs somewhere to move them' using errcode = '22023';
    end if;
    if public.is_standard_category(v_to) then
      -- a built-in's raw name or its label → the raw name in its canonical spelling, so the moved items group with
      -- the rest of that aisle
      select s.raw into v_to
        from (values ('produce', 'Produce'), ('meat & seafood', 'Meat & Seafood'), ('dairy', 'Dairy'),
                     ('pantry', 'Pantry'), ('beverages', 'Beverages'), ('household', 'Household'),
                     ('bakery', 'Bakery'), ('bakery & bread', 'Bakery'), ('other', 'Other')) as s(k, raw)
       where s.k = lower(v_to);
      if v_to is null then
        raise exception 'the category to move them to was not found' using errcode = '22023';
      end if;
    else
      select c.name into v_to
        from public.household_categories c
       where c.household_id = p_household_id and c.id <> v_id and lower(btrim(c.name)) = lower(v_to);
      if not found then
        raise exception 'the category to move them to was not found' using errcode = '22023';
      end if;
    end if;
    update public.catalog_items ci
       set category = v_to
     where ci.household_id = p_household_id and ci.is_global = false and ci.deleted_at is null
       and lower(btrim(ci.category)) = lower(v_name);
    get diagnostics v_n = row_count;
  end if;
  delete from public.household_categories where id = v_id;
  return v_n;
end
$function$;

revoke all on function public.delete_household_category(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.delete_household_category(uuid, text, text) to authenticated;

-- ── the check, validated again against the wider rule ────────────────────────────────────────────────────────────
alter table public.household_categories drop constraint household_categories_not_standard;
alter table public.household_categories
  add constraint household_categories_not_standard check (not public.is_standard_category(name));

commit;

-- READ BACK (after commit): which_db; the two replaced functions' ACLs, secdef, config and CR-stripped body md5
--   (is_standard_category nobody, delete authenticated=EXECUTE); the constraint present and validated; the table's
--   grants unchanged (authenticated=SELECT); saved names that are built-ins (must be 0).
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body, p.prosecdef, p.proconfig,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('is_standard_category', 'delete_household_category')
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select string_agg(proname || '=' || acl || case when prosecdef then ' definer' else ' invoker' end
                     || ' ' || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body, ' | ' order by proname) from f) as functions,
  (select string_agg(conname || ' validated=' || convalidated::text, ',') from pg_constraint
    where conrelid = 'public.household_categories'::regclass and conname = 'household_categories_not_standard') as constraint_state,
  (select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') from (
     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'household_categories' and grantee in ('PUBLIC', 'anon', 'authenticated')
      group by grantee) g) as table_grants,
  (select count(*) from public.household_categories where public.is_standard_category(name)) as saved_builtins,
  public.is_standard_category('  BAKERY & bread ') as label_is_builtin,
  public.is_standard_category('Breads') as breads_is_builtin;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '101_builtin_category_labels'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '101_builtin_category_labels');
