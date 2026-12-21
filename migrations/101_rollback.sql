-- 101_rollback.sql — undoes 101_builtin_category_labels.sql. NEVER APPLIED unless 101 must be undone.
-- Puts back 100's is_standard_category (raw names only) and 100's delete_household_category, then adds the check
-- constraint again. Nothing else changed in 101; no data moves either way ("Bakery & Bread" becomes a name a household
-- can save again).
-- APPLY through the CLI (`npx --no-install supabase db query --linked -f`). Run as postgres. Dev: delete the 101 ledger
--   row after (below).

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '101 rollback: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '101 rollback: run as postgres — current_user is %', current_user;
  end if;
end
$preflight$;

-- 100's bodies, verbatim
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

revoke all on function public.delete_household_category(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.delete_household_category(uuid, text, text) to authenticated;

alter table public.household_categories drop constraint household_categories_not_standard;
alter table public.household_categories
  add constraint household_categories_not_standard check (not public.is_standard_category(name));

commit;

select (select system_identifier from pg_control_system())::text as which_db,
       (select string_agg(p.proname || ' ' || md5(replace(p.prosrc, E'\r', '')), ' | ' order by p.proname) from pg_proc p
         where p.pronamespace = 'public'::regnamespace and p.proname in ('is_standard_category', 'delete_household_category')) as bodies,
       public.is_standard_category('Bakery & Bread') as label_is_builtin;
-- expect 100's md5s: delete_household_category b2576e6a…, is_standard_category f3bb045f…; label_is_builtin false

-- LEDGER (dev only):
-- delete from supabase_migrations.schema_migrations where name = '101_builtin_category_labels';
