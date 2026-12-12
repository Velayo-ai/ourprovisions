-- 096_event_combined_view.sql — E22 (SPEC_events rev 7; prompt d02c541 Part 1): the host's combined view becomes a
-- per-event setting. Dan's walk 2026-12-06: Christmas Eve 2026 (Dec 24, hosted by Madbury_Dev, items on its list)
-- showed no All · Home · Christmas Eve pills on Dec 6, under slice 2's fixed starts_on − 14 days window.
--
--   1. households.combined_view text not null default 'auto', check in ('auto','always','never'). Meaningful only for
--      a household event (kind 'event' with a host); homes and standalone events ignore it. Shared by the host
--      household, not per person.
--   2. households_lock_event_columns: + combined_view, so a direct PATCH (current_user authenticated / anon) is refused
--      like the other event columns. set_event_combined_view (security definer, current_user = its owner) writes it.
--   3. set_event_combined_view(p_event, p_value): the event must be a live event with a host; the caller must be a
--      live member of the HOST (a guest is refused, 42501; a member of neither too); p_value one of the three (22023).
--   4. get_my_households: + combined_view and has_items (the event's list has a live row: quantity > 0, not deleted)
--      so the client can apply 'auto' (items, or from starts_on − 14 days) without reading the event's list. Homes
--      return 'auto' / false. Return type grows → drop and create; ACL restored exactly as it stood
--      (postgres, authenticated, service_role EXECUTE).
--
-- Grants: set_event_combined_view revoked from public, anon, authenticated, service_role first; EXECUTE to
-- authenticated only. Read back exactly. The column needs no grant: households' table privileges are unchanged, and
-- the lock refuses a client write.
-- Dev first; prod has no ledger. Read back: the column + its check, md5(replace(prosrc, E'\r','')) per function,
-- every ACL exactly, the trigger still attached.

begin;

-- ── 1. the column ──
alter table public.households
  add column if not exists combined_view text not null default 'auto';
alter table public.households drop constraint if exists households_combined_view_valid;
alter table public.households
  add constraint households_combined_view_valid check (combined_view in ('auto', 'always', 'never'));
comment on column public.households.combined_view is
  '096 (E22): a household event''s place on its host''s list — auto (items, or from starts_on − 14 days), always, never. Set only by set_event_combined_view; locked against client UPDATE (households_lock_event_columns).';

-- ── 2. the lock ──
create or replace function public.households_lock_event_columns()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  -- 093: a client role never changes what an event is or when it runs; create_event / update_event_dates
  -- (security definer, current_user = their owner) are the only writers. 096: + combined_view (set_event_combined_view).
  if current_user in ('authenticated', 'anon')
     and (new.kind is distinct from old.kind
          or new.host_household_id is distinct from old.host_household_id
          or new.starts_on is distinct from old.starts_on
          or new.ends_on is distinct from old.ends_on
          or new.brought_back_from is distinct from old.brought_back_from
          or new.combined_view is distinct from old.combined_view) then
    raise exception 'households: kind, host, dates and combined view change only through their functions'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- ── 3. the setter ──
create or replace function public.set_event_combined_view(p_event uuid, p_value text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_host uuid;
begin
  if get_current_user_id() is null then
    raise exception 'set_event_combined_view: caller not resolved' using errcode = '42501';
  end if;
  if p_value is null or p_value not in ('auto', 'always', 'never') then
    raise exception 'set_event_combined_view: auto, always or never' using errcode = '22023';
  end if;
  select host_household_id into v_host
  from households where id = p_event and kind = 'event' and deleted_at is null;
  if v_host is null then
    raise exception 'set_event_combined_view: not a household event' using errcode = '22023';
  end if;
  -- host members only: a live member row of the host itself (not is_member_of(p_event), which a guest passes)
  if not exists (
    select 1 from household_members hm join households hh on hh.id = hm.household_id
    where hm.household_id = v_host and hm.user_id = get_current_user_id()
      and hm.deleted_at is null and hh.deleted_at is null
  ) then
    raise exception 'set_event_combined_view: not a member of the host' using errcode = '42501';
  end if;

  update households
     set combined_view = p_value, updated_at = now()
   where id = p_event;
end;
$function$;

revoke all on function public.set_event_combined_view(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.set_event_combined_view(uuid, text) to authenticated;

-- ── 4. get_my_households: + combined_view, has_items ──
drop function if exists public.get_my_households();
create function public.get_my_households()
 returns table(household_id uuid, name text, role text, kind text, starts_on date, ends_on date, host_household_id uuid,
               combined_view text, has_items boolean)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select s.household_id, s.name, s.role, s.kind, s.starts_on, s.ends_on, s.host_household_id,
         s.combined_view,
         -- 096: an event's list has a live row (the 'auto' rule); a home never needs it
         case when s.kind = 'event' then exists (
           select 1 from list_items li where li.household_id = s.household_id and li.deleted_at is null and li.quantity > 0
         ) else false end as has_items
  from (
    select
      h.id    as household_id,
      h.name  as name,
      hm.role as role,
      h.kind  as kind,                            -- 093
      h.starts_on as starts_on,                   -- 093
      h.ends_on as ends_on,                       -- 093
      h.host_household_id as host_household_id,   -- 093
      h.combined_view as combined_view,           -- 096
      0 as lane, hm.joined_at as joined_at
    from household_members hm
    join households h on h.id = hm.household_id
    where hm.user_id = get_current_user_id()
      and hm.deleted_at is null
      and h.deleted_at is null
    union all
    -- 094: the live events hosted by a home I'm a live member of, unless I'm a member of the event myself
    select e.id, e.name, 'via_host'::text, e.kind, e.starts_on, e.ends_on, e.host_household_id, e.combined_view,
           1 as lane, null::timestamptz
    from household_members hm
    join households hh on hh.id = hm.household_id
    join households e  on e.host_household_id = hh.id
    where hm.user_id = get_current_user_id()
      and hm.deleted_at is null
      and hh.deleted_at is null
      and e.kind = 'event'
      and e.deleted_at is null
      and not exists (
        select 1 from household_members d
        where d.household_id = e.id and d.user_id = hm.user_id and d.deleted_at is null
      )
  ) s
  order by s.lane, s.joined_at asc nulls last, s.starts_on asc nulls last, s.household_id;
$function$;

revoke all on function public.get_my_households() from public, anon, authenticated, service_role;
grant execute on function public.get_my_households() to authenticated, service_role;

commit;
