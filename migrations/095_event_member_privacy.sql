-- 095_event_member_privacy.sql — inside an event, everyone is first name only (prompt 9ce3884 Part 3, Dan's walk
-- 2026-12-06: three guests of Cassy's standalone event, who share no home, saw each other's emails).
--
-- get_household_member_profiles: a caller sees a member's email (and clerk id, and full name) only when both are
-- live members of the same kind = 'home' household. Otherwise the member comes back as first name only: no email, no
-- clerk id (plus place, for a household event's host members, as 094). The caller's own row always comes back whole
-- (the client finds "me" by clerk id). Homes are unchanged: every live member of a home shares that home.
-- 094's host-member rule (full to a live member of the host) is this rule's special case: the host is a home.
--
-- Same signature and return type as 094 → create or replace; the ACL stays as it is (read back exactly:
-- postgres=X/postgres, authenticated=X/postgres). Dev first; prod has no ledger.
-- Read back: md5(replace(prosrc, E'\r', '')) and proacl.

begin;

create or replace function public.get_household_member_profiles(p_household_id uuid)
 returns table(user_id uuid, clerk_id text, full_name text, email text, via_host boolean, place_name text)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
#variable_conflict use_column
declare
  v_me uuid := get_current_user_id();
  v_host uuid;
  v_host_name text;
begin
  if not is_member_of(p_household_id) then
    raise exception 'get_household_member_profiles: not a member of household %', p_household_id using errcode = '42501';
  end if;

  -- the household's own members
  return query
  select
    u.id as user_id,
    case when w.whole then u.clerk_id end,
    case when w.whole then u.full_name else nullif(split_part(btrim(coalesce(u.full_name, '')), ' ', 1), '') end,
    case when w.whole then u.email end,
    false as via_host,
    null::text as place_name
  from household_members hm
  join users u on u.id = hm.user_id
  cross join lateral (
    -- whole: the caller, or someone the caller shares a live home with
    select (u.id = v_me or exists (
      select 1
      from household_members a
      join household_members b on b.household_id = a.household_id
      join households h on h.id = a.household_id
      where a.user_id = v_me and b.user_id = u.id
        and a.deleted_at is null and b.deleted_at is null
        and h.kind = 'home' and h.deleted_at is null
    )) as whole
  ) w
  where hm.household_id = p_household_id
  and hm.deleted_at is null;

  -- 094: a household event's host members, aboard through the host
  select e.host_household_id, hh.name into v_host, v_host_name
  from households e join households hh on hh.id = e.host_household_id
  where e.id = p_household_id and e.kind = 'event' and e.deleted_at is null and hh.deleted_at is null;
  if v_host is null then
    return;
  end if;

  return query
  select
    u.id as user_id,
    case when w.whole then u.clerk_id end,
    case when w.whole then u.full_name else nullif(split_part(btrim(coalesce(u.full_name, '')), ' ', 1), '') end,
    case when w.whole then u.email end,
    true as via_host,
    v_host_name as place_name
  from household_members hm
  join users u on u.id = hm.user_id
  cross join lateral (
    -- whole: the caller, or someone the caller shares a live home with
    select (u.id = v_me or exists (
      select 1
      from household_members a
      join household_members b on b.household_id = a.household_id
      join households h on h.id = a.household_id
      where a.user_id = v_me and b.user_id = u.id
        and a.deleted_at is null and b.deleted_at is null
        and h.kind = 'home' and h.deleted_at is null
    )) as whole
  ) w
  where hm.household_id = v_host
    and hm.deleted_at is null
    and u.deleted_at is null
    and not exists (
      select 1 from household_members d
      where d.household_id = p_household_id and d.user_id = hm.user_id and d.deleted_at is null
    );
end;
$function$;

commit;
