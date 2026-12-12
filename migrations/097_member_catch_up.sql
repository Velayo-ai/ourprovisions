-- 097_member_catch_up.sql — the member list catches up (prompt d02c541 Part 2; Dan's walk 2026-12-06: Cisco Dan
-- joined Golf Weekend Spring 2027 while Dan's app had it open; Dan's app kept "1 aboard" and no "Added by" on Cisco
-- Dan's items until a switch). The client refreshes the open place's members when a list poll names a contributor it
-- doesn't know (no server change). This migration adds the two things the client can't get today:
--
--   1. get_contributor_names(p_household_id) → (user_id, first_name): everyone who contributed to a live row of the
--      place's list, members or not — so a contributor who has LEFT is still "Added by <first name>". First name only
--      (at or below 095's level: never an email, never a clerk id, never a full name). The caller must be able to read
--      the list (is_member_of, 42501 otherwise). A closed account (users.deleted_at) gives no name: the client says
--      "Added by someone who left".
--   2. get_my_households: + member_count, the people aboard each place (its own live members, plus a household
--      event's live host members who aren't members themselves — the client's merged member list). The existing 30 s
--      presence read carries it, so a join with no item yet still updates "N aboard" within one presence cycle, with no
--      new request. Return type grows → drop and create; ACL restored exactly (postgres, authenticated, service_role).
--
-- Both read-only, security definer, search_path public. get_contributor_names: revoked from public, anon,
-- authenticated, service_role first; EXECUTE to authenticated. Read back md5 + ACL exactly.
-- Dev only for now: prod's get_my_households is the pre-093 shape (no event columns), so a prod promotion of Part 2
-- either ships without this (the client degrades: the contributor refresh alone) or with a prod-shaped variant.

begin;

create or replace function public.get_contributor_names(p_household_id uuid)
 returns table(user_id uuid, first_name text)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not is_member_of(p_household_id) then
    raise exception 'get_contributor_names: not a member of household %', p_household_id using errcode = '42501';
  end if;
  return query
  select distinct u.id as user_id, nullif(split_part(btrim(coalesce(u.full_name, '')), ' ', 1), '') as first_name
  from list_item_contributors c
  join list_items li on li.id = c.list_item_id
  join users u on u.id = c.user_id
  where li.household_id = p_household_id
    and li.deleted_at is null
    and u.deleted_at is null;
end;
$function$;

revoke all on function public.get_contributor_names(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_contributor_names(uuid) to authenticated;

drop function if exists public.get_my_households();
create function public.get_my_households()
 returns table(household_id uuid, name text, role text, kind text, starts_on date, ends_on date, host_household_id uuid,
               combined_view text, has_items boolean, member_count integer)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select s.household_id, s.name, s.role, s.kind, s.starts_on, s.ends_on, s.host_household_id,
         s.combined_view,
         -- 096: an event's list has a live row (the 'auto' rule); a home never needs it
         case when s.kind = 'event' then exists (
           select 1 from list_items li where li.household_id = s.household_id and li.deleted_at is null and li.quantity > 0
         ) else false end as has_items,
         -- 097: the people aboard — own live members, plus a household event's live host members
         (select count(distinct x.user_id)::integer from (
            select m.user_id from household_members m where m.household_id = s.household_id and m.deleted_at is null
            union
            select hm2.user_id from household_members hm2 join households hh2 on hh2.id = hm2.household_id
            where hm2.household_id = s.host_household_id and s.kind = 'event' and hm2.deleted_at is null and hh2.deleted_at is null
          ) x) as member_count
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
