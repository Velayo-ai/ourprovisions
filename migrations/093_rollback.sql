-- 093_rollback.sql — undoes 093 (Events slice 1). Run only with no kind = 'event' rows left that matter: it
-- soft-deletes nothing and DROPS the event columns, so any event becomes an ordinary household first (check below).
-- It also puts back households_insert (WITH CHECK true) and the INSERT grant, i.e. reopens the gap 093 closed.
begin;
do $$ begin
  if exists (select 1 from public.households where kind = 'event' and deleted_at is null) then
    raise exception '093 rollback: live events exist — decide what happens to them first';
  end if;
end $$;
drop trigger if exists trg_household_invites_event_expiry on public.household_invites;
drop function if exists public.household_invites_event_expiry();
drop trigger if exists trg_households_lock_event_columns on public.households;
drop function if exists public.households_lock_event_columns();
drop function if exists public.update_event_dates(uuid, date, date);
drop function if exists public.create_event(text, date, date, uuid, jsonb);
drop function if exists public.can_host_event(uuid);

drop function if exists public.get_my_households();
create function public.get_my_households()
returns table(household_id uuid, name text, role text)
language sql stable security definer set search_path to 'public'
as $function$
  select
    h.id    as household_id,
    h.name  as name,
    hm.role as role
  from household_members hm
  join households h on h.id = hm.household_id
  where hm.user_id = get_current_user_id()
    and hm.deleted_at is null
    and h.deleted_at is null
  order by hm.joined_at asc;
$function$;
revoke all on function public.get_my_households() from public, anon, authenticated;
grant execute on function public.get_my_households() to authenticated, service_role;

alter table public.households drop constraint if exists households_event_links;
alter table public.households drop constraint if exists households_event_dates;
alter table public.households drop constraint if exists households_kind_valid;
alter table public.households drop column if exists brought_back_from;
alter table public.households drop column if exists ends_on;
alter table public.households drop column if exists starts_on;
alter table public.households drop column if exists host_household_id;
alter table public.households drop column if exists kind;

grant insert on public.households to authenticated;
create policy households_insert on public.households for insert to public with check (true);
commit;
