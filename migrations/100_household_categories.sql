-- 100_household_categories.sql — a household's categories are saved, for everyone in it (SPEC_household_categories,
-- Dan 2026-12-17; builds SPEC_manage_categories D9 (b-light) and D5, retires the 11-10 prune).
--
-- Found on Dan's phone 2026-12-17: a category made in View & filter lived only in that phone's memory until an item
-- was filed under it; View & filter dropped it on the next open, Edit item never offered it, and moving the last item
-- out of a category made it vanish (the 11-06 case). A category is the text on items (catalog_items.category); this
-- saves the household's OWN names in a table, so an empty one survives and every member sees it.
--
-- WHAT THIS ADDS
--   · public.household_categories (id, household_id → households ON DELETE CASCADE, name, created_by, created_at).
--       name: btrim(name) = name, 1–40 characters, never a standard name; unique per household ignoring case and
--       surrounding spaces (household_id, lower(btrim(name))). Items keep their text label (b-light): nothing
--       references a row by id.
--   · public.is_standard_category(text): the standard set, the client's CATEGORY_ORDER plus the built-in Other
--       (Step 0 #1: raw names Produce, Meat & Seafood, Dairy, Pantry, Beverages, Household, Bakery — "Bakery & Bread"
--       is only the screen label — and Other). Compared trimmed, ignoring case. Never stored.
--   · RLS: members read (SELECT policy is_member_of(household_id)). Table grants: revoked from public, anon,
--       authenticated; SELECT to authenticated only. No role gets INSERT / UPDATE / DELETE / TRUNCATE: every write
--       is one of the three RPCs or the trigger.
--   · create_household_category(p_household_id, p_name) → text: the stored name (an existing one ignoring case:
--       nothing inserted), refuses empty, over 40, a standard name (22023).
--   · rename_household_category(p_household_id, p_old, p_new) → int: the row renamed and every live household item
--       (is_global false, deleted_at null) re-labelled in one transaction; the number re-labelled. A change of case is
--       allowed. Refuses: p_old not found or standard, p_new empty / over 40 / standard / another category's (22023).
--   · delete_household_category(p_household_id, p_name, p_move_to) → int: with live items, p_move_to is required (a
--       standard name, stored in its canonical spelling, or another saved category); the items move there, then the
--       row goes. Empty: the row goes, p_move_to ignored. Never deletes or soft-deletes a catalog item (D4). The
--       number moved. Refuses: p_name not found or standard; items and p_move_to missing / = p_name / unknown (22023).
--     Each RPC: SECURITY DEFINER, search_path '', schema-qualified; membership first (42501); then 085's household
--     lock, pg_advisory_xact_lock(hashtext(p_household_id::text)), so a rename can't race a delete; EXECUTE to
--     authenticated only (revoked from public, anon, authenticated, service_role first).
--     Items are matched by lower(btrim(category)), the table's own key, so a stray case variant moves with its name.
--     list_items is never touched; seed items (is_global) never are either (Step 0 #2: none sits outside the
--     standard set on dev or prod).
--   · Trigger trg_catalog_items_register_category, AFTER INSERT OR UPDATE OF category, deleted_at ON catalog_items:
--       a live household item (is_global false, deleted_at null) with a non-standard category of 1–40 characters
--       registers that name (on conflict do nothing). It covers every path that files an item under a new name
--       without the create RPC (New item's "+ New category", Edit item, meal ingredients, Ask, an old installed build;
--       Step 0 #5: every writer is a plain write to the table). deleted_at is in the column list as well as the
--       spec's category, so an item brought back from a soft delete registers its name too. The function is
--       SECURITY DEFINER (authenticated holds no INSERT on the table) and EXECUTE goes to nobody.
--   · Backfill: every distinct custom category on a live household item, per household, keeping the most common
--       spelling (Step 0 #3: no names differ only by case on dev or prod; dev 11 rows in 6 households, prod 25 in 5).
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to zxwtxjjmssykhqrghouf),
--   never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`. Proofs: 100_proofs.sql.
-- PROD (NOT APPLIED): 100_household_categories_prod.sql (this body, the preflight narrowed to prod's
--   7606130613603586966), `npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes -f`, on Dan's yes only,
--   BEFORE the client promotion (a client without the table reads no saved categories and falls back to the items).
-- ROLLBACK: 100_rollback.sql (drops the trigger, the RPCs, the functions and the table; items keep their names, only
--   the saved empty categories are lost).
--
-- APPLIED ON DEV 2026-12-18 03:39 UTC (prompt 5ad43b1; Claude Code through the CLI linked to zxwtxjjmssykhqrghouf; LF
--   sent, no CR). Before it: the parse check (11 rows backfilled, rolled back) and 100_proofs.sql with this body
--   spliced in, 53/53, rolled back. Read back: which_db 7642734024280108049; table grants authenticated=SELECT only;
--   RLS on, one policy household_categories_select:r; create / rename / delete authenticated=EXECUTE only, definer,
--   search_path ""; is_standard_category and catalog_items_register_category granted to nobody; bodies (CR stripped)
--   = this file's: is_standard_category f3bb045f…, create 5fac1e41…, rename 7014d048…, delete b2576e6a…,
--   register 7e0cf628…; trigger trg_catalog_items_register_category; backfill 11 rows in 6 households, 0 keys
--   missing. Proofs again after the apply: 53/53. Ledger 20261218033903 100_household_categories. NOT ON PROD.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '100: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '100: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.household_categories') is not null then
    raise exception '100: public.household_categories already exists';
  end if;
  if to_regprocedure('public.is_member_of(uuid)') is null or to_regprocedure('public.get_current_user_id()') is null then
    raise exception '100: is_member_of(uuid) / get_current_user_id() missing';
  end if;
end
$preflight$;

-- ── the standard set ──────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.is_standard_category(p_name text)
 returns boolean
 language sql
 immutable
 set search_path to ''
as $function$
  select lower(btrim(coalesce(p_name, ''))) in
    ('produce', 'meat & seafood', 'dairy', 'pantry', 'beverages', 'household', 'bakery', 'other');
$function$;

revoke all on function public.is_standard_category(text) from public, anon, authenticated, service_role;

-- ── the table ─────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.household_categories (
  id           uuid        primary key default gen_random_uuid(),
  household_id uuid        not null references public.households(id) on delete cascade,
  name         text        not null,
  created_by   uuid        references public.users(id),
  created_at   timestamptz not null default now(),
  constraint household_categories_name_shape check (btrim(name) = name and char_length(name) between 1 and 40),
  constraint household_categories_not_standard check (not public.is_standard_category(name))
);

create unique index household_categories_household_name_key
  on public.household_categories (household_id, lower(btrim(name)));

alter table public.household_categories enable row level security;

create policy household_categories_select on public.household_categories
  for select to authenticated
  using (public.is_member_of(household_id));

revoke all on table public.household_categories from public, anon, authenticated;
grant select on table public.household_categories to authenticated;

-- ── create ────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.create_household_category(p_household_id uuid, p_name text)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_name   text := btrim(coalesce(p_name, ''));
  v_stored text;
begin
  if p_household_id is null or not public.is_member_of(p_household_id) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if v_name = '' or char_length(v_name) > 40 then
    raise exception 'a category name is 1 to 40 characters' using errcode = '22023';
  end if;
  if public.is_standard_category(v_name) then
    raise exception 'that is a built-in category' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_household_id::text));
  select c.name into v_stored
    from public.household_categories c
   where c.household_id = p_household_id and lower(btrim(c.name)) = lower(v_name);
  if found then
    return v_stored;
  end if;
  insert into public.household_categories (household_id, name, created_by)
  values (p_household_id, v_name, public.get_current_user_id());
  return v_name;
end
$function$;

-- ── rename ────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.rename_household_category(p_household_id uuid, p_old text, p_new text)
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_old text := btrim(coalesce(p_old, ''));
  v_new text := btrim(coalesce(p_new, ''));
  v_id  uuid;
  v_n   integer := 0;
begin
  if p_household_id is null or not public.is_member_of(p_household_id) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if v_old = '' or public.is_standard_category(v_old) then
    raise exception 'only the household''s own categories can be renamed' using errcode = '22023';
  end if;
  if v_new = '' or char_length(v_new) > 40 then
    raise exception 'a category name is 1 to 40 characters' using errcode = '22023';
  end if;
  if public.is_standard_category(v_new) then
    raise exception 'that is a built-in category' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_household_id::text));
  select c.id into v_id
    from public.household_categories c
   where c.household_id = p_household_id and lower(btrim(c.name)) = lower(v_old);
  if not found then
    raise exception 'category not found' using errcode = '22023';
  end if;
  if exists (select 1 from public.household_categories c
              where c.household_id = p_household_id and c.id <> v_id and lower(btrim(c.name)) = lower(v_new)) then
    raise exception 'a category with that name already exists' using errcode = '22023';
  end if;
  -- The row first: the items' update fires the trigger with the new name, which must find it already saved.
  update public.household_categories set name = v_new where id = v_id;
  update public.catalog_items ci
     set category = v_new
   where ci.household_id = p_household_id
     and ci.is_global = false
     and ci.deleted_at is null
     and lower(btrim(ci.category)) = lower(v_old)
     and ci.category is distinct from v_new;
  get diagnostics v_n = row_count;
  return v_n;
end
$function$;

-- ── delete ────────────────────────────────────────────────────────────────────────────────────────────────────────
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
      -- the standard name in its canonical spelling, so the moved items group with the rest of that aisle
      select s.n into v_to
        from (values ('Produce'), ('Meat & Seafood'), ('Dairy'), ('Pantry'), ('Beverages'), ('Household'),
                     ('Bakery'), ('Other')) as s(n)
       where lower(s.n) = lower(v_to);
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

revoke all on function public.create_household_category(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.rename_household_category(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.delete_household_category(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.create_household_category(uuid, text) to authenticated;
grant execute on function public.rename_household_category(uuid, text, text) to authenticated;
grant execute on function public.delete_household_category(uuid, text, text) to authenticated;

-- ── the trigger: the table never falls behind the items ───────────────────────────────────────────────────────────
create or replace function public.catalog_items_register_category()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.is_global = false
     and new.deleted_at is null
     and new.household_id is not null
     and new.category is not null
     and char_length(btrim(new.category)) between 1 and 40
     and not public.is_standard_category(new.category) then
    insert into public.household_categories (household_id, name, created_by)
    values (new.household_id, btrim(new.category), new.created_by)
    on conflict (household_id, lower(btrim(name))) do nothing;
  end if;
  return null;
end
$function$;

revoke all on function public.catalog_items_register_category() from public, anon, authenticated, service_role;

create trigger trg_catalog_items_register_category
  after insert or update of category, deleted_at on public.catalog_items
  for each row execute function public.catalog_items_register_category();

-- ── the backfill: every custom category already on a live household item, the most common spelling ───────────────
insert into public.household_categories (household_id, name)
select distinct on (c.household_id, lower(c.name)) c.household_id, c.name
  from (
    select ci.household_id, btrim(ci.category) as name, count(*) as n
      from public.catalog_items ci
     where ci.is_global = false
       and ci.deleted_at is null
       and ci.household_id is not null
       and ci.category is not null
       and char_length(btrim(ci.category)) between 1 and 40
       and not public.is_standard_category(ci.category)
     group by ci.household_id, btrim(ci.category)
  ) c
 order by c.household_id, lower(c.name), c.n desc, c.name
on conflict (household_id, lower(btrim(name))) do nothing;

commit;

-- READ BACK (after commit): which_db; the table's grants for public / anon / authenticated exactly
--   authenticated=SELECT; RLS on with one SELECT policy; the four functions' ACLs (the three RPCs exactly
--   authenticated=EXECUTE, the two helpers nobody), secdef, config and CR-stripped body md5; the trigger; the backfill
--   (rows, households, and the live custom keys with no row — must be 0).
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body, p.prosecdef, p.proconfig,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('is_standard_category', 'create_household_category', 'rename_household_category',
                       'delete_household_category', 'catalog_items_register_category')
),
keys as (
  select distinct ci.household_id, lower(btrim(ci.category)) as k
    from public.catalog_items ci
   where ci.is_global = false and ci.deleted_at is null and ci.household_id is not null and ci.category is not null
     and char_length(btrim(ci.category)) between 1 and 40 and not public.is_standard_category(ci.category)
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select coalesce(string_agg(grantee || '=' || privs, ' ' order by grantee), '') from (
     select grantee, string_agg(privilege_type, ',' order by privilege_type) privs from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'household_categories' and grantee in ('PUBLIC', 'anon', 'authenticated')
      group by grantee) g) as table_grants,
  (select relrowsecurity from pg_class where oid = 'public.household_categories'::regclass) as rls_on,
  (select string_agg(polname || ':' || polcmd::text, ',' order by polname) from pg_policy where polrelid = 'public.household_categories'::regclass) as policies,
  (select string_agg(proname || '=' || acl || case when prosecdef then ' definer' else ' invoker' end
                     || ' ' || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body, ' | ' order by proname) from f) as functions,
  (select count(*) from f) as function_count,
  (select string_agg(tgname, ',') from pg_trigger where tgrelid = 'public.catalog_items'::regclass and not tgisinternal) as catalog_triggers,
  (select count(*) from public.household_categories) as saved_rows,
  (select count(distinct household_id) from public.household_categories) as saved_households,
  (select count(*) from keys k where not exists (select 1 from public.household_categories c
     where c.household_id = k.household_id and lower(btrim(c.name)) = k.k)) as keys_missing;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '100_household_categories'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '100_household_categories');
