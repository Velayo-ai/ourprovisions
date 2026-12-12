-- 094_events_slice2.sql — Events slice 2: household events (SPEC_events rev 6 §3, §7 slice 2; prompt 46f03fb).
--
-- A household event has a host (households.host_household_id, a home). Every live member of the host is aboard the
-- event, live (no rows copied): is_member_of gains a host branch, and the readers that list memberships or members
-- learn it. Guests of a household event see host members by first name and place only (E17). E19: set_event_host
-- attaches / detaches a host. One poll for the host's combined view: get_list_items_for_households(uuid[]).
--
--   1. is_member_of(p): a live member of p, OR p is a live event whose host the caller is a live member of.
--      Same signature, same grants (create or replace keeps the ACL). Reverse never: membership of E grants nothing on H.
--   2. The two policies still checking membership inline → is_member_of:
--        list_items.list_items_select (SELECT), catalog_items."household members can delete their custom items" (UPDATE).
--      (contributors_insert_own and the contributors SELECT were moved to is_member_of by 092.)
--   3. get_my_households: + the live events hosted by my homes, role 'via_host', minus any I'm a direct member of.
--      Same 7 columns (the role says how I reach it); direct rows first (joined_at), then via_host (starts_on).
--   4. get_household_member_profiles: + host members of a household event (via_host true, place_name = the host's
--      name), minus anyone with their own row. To a caller who is not a live member of the host (a guest), host members
--      come back as first name only: no clerk_id, no email (E17). Return type grows by two columns → drop and create;
--      ACL restored exactly (authenticated + owner). get_household_user_ids: + host member ids.
--   5. create_event: p_host_household_id (the caller must be a member of it; it must be a live home). A household
--      event gets no member rows: the creator is aboard through the host, like every host member.
--   6. set_event_host(p_event, p_host): attach (a member of both; the host a live home, never the event itself) or
--      detach (p_host null; a member of the event). Writes host_household_id as the owner, past the column lock (093),
--      the way update_event_dates writes the dates.
--   7. bootstrap_new_user (082 no-op branch) and join_household (no-op branch): a host member's tap on a household
--      event's invite is a no-op (no guest row, the code not burned).
--   8. Index households(host_household_id) where kind = 'event' and deleted_at is null (host → events readers).
--   9. get_list_items_for_households(uuid[]): each id checked with is_member_of (≤ 10 ids); rows tagged household_id;
--      catalog ownership as 092 (global, or the row's own household). get_list_items_for_household stays.
--  10. The one-trip shape (Step 0 #4) needs NO function change: a trip started in the host's combined view is the
--      host's shopping_sessions row; an event item checked in it writes list_items / list_item_events with the event's
--      household_id and cycle_id and the host's session_id (plain FKs, no household check), allowed for a host member
--      by is_member_of's host branch; Wrap up from All calls archive_trip_items / close_cycle once per list (client).
--      A home-only trip touches only functions this migration leaves alone (md5 read back in the report).
--  11. kind audit (E15): trip_reality keeps event trips IN (they are real trips: a combined trip is the host's session;
--      a standalone event's trips are judged by the same signals) — no change. No household count or R2 invite pivot
--      query exists in the database (Step 0 #8); none to filter. Store learning follows the session (shared, E15).
--      Staples stay per list (E16): get_list_items_for_households reads household_staples by each row's household.
--
-- Dev first; prod has no ledger. Read back: md5(replace(prosrc, E'\r', '')) per function, the policies' expressions,
-- every ACL below exactly, the index.

begin;

-- ── 1. is_member_of: the host branch ──
create or replace function public.is_member_of(p_household_id uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
  select exists (
    select 1
    from household_members hm
    join users      u on u.id = hm.user_id
    join households h on h.id = hm.household_id
    where u.clerk_id = (auth.jwt() ->> 'sub')
      and hm.household_id = p_household_id
      and hm.deleted_at is null
      and u.deleted_at  is null   -- account closed
      and h.deleted_at  is null   -- household soft-deleted
  ) or exists (
    -- 094: a live event whose host the caller is a live member of (household events; SPEC_events §3)
    select 1
    from households e
    join households       hh on hh.id = e.host_household_id
    join household_members hm on hm.household_id = hh.id
    join users             u on u.id = hm.user_id
    where e.id = p_household_id
      and e.kind = 'event'
      and e.deleted_at  is null
      and hh.deleted_at is null
      and u.clerk_id = (auth.jwt() ->> 'sub')
      and hm.deleted_at is null
      and u.deleted_at  is null
  );
$function$;

-- ── 2. the inline membership policies → is_member_of ──
drop policy if exists list_items_select on public.list_items;
create policy list_items_select on public.list_items
  for select to public
  using (is_member_of(household_id));

drop policy if exists "household members can delete their custom items" on public.catalog_items;
create policy "household members can delete their custom items" on public.catalog_items
  for update to public
  using (is_member_of(household_id))
  with check (is_member_of(household_id));

-- ── 3. get_my_households: + events hosted by my homes ──
create or replace function public.get_my_households()
 returns table(household_id uuid, name text, role text, kind text, starts_on date, ends_on date, host_household_id uuid)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select s.household_id, s.name, s.role, s.kind, s.starts_on, s.ends_on, s.host_household_id
  from (
    select
      h.id    as household_id,
      h.name  as name,
      hm.role as role,
      h.kind  as kind,                            -- 093
      h.starts_on as starts_on,                   -- 093
      h.ends_on as ends_on,                       -- 093
      h.host_household_id as host_household_id,   -- 093
      0 as lane, hm.joined_at as joined_at
    from household_members hm
    join households h on h.id = hm.household_id
    where hm.user_id = get_current_user_id()
      and hm.deleted_at is null
      and h.deleted_at is null
    union all
    -- 094: the live events hosted by a home I'm a live member of, unless I'm a member of the event myself
    select e.id, e.name, 'via_host'::text, e.kind, e.starts_on, e.ends_on, e.host_household_id,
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

-- ── 4. member profiles: + host members (E17: first name only to a guest) ──
drop function if exists public.get_household_member_profiles(uuid);
create function public.get_household_member_profiles(p_household_id uuid)
 returns table(user_id uuid, clerk_id text, full_name text, email text, via_host boolean, place_name text)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
#variable_conflict use_column
declare
  v_host uuid;
  v_host_name text;
  v_full boolean;
begin
  if not is_member_of(p_household_id) then
    raise exception 'get_household_member_profiles: not a member of household %', p_household_id using errcode = '42501';
  end if;

  -- today's rows: the household's own members
  return query
  select
    u.id as user_id,
    u.clerk_id,
    u.full_name,
    u.email,
    false as via_host,
    null::text as place_name
  from household_members hm
  join users u on u.id = hm.user_id
  where hm.household_id = p_household_id
  and hm.deleted_at is null;

  -- 094: a household event's host members, aboard through the host
  select e.host_household_id, hh.name into v_host, v_host_name
  from households e join households hh on hh.id = e.host_household_id
  where e.id = p_household_id and e.kind = 'event' and e.deleted_at is null and hh.deleted_at is null;
  if v_host is null then
    return;
  end if;

  -- E17: the full list to a host member; first name + place only to anyone else (a guest)
  v_full := exists (
    select 1 from household_members m
    where m.household_id = v_host and m.user_id = get_current_user_id() and m.deleted_at is null
  );

  return query
  select
    u.id as user_id,
    case when v_full then u.clerk_id else null end,
    case when v_full then u.full_name else nullif(split_part(btrim(coalesce(u.full_name, '')), ' ', 1), '') end,
    case when v_full then u.email else null end,
    true as via_host,
    v_host_name as place_name
  from household_members hm
  join users u on u.id = hm.user_id
  where hm.household_id = v_host
    and hm.deleted_at is null
    and u.deleted_at is null
    and not exists (
      select 1 from household_members d
      where d.household_id = p_household_id and d.user_id = hm.user_id and d.deleted_at is null
    );
end;
$function$;

create or replace function public.get_household_user_ids(p_household_id uuid)
 returns setof uuid
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  if not is_member_of(p_household_id) then
    raise exception 'get_household_user_ids: not a member of household %', p_household_id using errcode = '42501';
  end if;

  return query
  select hm.user_id from household_members hm
  where hm.household_id = p_household_id
  and hm.deleted_at is null
  union
  -- 094: a household event's host members
  select hm.user_id
  from households e
  join households hh on hh.id = e.host_household_id
  join household_members hm on hm.household_id = hh.id
  where e.id = p_household_id and e.kind = 'event' and e.deleted_at is null
    and hh.deleted_at is null and hm.deleted_at is null;
end;
$function$;

-- ── 5. create_event: a host ──
create or replace function public.create_event(p_name text, p_starts_on date, p_ends_on date, p_host_household_id uuid default null::uuid, p_carry jsonb default '{}'::jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_user_id uuid;
  v_name text;
  v_id uuid;
begin
  v_user_id := get_current_user_id();
  if v_user_id is null then
    raise exception 'create_event: caller not resolved' using errcode = '42501';
  end if;
  if p_carry is not null and p_carry <> '{}'::jsonb then
    raise exception 'create_event: carry-in is not yet available' using errcode = '0A000';
  end if;
  -- 094: a household event. The caller must be a member of the host, and the host a live home (no event hosts an event).
  if p_host_household_id is not null then
    if not exists (select 1 from households where id = p_host_household_id and kind = 'home' and deleted_at is null) then
      raise exception 'create_event: a host is a home' using errcode = '22023';
    end if;
    if not is_member_of(p_host_household_id) then
      raise exception 'create_event: not a member of the host' using errcode = '42501';
    end if;
  end if;
  if not can_host_event(p_host_household_id) then
    raise exception 'create_event: not allowed' using errcode = '42501';
  end if;
  v_name := nullif(btrim(coalesce(p_name, '')), '');
  if v_name is null then
    raise exception 'create_event: an event needs a name' using errcode = '22023';
  end if;
  if p_starts_on is null or p_ends_on is null then
    raise exception 'create_event: an event needs a start and an end' using errcode = '22023';
  end if;
  if p_ends_on < p_starts_on then
    raise exception 'create_event: an event ends on or after its first day' using errcode = '22023';
  end if;

  insert into households (name, created_by, kind, starts_on, ends_on, host_household_id)
  values (v_name, v_user_id, 'event', p_starts_on, p_ends_on, p_host_household_id)
  returning id into v_id;

  -- A standalone event's creator is its first member. A household event has no member rows of its own at creation:
  -- the creator, like every host member, is aboard through the host.
  if p_host_household_id is null then
    insert into household_members (household_id, user_id, role)
    values (v_id, v_user_id, 'owner');
  end if;

  return v_id;
end;
$function$;

-- ── 6. set_event_host (E19) ──
create or replace function public.set_event_host(p_event uuid, p_host uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if get_current_user_id() is null then
    raise exception 'set_event_host: caller not resolved' using errcode = '42501';
  end if;
  if not exists (select 1 from households where id = p_event and kind = 'event' and deleted_at is null) then
    raise exception 'set_event_host: not an event' using errcode = '22023';
  end if;
  if not is_member_of(p_event) then
    raise exception 'set_event_host: not a member of the event' using errcode = '42501';
  end if;
  if p_host is not null then
    if p_host = p_event or not exists (select 1 from households where id = p_host and kind = 'home' and deleted_at is null) then
      raise exception 'set_event_host: a host is a home' using errcode = '22023';
    end if;
    if not is_member_of(p_host) then
      raise exception 'set_event_host: not a member of the host' using errcode = '42501';
    end if;
  end if;

  update households
     set host_household_id = p_host, updated_at = now()
   where id = p_event;
end;
$function$;

-- ── 7. a host member's tap on a household event's invite is a no-op ──
CREATE OR REPLACE FUNCTION public.bootstrap_new_user(p_email text, p_invite_code text DEFAULT NULL::text, p_full_name text DEFAULT NULL::text, p_ref_code text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_clerk_id text;
  v_user_id uuid;
  v_household_id uuid;
  v_invite_id uuid;
  v_household_name text;
  v_is_new_user boolean;
  v_referrer_id uuid;
  v_referral_code text;
begin
  -- 0. Identity from the verified JWT. NOT a parameter — this is the whole point of
  -- Part 2. auth.jwt() is schema-qualified, so the pinned search_path does not affect it.
  v_clerk_id := auth.jwt() ->> 'sub';
  if v_clerk_id is null or v_clerk_id = '' then
    raise exception 'not authenticated'
      using errcode = '28000';
  end if;

  -- 1. Upsert the user — save full_name if provided, mint a referral code on first sight.
  --
  -- `xmax = 0` distinguishes an INSERT from an ON CONFLICT UPDATE in the same statement.
  -- That is the create-vs-return-visit signal, and it is what makes `referred_by` a
  -- write-once column: a returning user cannot be re-attributed by appending ?ref= to
  -- their URL, because the attribution branch below is gated on this flag.
  insert into users (clerk_id, email, full_name, referral_code)
  values (v_clerk_id, p_email, p_full_name, public.mint_referral_code())
  on conflict (clerk_id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, users.full_name),
        -- coalesce, never overwrite: a user minted before 042's backfill (or by it) keeps
        -- the code they already have. The code is stable for the life of the account.
        referral_code = coalesce(users.referral_code, excluded.referral_code)
  returning id, (xmax = 0) into v_user_id, v_is_new_user;

  select referral_code into v_referral_code from users where id = v_user_id;

  -- 1a. Referral attribution (D7/D10). New users only, write-once, never overwritten.
  -- Failure to resolve is SILENT AND HARMLESS — an unrecognised or stale ref code leaves
  -- referred_by null, which is exactly the organic-arrival value. A referral code must
  -- never be able to block a signup; that is the whole difference between ref and invite.
  if v_is_new_user and p_ref_code is not null and p_ref_code != '' then
    select id into v_referrer_id
    from users
    where referral_code = upper(p_ref_code)
      and deleted_at is null
      and id <> v_user_id;          -- self-referral rejected server-side

    if v_referrer_id is not null then
      update users
      set referred_by = v_referrer_id
      where id = v_user_id
        and referred_by is null;    -- belt and braces: write-once at the SQL level too
    end if;
  end if;

  -- 2. Handle invite code first (takes priority over existing household)
  if p_invite_code is not null and p_invite_code != '' then
    -- The liveness check is part of invite RESOLUTION (h.deleted_at is null in the join),
    -- so an invite pointing at a dead household simply does not resolve, and we fall
    -- through to step 3/4.
    --
    -- DO NOT "FIX" THIS BACK TO A RAISE. The exception rolls back the whole transaction,
    -- including the step-1 user upsert, so a brand-new user arriving on a stale invite
    -- link ends up with NO ACCOUNT, and pending_invite_code survives in the browser
    -- and re-fires on every reload. The user is wedged, unable to sign up at all, until
    -- they manually clear browser storage. Falling through costs nothing.
    select hi.id, hi.household_id into v_invite_id, v_household_id
    from household_invites hi
    join households h on h.id = hi.household_id
    where hi.code = upper(p_invite_code)
      and hi.deleted_at is null
      and hi.accepted_at is null
      and hi.expires_at > now()
      and h.deleted_at is null;

    if v_invite_id is not null then
      -- 082: the caller is already a LIVE member of the invite's household, so the
      -- tap is a no-op: the code is not burned (no accepted_at) and the role is not
      -- touched (an owner's tap used to demote them to member). They get the
      -- existing-household shape, for the invite's place. A soft-deleted member
      -- (left, then rejoined by invite) is not live and is revived below, as before.
      if exists (
        select 1 from household_members hm
        where hm.household_id = v_household_id
          and hm.user_id = v_user_id
          and hm.deleted_at is null
      ) or exists (
        -- 094: a live member of a household event's HOST already reaches the event (is_member_of's host branch),
        -- so their tap is a no-op too: no guest row, the code not burned.
        select 1 from households e
        join household_members hm on hm.household_id = e.host_household_id
        join households hh on hh.id = e.host_household_id
        where e.id = v_household_id
          and e.kind = 'event'
          and hm.user_id = v_user_id
          and hm.deleted_at is null
          and hh.deleted_at is null
      ) then
        select name into v_household_name
        from households where id = v_household_id;

        return json_build_object(
          'user_id', v_user_id,
          'household_id', v_household_id,
          'household_name', v_household_name,
          'joined_via_invite', false,
          'created_household', false,
          'referral_code', v_referral_code
        );
      end if;

      -- Revive a soft-deleted membership (leave-then-rejoin) or insert fresh.
      insert into household_members (household_id, user_id, role)
      values (v_household_id, v_user_id, 'member')
      on conflict (household_id, user_id)
        do update set deleted_at = null, role = 'member';

      update household_invites
      set accepted_by = v_user_id,
          accepted_at = now()
      where id = v_invite_id;

      select name into v_household_name
      from households where id = v_household_id;

      return json_build_object(
        'user_id', v_user_id,
        'household_id', v_household_id,
        'household_name', v_household_name,
        'joined_via_invite', true,
        'created_household', false,
        'referral_code', v_referral_code
      );
    end if;
  end if;

  -- 3. Check if user already has a household
  --
  -- ORDERING: hm.joined_at desc — most-recently-joined wins.
  -- CAVEAT: the revive branch above (and join_household) resets deleted_at but NOT
  -- joined_at, so a user who left and rejoined orders by their ORIGINAL join time.
  select hm.household_id into v_household_id
  from household_members hm
  join households h on h.id = hm.household_id
  where hm.user_id = v_user_id
    and hm.deleted_at is null
    and h.deleted_at is null
  order by hm.joined_at desc
  limit 1;

  if v_household_id is not null then
    select name into v_household_name
    from households where id = v_household_id;

    return json_build_object(
      'user_id', v_user_id,
      'household_id', v_household_id,
      'household_name', v_household_name,
      'joined_via_invite', false,
      'created_household', false,
      'referral_code', v_referral_code
    );
  end if;

  -- 4. Create a new household
  --
  -- THIS is the create-vs-join seam. `created_household` is true on this path and this
  -- path only — including for an EXISTING user who has left every household and is
  -- landing in a fresh one, which is correct: they are solo in an unnamed place, which
  -- is precisely the state the welcome sheet exists to resolve.
  insert into households (name, created_by)
  values ('My Household', v_user_id)
  returning id into v_household_id;

  insert into household_members (household_id, user_id, role)
  values (v_household_id, v_user_id, 'owner');

  return json_build_object(
    'user_id', v_user_id,
    'household_id', v_household_id,
    'household_name', 'My Household',
    'joined_via_invite', false,
    'created_household', true,
    'referral_code', v_referral_code
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.join_household(p_invite_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_clerk_id       text;
  v_user_id        uuid;
  v_code           text;
  v_invite         household_invites%rowtype;
  v_household_name text;
  v_existing_id    uuid;
  v_was_deleted    boolean := false;
  v_revived        boolean := false;
begin
  v_clerk_id := auth.jwt()->>'sub';
  if v_clerk_id is null then
    raise exception 'join_household: no clerk subject on JWT';
  end if;

  select id into v_user_id from users
  where clerk_id = v_clerk_id and deleted_at is null;
  if v_user_id is null then
    raise exception 'join_household: no user for clerk_id %', v_clerk_id;
  end if;

  v_code := upper(trim(p_invite_code));

  select * into v_invite from household_invites where upper(trim(code)) = v_code;

  if v_invite.id is not null and (exists (
       select 1 from household_members hm
        where hm.household_id = v_invite.household_id
          and hm.user_id = v_user_id
          and hm.deleted_at is null
     ) or exists (
       -- 094: a live member of a household event's HOST already reaches it: the tap is a no-op (no guest row).
       select 1 from households e
         join household_members hm on hm.household_id = e.host_household_id
         join households hh on hh.id = e.host_household_id
        where e.id = v_invite.household_id
          and e.kind = 'event'
          and hm.user_id = v_user_id
          and hm.deleted_at is null
          and hh.deleted_at is null
     )) then
    select name into v_household_name from households
     where id = v_invite.household_id and deleted_at is null;
    if v_household_name is not null then
      return json_build_object(
        'household_id',   v_invite.household_id,
        'household_name', v_household_name,
        'revived',        false
      );
    end if;
  end if;

  if v_invite.id is null or v_invite.deleted_at is not null then
    raise exception 'Invite not found.' using errcode = 'P0002';
  end if;

  select name into v_household_name from households
   where id = v_invite.household_id and deleted_at is null;
  if v_household_name is null then
    raise exception 'Invite not found.' using errcode = 'P0002';
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'This invite has already been used.' using errcode = 'P0002';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'This invite has expired.' using errcode = 'P0002';
  end if;

  select id into v_existing_id from household_members
   where household_id = v_invite.household_id and user_id = v_user_id;
  if v_existing_id is not null then
    select (deleted_at is not null) into v_was_deleted
      from household_members where id = v_existing_id;
    v_revived := v_was_deleted;
  end if;

  insert into household_members (household_id, user_id, role, deleted_at)
  values (v_invite.household_id, v_user_id, 'member', null)
  on conflict (household_id, user_id)
  do update set deleted_at = null, role = 'member';

  update household_invites
     set accepted_by = v_user_id,
         accepted_at = now()
   where id = v_invite.id;

  return json_build_object(
    'household_id',   v_invite.household_id,
    'household_name', v_household_name,
    'revived',        v_revived
  );
end;
$function$;

-- ── 8. host → events ──
create index if not exists idx_households_host_event
  on public.households (host_household_id)
  where kind = 'event' and deleted_at is null;

-- ── 9. one poll for the host's combined view ──
create or replace function public.get_list_items_for_households(p_household_ids uuid[])
 returns table(household_id uuid, id uuid, catalog_item_id uuid, quantity integer, price_per_unit numeric, status text, added_by uuid, name text, category text, is_staple boolean, picked_by_labels text[])
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_id uuid;
begin
  if p_household_ids is null or cardinality(p_household_ids) = 0 then
    return;
  end if;
  if cardinality(p_household_ids) > 10 then
    raise exception 'get_list_items_for_households: at most 10 lists' using errcode = '22023';
  end if;
  foreach v_id in array p_household_ids loop
    if v_id is null or not is_member_of(v_id) then
      raise exception 'get_list_items_for_households: not a member of household %', v_id using errcode = '42501';
    end if;
  end loop;

  return query
  select
    li.household_id,
    li.id, li.catalog_item_id, li.quantity, li.price_per_unit,
    li.status, li.added_by,
    ci.name, ci.category,
    exists (
      select 1 from household_staples hs
      where hs.household_id = li.household_id
        and hs.catalog_item_id = ci.id
    ) as is_staple,
    li.picked_by_labels
  from list_items li
  join catalog_items ci on ci.id = li.catalog_item_id
  where li.household_id = any(p_household_ids)
    and li.deleted_at is null
    and li.status in ('pending','bought')
    and ci.deleted_at is null
    and (ci.is_global or ci.household_id = li.household_id);   -- 092: never another household's custom item
end;
$function$;

-- ── grants: revoke from everyone, then exactly what the read-back expects ──
revoke all on function public.get_household_member_profiles(uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_event_host(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.get_list_items_for_households(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.get_household_member_profiles(uuid) to authenticated;
grant execute on function public.set_event_host(uuid, uuid) to authenticated;
grant execute on function public.get_list_items_for_households(uuid[]) to authenticated;

commit;
