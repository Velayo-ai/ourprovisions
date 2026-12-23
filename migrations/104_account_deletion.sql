-- 104_account_deletion.sql — delete my account, and hand over a place (SPEC_account_deletion, prompt 17adf35 part 3).
--
-- Was 103 in the draft of 2026-12-23; Dan the same day: the created_by lock ships alone as 103 (applied on dev), this
-- becomes 104. NOT APPLIED ANYWHERE (Dan: "Don't apply 104 yet"). Proofs: 104_proofs.sql, run on dev with this body
-- spliced in, rolled back. Apply order when Dan says go: the proofs again, dev through the CLI, the read-back, the Edge
-- Function on dev, then the client.
-- PROOFS ON DEV 2026-12-23 (body spliced in, rolled back; 103 applied): 45/46 on the first full run: proof 18 assumed
--   a fixed order for the places after the hosted events, which is uuid order (random); the proof now checks the set
--   and E5 before H2, and account_deletion_state keeps the purge order explicitly (with ordinality). Then 46/46, twice.
--   Two helper bugs in the proofs file itself (= any ((select array_agg…)) → array(select …)) were fixed first.
-- APPLIED ON DEV 2026-12-23 19:56Z (Dan: "yes go ahead with all four on dev"), through the CLI, after the proofs again
--   (75/75, rolled back). Read-back: account_deletions no client grant, RLS on, no policy; trg_users_refuse_deleted_clerk;
--   14 functions, each ACL as granted, definer, search_path "", every stored body's md5 = this file's. Ledger
--   20261223195611 104_account_deletion. NOT ON PROD (A9 first).
-- DESIGN REVIEW FIXES (prompt 76dedf5, 2026-12-23; reviewed at 07f180f). Proofs 73/73 on dev, rolled back.
--   1  Lock before planning: delete_account_begin locks every place the person is in or created (and the household
--      events those host), in id order, before the plan, then their own users row. A second deletion waits and plans
--      with the first gone; a join (its member row's key-share lock on the place) waits too.
--   2  Nobody left without an owner: every open invite to a place being purged closes (whoever made it); a purge that
--      finds a live member hands the place to the member who joined earliest (household_set_owner) and takes it off
--      the list. A hosted event whose host gained a member: the host is handed over, the event follows it.
--   3  delete_account_begin(p_clerk_id, p_delete_content, p_purge_shown uuid[]): the ids screen 2 listed as deleted.
--      A plan that would purge any other refuses with OPD01 and changes nothing. Fewer is fine.
--   4  A stuck place (D4, or a host whose events are all stuck) is recorded in places_stuck (not raised, so it
--      commits); purged_at is set once every place is done or stuck, so objects / complete / clerk_id's 24 h go on.
--      account_deletion_state reports places_stuck; the daily job keeps returning the deletion until it's resolved.
--   5  Switch on: the header photo of a place that carries on goes when they uploaded it (storage owner_id, read
--      before D5): its path joins the objects to remove and the place's photo columns reset.
--   6  A crew they leave with no live member goes (households.crew_id cleared, its member rows, the crew).
--   +  account_deletion_dry_run(clerk_id), service_role: the plan as counts, nothing written (the Edge Function's dry
--      run reads it; no other service-role path reads a plan without starting the deletion).
--
-- WHAT THIS ADDS
--   · public.account_deletions (A8): one row per deletion, written only by the functions below. No client grants, RLS
--     on with no policy. Holds the old clerk_id until 24 h after completion (the "no coming back" guard), the switch,
--     the places to purge, the storage objects still to remove, and a timestamp per step. Counts only, no names.
--   · public.account_deletion_plan(user) — THE one place the outcome of every place is decided (A4). The preview
--     (screen 2) and the deletion both read it, so the screen can never say something the deletion won't do.
--       homes and standalone events:  others → the owner hands over to the member who joined earliest, then leaves
--                                      / a member leaves; no others → purge; created by them and soft-deleted earlier
--                                      → purge.
--       household events (hosted):    host purged → purged with it, UNLESS a live guest remains: then it is detached
--                                      and the earliest guest owns it (PROPOSAL, see D1 below); host carries on →
--                                      created_by moves to the host's owner (the new one when the host is handed over);
--                                      a guest leaves.
--   · public.household_set_owner(place, user) — the ONE way ownership moves (A13): swaps role owner/member and sets
--     households.created_by in one statement set, the place locked. Used by A4 and by transfer_household_owner.
--   · public.transfer_household_owner(p_household_id, p_new_owner) — A13, for the signed-in owner. EXECUTE authenticated.
--   · public.account_deletion_preview() — screen 2 for the signed-in person: each place, its outcome, the new owner's
--     first name, whether the recipes-and-photos switch shows. EXECUTE authenticated.
--   · public.delete_account_begin(p_clerk_id, p_delete_content, p_purge_shown) — A8 step 2, ONE transaction: A7 (when on), A4, A5,
--     the empty marker, the account_deletions row. A second call returns the same answer. EXECUTE service_role.
--   · public.purge_household(p_deletion_id, p_household_id) — A6, one place per call (one transaction each), only a
--     place on that deletion's plan, the place locked, refused while it has a live member with an open account.
--     Returns the storage objects to remove (folders and paths). EXECUTE service_role.
--   · public.account_deletion_mark(p_deletion_id, p_step) — stamps 'clerk' / 'objects' / 'complete'. service_role.
--   · public.account_deletions_due() — the daily job: clears clerk_id 24 h after completion, returns every unfinished
--     deletion with what is left. service_role.
--   · Trigger users_refuse_deleted_clerk on users (BEFORE INSERT OR UPDATE OF clerk_id): a clerk_id with a deletion
--     row can't come back — through bootstrap_new_user OR the direct insert the users_insert policies allow (C2).
--   · (C3, the created_by lock, is 103_created_by_lock, applied first on its own: only definer functions move
--     households.created_by, which household_set_owner and the deletion functions are. The preflight requires it.)
--   · trip_records (prompt): wrapped_by is cleared (null) for the person; a place purged takes its records with it.
--
-- DECISIONS (Dan 2026-12-23: "Yes to D1–D7 as you recommend")
--   D1  Hosted event of a purged home that still has a live guest: detached, earliest guest owns it (the spec says
--       "purged with it", which A6's guard forbids while a guest is live). Purged only when no guest is left.
--   D2  Purging a place deletes its gifts; other households' RECEIPTS of those gifts cascade (072 FK). Their copied
--       meals and photos stay (they are the receiver's). The "other households unchanged" proof excepts receipts.
--   D3  A soft-deleted place they created is purged even if someone's member row is still live there (the place is
--       already gone for everyone). The guard applies to live places only.
--   D4  A purge is refused when another place still uses this place's custom items (pre-092 data): nothing is
--       deleted. Since fix 4 it is recorded as stuck (not an error) and the daily job reports and retries it. No
--       silent cross-household loss.
--   D5  storage.objects.owner_id (the uploader's Clerk id) is cleared for every object they uploaded, so no Clerk id
--       stays anywhere. The preflight refuses to run if postgres can't update storage.objects.
--   D6  With the switch ON, gifts of their recipes are revoked (the gift link stops; the snapshot stays readable only
--       to the giving household's members, as any revoked gift) and the gift photos are removed.
--   D7  Ownership: a place's owner = households.created_by AND that person's live role='owner' row (homes and
--       standalone events). transfer_household_owner refuses a caller who has only one of the two. Real data, read
--       2026-12-23: one home on dev and one on prod predate owner rows (the creator joined as 'member', no owner row);
--       the app shows nobody there as owner (App isHouseholdCreator), so A13 is not offered and its refusal changes
--       nothing. A4 still treats the creator as owner (hand_over). No backfill here: that would change what a real
--       family sees (Delete, Remove member); it is Dan's call, separately.
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`), never the SQL editor (CRLF).
--   PARSE CHECK = this file with `commit;` → `rollback;`. Proofs: 104_proofs.sql. ROLLBACK: 104_rollback.sql (drops
--   what this adds; 103's lock stays; it can't bring back a deleted account).
-- PROD: not in this prompt. A9 first: a verified off-site pg_dump of prod right before, on Dan's go.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '104: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '104: run as postgres — current_user is %', current_user;
  end if;
  if to_regclass('public.account_deletions') is not null then
    raise exception '104: public.account_deletions already exists';
  end if;
  if to_regclass('public.trip_records') is null then
    raise exception '104: 102 (trip_records) first';
  end if;
  if (select md5(replace(p.prosrc, E'\r', '')) from pg_proc p
       where p.oid = to_regprocedure('public.households_lock_event_columns()')) is distinct from '8b8f9467b4a0a55ebf13cad0480aa486' then
    raise exception '104: 103 (the created_by lock) first';
  end if;
  if to_regprocedure('public.is_member_of(uuid)') is null
     or to_regprocedure('public.get_current_user_id()') is null
     or to_regprocedure('public.households_lock_event_columns()') is null then
    raise exception '104: is_member_of / get_current_user_id / households_lock_event_columns missing';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner_id') then
    raise exception '104: storage.objects.owner_id missing (D5)';
  end if;
  if not has_table_privilege('postgres', 'storage.objects', 'UPDATE') then
    raise exception '104: postgres cannot UPDATE storage.objects (D5) — decide before applying';
  end if;
end
$preflight$;

-- ── 1. the table ────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.account_deletions (
  id                   uuid        primary key default gen_random_uuid(),
  user_id              uuid        not null references public.users(id),  -- the empty marker; it stays
  clerk_id             text        null,                                  -- cleared 24 h after completed_at
  delete_content       boolean     not null default false,                -- A7's switch
  places_purge         uuid[]      not null default '{}',                 -- hosted events first
  places_done          uuid[]      not null default '{}',
  places_stuck         uuid[]      not null default '{}',                 -- fix 4: refused for now (D4), retried daily
  pending_objects      jsonb       not null default '[]'::jsonb,          -- [{bucket, path} | {bucket, prefix}]
  counts               jsonb       not null default '{}'::jsonb,          -- rows touched per step; never ids or names
  requested_at         timestamptz not null default now(),
  db_done_at           timestamptz null,
  clerk_done_at        timestamptz null,
  purged_at            timestamptz null,
  objects_done_at      timestamptz null,
  completed_at         timestamptz null,
  clerk_id_cleared_at  timestamptz null
);
create unique index account_deletions_user_key on public.account_deletions (user_id);
create unique index account_deletions_clerk_key on public.account_deletions (clerk_id) where clerk_id is not null;
comment on table public.account_deletions is
  '104 (SPEC_account_deletion A8): one row per account deletion, written only by delete_account_begin / purge_household / account_deletion_mark / account_deletions_due. clerk_id is the "no coming back" guard (users_refuse_deleted_clerk) and is cleared 24 h after completed_at; what stays is a random id and dates. No client grants.';
alter table public.account_deletions enable row level security;
revoke all on table public.account_deletions from public, anon, authenticated, service_role;

-- ── 3. no coming back by accident (A8, C2) ──────────────────────────────────────────────────────────────────────────
create or replace function public.users_refuse_deleted_clerk()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if exists (select 1 from public.account_deletions d where d.clerk_id = new.clerk_id) then
    raise exception 'this account was deleted' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_users_refuse_deleted_clerk on public.users;
create trigger trg_users_refuse_deleted_clerk
  before insert or update of clerk_id on public.users
  for each row execute function public.users_refuse_deleted_clerk();

-- ── 4. the next owner: the live member with an open account who joined earliest ──────────────────────────────────────
create or replace function public.account_deletion_successor(p_household uuid, p_leaving uuid)
 returns uuid
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select m.user_id
    from public.household_members m
    join public.users u on u.id = m.user_id
   where m.household_id = p_household
     and m.deleted_at is null
     and u.deleted_at is null
     and m.user_id <> p_leaving
   order by m.joined_at asc nulls last, m.id
   limit 1;
$function$;

-- ── 5. the plan (A4): every place the person is in or created, and what happens to it ─────────────────────────────
create or replace function public.account_deletion_plan(p_user uuid)
 returns table (household_id uuid, place_name text, place_kind text, hosted_by uuid, was_deleted boolean,
                outcome text, new_owner uuid)
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  r       record;
  v_next  uuid;
  v_host  jsonb;
  v_out   jsonb := '[]'::jsonb;
begin
  -- pass 1: homes and standalone events
  for r in
    select h.id, h.name, h.kind, h.created_by, h.deleted_at, m.role as my_role
      from public.households h
      left join public.household_members m
        on m.household_id = h.id and m.user_id = p_user and m.deleted_at is null
     where h.host_household_id is null
       and ((h.deleted_at is null and m.id is not null) or h.created_by = p_user)
     order by h.created_at, h.id
  loop
    v_next := case when r.deleted_at is null then public.account_deletion_successor(r.id, p_user) end;
    v_out := v_out || jsonb_build_object(
      'h', r.id, 'n', r.name, 'k', r.kind, 'd', r.deleted_at is not null,
      'o', case when r.deleted_at is not null or v_next is null then 'purge'
                when r.created_by = p_user or r.my_role = 'owner' then 'hand_over'
                else 'leave' end,
      'to', case when r.deleted_at is null and (r.created_by = p_user or r.my_role = 'owner') then v_next end);
  end loop;

  -- pass 2: household events, once their hosts' outcomes are known
  for r in
    select e.id, e.name, e.kind, e.created_by, e.deleted_at, e.host_household_id as host, (m.id is not null) as am_guest
      from public.households e
      left join public.household_members m
        on m.household_id = e.id and m.user_id = p_user and m.deleted_at is null
     where e.host_household_id is not null
       and (e.created_by = p_user
            or (e.deleted_at is null and m.id is not null)
            or e.host_household_id in (select (t.x ->> 'h')::uuid from jsonb_array_elements(v_out) as t(x)
                                        where t.x ->> 'o' = 'purge'))
     order by e.created_at, e.id
  loop
    v_host := (select t.x from jsonb_array_elements(v_out) as t(x) where (t.x ->> 'h')::uuid = r.host limit 1);
    if v_host ->> 'o' = 'purge' then
      v_next := case when r.deleted_at is null then public.account_deletion_successor(r.id, p_user) end;
      v_out := v_out || jsonb_build_object('h', r.id, 'n', r.name, 'k', r.kind, 'host', r.host,
        'd', r.deleted_at is not null,
        'o', case when v_next is null then 'purge' else 'detach_hand_over' end,   -- D1
        'to', v_next);
    elsif r.deleted_at is not null then
      -- only its creator reaches here: created and soft-deleted earlier → purged (A4)
      v_out := v_out || jsonb_build_object('h', r.id, 'n', r.name, 'k', r.kind, 'host', r.host, 'd', true, 'o', 'purge');
    elsif r.created_by = p_user then
      v_out := v_out || jsonb_build_object('h', r.id, 'n', r.name, 'k', r.kind, 'host', r.host, 'd', false,
        'o', 'creator_moves',
        'to', coalesce((v_host ->> 'to')::uuid,
                       (select h.created_by from public.households h where h.id = r.host)));
    else
      v_out := v_out || jsonb_build_object('h', r.id, 'n', r.name, 'k', r.kind, 'host', r.host, 'd', false, 'o', 'leave');
    end if;
  end loop;

  return query
    select (t.x ->> 'h')::uuid, t.x ->> 'n', t.x ->> 'k', (t.x ->> 'host')::uuid, coalesce((t.x ->> 'd')::boolean, false),
           t.x ->> 'o', (t.x ->> 'to')::uuid
      from jsonb_array_elements(v_out) as t(x);
end;
$function$;

-- ── 6. the one way ownership moves (A13; used by A4 too) ──────────────────────────────────────────────────────────
create or replace function public.household_set_owner(p_household uuid, p_new_owner uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_host uuid;
begin
  select h.host_household_id into v_host from public.households h where h.id = p_household for update;
  if not found then
    raise exception 'no such place' using errcode = 'P0002';
  end if;
  if v_host is null then
    -- a home or a standalone event: the new owner is a live member with an open account; roles swap
    if not exists (select 1 from public.household_members m join public.users u on u.id = m.user_id
                    where m.household_id = p_household and m.user_id = p_new_owner
                      and m.deleted_at is null and u.deleted_at is null) then
      raise exception 'the new owner must be a live member with an open account' using errcode = '42501';
    end if;
    update public.household_members set role = 'member'
     where household_id = p_household and role = 'owner' and user_id <> p_new_owner;
    update public.household_members set role = 'owner'
     where household_id = p_household and user_id = p_new_owner and deleted_at is null;
  end if;
  -- a household event has no owner row: it follows its host, and created_by names who may delete it
  update public.households set created_by = p_new_owner, updated_at = now() where id = p_household;
end;
$function$;

-- ── 7. hand over a place while you're well (A13) ──────────────────────────────────────────────────────────────────
create or replace function public.transfer_household_owner(p_household_id uuid, p_new_owner uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_me    uuid;
  v_by    uuid;
  v_host  uuid;
  v_del   timestamptz;
begin
  v_me := public.get_current_user_id();
  select h.created_by, h.host_household_id, h.deleted_at into v_by, v_host, v_del
    from public.households h where h.id = p_household_id for update;
  if v_me is null or not found or v_del is not null or v_by is distinct from v_me
     or not exists (select 1 from public.household_members m join public.users u on u.id = m.user_id
                     where m.household_id = p_household_id and m.user_id = v_me and m.role = 'owner'
                       and m.deleted_at is null and u.deleted_at is null) then
    raise exception 'only the owner can hand over this place' using errcode = '42501';   -- D7
  end if;
  if v_host is not null then
    raise exception 'a household event follows its host' using errcode = '42501';
  end if;
  if p_new_owner is null or p_new_owner = v_me then
    raise exception 'choose another member' using errcode = '22023';
  end if;
  perform public.household_set_owner(p_household_id, p_new_owner);
  if (select count(*) from public.household_members m
       where m.household_id = p_household_id and m.role = 'owner' and m.deleted_at is null) <> 1 then
    raise exception 'ownership check failed' using errcode = 'XX000';
  end if;
end;
$function$;

-- ── 8. screen 2: what goes, what stays (A2.1) ─────────────────────────────────────────────────────────────────────
create or replace function public.account_deletion_preview()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_me      uuid;
  v_places  jsonb;
  v_keep    boolean;
begin
  select u.id into v_me from public.users u
   where u.clerk_id = (auth.jwt() ->> 'sub') and u.deleted_at is null;
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'household_id', p.household_id, 'name', p.place_name, 'kind', p.place_kind,
           'hosted', p.hosted_by is not null, 'deleted_earlier', p.was_deleted, 'outcome', p.outcome,
           'new_owner_first_name', nullif(split_part(btrim(coalesce(u.full_name, '')), ' ', 1), ''))
           order by p.was_deleted, p.place_kind, p.place_name), '[]'::jsonb),
         coalesce(bool_or(p.outcome <> 'purge'), false)
    into v_places, v_keep
    from public.account_deletion_plan(v_me) p
    left join public.users u on u.id = p.new_owner;
  -- the switch (A7) shows only when something carries on
  return jsonb_build_object('places', v_places, 'content_switch', v_keep);
end;
$function$;

-- ── 8b. the Edge Function's dry run (prompt 76dedf5): what a deletion would do, counts only, nothing written ───────
create or replace function public.account_deletion_dry_run(p_clerk_id text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid;
begin
  select u.id into v_uid from public.users u
   where u.clerk_id = p_clerk_id and p_clerk_id not like 'deleted:%' and u.deleted_at is null;
  if v_uid is null then
    raise exception 'no such account' using errcode = 'P0002';
  end if;
  return (select jsonb_build_object(
            'places', count(*),
            'hand_over', count(*) filter (where p.outcome in ('hand_over', 'detach_hand_over')),
            'leave', count(*) filter (where p.outcome = 'leave'),
            'creator_moves', count(*) filter (where p.outcome = 'creator_moves'),
            'purge', count(*) filter (where p.outcome = 'purge'),
            'content_switch', coalesce(bool_or(p.outcome <> 'purge'), false),
            'already_deleting', exists (select 1 from public.account_deletions d where d.user_id = v_uid))
            from public.account_deletion_plan(v_uid) p);
end;
$function$;

-- ── 9. what a deletion looks like to the Edge Function (internal) ─────────────────────────────────────────────────
create or replace function public.account_deletion_state(p_deletion_id uuid)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
           'deletion_id', d.id, 'clerk_id', d.clerk_id,
           'places_left', (select coalesce(jsonb_agg(t.p order by t.o), '[]'::jsonb)   -- the purge order: hosted events first
                             from unnest(d.places_purge) with ordinality as t(p, o)
                            where not (t.p = any (d.places_done))),
           'places_stuck', to_jsonb(d.places_stuck),                                     -- fix 4: reported until resolved
           'objects', d.pending_objects,
           'db_done', d.db_done_at is not null, 'clerk_done', d.clerk_done_at is not null,
           'completed', d.completed_at is not null)
    from public.account_deletions d where d.id = p_deletion_id;
$function$;

-- ── 10. A8 step 2: one transaction (A7 when on, A4, A5, the marker) ───────────────────────────────────────────────
create or replace function public.delete_account_begin(p_clerk_id text, p_delete_content boolean, p_purge_shown uuid[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_id     uuid;
  v_uid    uuid;
  v_email  text;
  v_closed timestamptz;
  v_plan   jsonb;
  v_purge  uuid[];
  v_keep   boolean;
  v_objs   jsonb := '[]'::jsonb;
  v_n      jsonb := '{}'::jsonb;
  v_c      integer;
  v_crews  uuid[];
  v_hp     text[];
  r        record;
begin
  if coalesce(btrim(p_clerk_id), '') = '' or p_clerk_id like 'deleted:%' then
    raise exception 'no such account' using errcode = '22023';
  end if;
  -- two requests at once: the second waits here, then finds the row and returns the same answer
  perform pg_advisory_xact_lock(hashtextextended('account_deletion:' || p_clerk_id, 0));
  select d.id into v_id from public.account_deletions d where d.clerk_id = p_clerk_id;
  if v_id is not null then
    return public.account_deletion_state(v_id);
  end if;

  select u.id into v_uid from public.users u where u.clerk_id = p_clerk_id;
  if v_uid is null then
    raise exception 'no such account' using errcode = 'P0002';
  end if;
  -- fix 1 (design review 2026-12-23): lock every place this person is in or created, and the household events those
  -- host, in id order, BEFORE the plan. Two members deleting at once: the second waits here, then plans with the first
  -- gone (each statement after this sees it), so neither counts the other as staying. A join inserts a member row,
  -- which takes a key-share lock on the place: it waits too. Places before the person's own row, so a second deletion
  -- never holds its user row while it waits (the first may update it: referred_by).
  perform h.id from public.households h
   where h.created_by = v_uid
      or h.id in (select m.household_id from public.household_members m where m.user_id = v_uid and m.deleted_at is null)
      or h.host_household_id in (select m.household_id from public.household_members m where m.user_id = v_uid and m.deleted_at is null)
      or h.host_household_id in (select h2.id from public.households h2 where h2.created_by = v_uid)
   order by h.id
     for update;
  select u.email, u.deleted_at into v_email, v_closed
    from public.users u where u.id = v_uid and u.clerk_id = p_clerk_id for update;
  if not found then
    raise exception 'no such account' using errcode = 'P0002';
  end if;
  if v_closed is not null then
    raise exception 'this account is already closed' using errcode = '42501';
  end if;

  -- the plan, once, before anything moves
  select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) into v_plan from public.account_deletion_plan(v_uid) p;
  select coalesce(bool_or(x.outcome <> 'purge'), false) into v_keep
    from jsonb_to_recordset(v_plan) as x(household_id uuid, hosted_by uuid, outcome text);
  -- the places to purge, household events before their hosts
  v_purge := coalesce((select array_agg(x.household_id order by (x.hosted_by is null), x.household_id)
                         from jsonb_to_recordset(v_plan) as x(household_id uuid, hosted_by uuid, outcome text)
                        where x.outcome = 'purge'), '{}');
  -- fix 3: never delete a place the screen didn't show. The app sends the ids screen 2 listed as deleted; a plan that
  -- would purge any other refuses with its own code and changes nothing (the app shows screen 2 again). Fewer is fine.
  if exists (select 1 from unnest(v_purge) as t(p) where not (t.p = any (coalesce(p_purge_shown, '{}'::uuid[])))) then
    raise exception 'what goes has changed: show it again' using errcode = 'OPD01';
  end if;

  insert into public.account_deletions (user_id, clerk_id, delete_content, places_purge)
  values (v_uid, p_clerk_id, coalesce(p_delete_content, false) and v_keep, v_purge)
  returning id into v_id;

  -- A7: their recipes and photos everywhere (only when something carries on; a purge takes the rest)
  if coalesce(p_delete_content, false) and v_keep then
    v_objs := v_objs || coalesce((
      select jsonb_agg(jsonb_build_object('bucket', 'meal-photos', 'path', q.p))
        from (select mp.thumb_path as p from public.meal_photos mp
               where mp.uploaded_by = v_uid or mp.meal_id in (select m.id from public.meals m where m.created_by = v_uid)
              union
              select mp.view_path from public.meal_photos mp
               where mp.uploaded_by = v_uid or mp.meal_id in (select m.id from public.meals m where m.created_by = v_uid)) q),
      '[]'::jsonb);
    v_objs := v_objs || coalesce((
      select jsonb_agg(jsonb_build_object('bucket', 'item-photos', 'path', q.p))
        from (select ip.thumb_path as p from public.household_item_photos ip where ip.created_by = v_uid
              union
              select ip.view_path from public.household_item_photos ip where ip.created_by = v_uid) q),
      '[]'::jsonb);
    v_objs := v_objs || coalesce((
      select jsonb_agg(jsonb_build_object('bucket', 'gift-photos', 'prefix', g.id::text || '/'))
        from public.meal_gifts g
       where g.source_meal_id in (select m.id from public.meals m where m.created_by = v_uid)),
      '[]'::jsonb);
    -- fix 5: the header photo of a place that carries on, when they uploaded it (storage owner_id is their Clerk id;
    -- read here, before D5 clears it). A place being purged loses its whole folder anyway.
    select coalesce(array_agg(o.name), '{}') into v_hp from storage.objects o
     where o.bucket_id = 'household-photos' and o.owner_id = p_clerk_id
       and not (split_part(o.name, '/', 1) in (select t.p::text from unnest(v_purge) as t(p)));
    v_objs := v_objs || coalesce((select jsonb_agg(jsonb_build_object('bucket', 'household-photos', 'path', t.n))
                                    from unnest(v_hp) as t(n)), '[]'::jsonb);
    update public.households set photo_path = null, photo_position_x = 50, photo_position_y = 50, photo_zoom = 100,
                                 updated_at = now()
     where photo_path = any (v_hp);
    get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('a7_header_photos', v_c);
    update public.meal_gifts set revoked_at = coalesce(revoked_at, now())                                -- D6
     where source_meal_id in (select m.id from public.meals m where m.created_by = v_uid);
    get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('a7_gifts_revoked', v_c);
    delete from public.meal_photos where uploaded_by = v_uid;
    get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('a7_meal_photos', v_c);
    delete from public.household_item_photos where created_by = v_uid;
    get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('a7_item_photos', v_c);
    delete from public.meals where created_by = v_uid;   -- placements, cooks, their photos, ingredients, list links
    get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('a7_meals', v_c);
  end if;

  -- A4: ownership moves before they leave
  for r in select * from jsonb_to_recordset(v_plan) as x(household_id uuid, outcome text, new_owner uuid) loop
    if r.outcome = 'hand_over' then
      perform public.household_set_owner(r.household_id, r.new_owner);
    elsif r.outcome = 'creator_moves' then
      update public.households set created_by = r.new_owner, updated_at = now() where id = r.household_id;
    elsif r.outcome = 'detach_hand_over' then                                                           -- D1
      update public.households set host_household_id = null, updated_at = now() where id = r.household_id;
      perform public.household_set_owner(r.household_id, r.new_owner);
    end if;
  end loop;
  v_n := v_n || jsonb_build_object('places', jsonb_array_length(v_plan), 'purge', cardinality(v_purge));

  -- fix 2: nobody can join a place that is about to be purged: every open invite to it closes, whoever made it
  update public.household_invites set deleted_at = now()
   where household_id = any (v_purge) and accepted_at is null and deleted_at is null;
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('purge_invites_closed', v_c);

  -- A5: what happens to their data in places that carry on
  delete from public.household_members where user_id = v_uid;
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('memberships', v_c);
  select coalesce(array_agg(distinct cm.crew_id), '{}') into v_crews
    from public.velayo_crew_members cm where cm.user_id = v_uid and cm.deleted_at is null;
  delete from public.velayo_crew_members where user_id = v_uid;
  -- fix 6: a crew they leave with no live member goes (its places first let go of it; its old member rows with it)
  v_crews := coalesce((select array_agg(c.id) from public.velayo_crews c
                        where c.id = any (v_crews)
                          and not exists (select 1 from public.velayo_crew_members cm join public.users u on u.id = cm.user_id
                                           where cm.crew_id = c.id and cm.deleted_at is null and u.deleted_at is null)), '{}');
  update public.households set crew_id = null where crew_id = any (v_crews);
  delete from public.velayo_crew_members where crew_id = any (v_crews);
  delete from public.velayo_crews where id = any (v_crews);
  v_n := v_n || jsonb_build_object('crews_gone', cardinality(v_crews));
  update public.velayo_crew_members set invited_by = null where invited_by = v_uid;
  update public.household_invites set deleted_at = now()
   where created_by = v_uid and accepted_at is null and deleted_at is null;
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('invites_closed', v_c);
  update public.shopping_sessions set gps_lat = null, gps_lng = null
   where user_id = v_uid and (gps_lat is not null or gps_lng is not null);
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('session_gps', v_c);
  update public.list_items set checked_lat = null, checked_lng = null
   where checked_by = v_uid and (checked_lat is not null or checked_lng is not null);
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('check_gps', v_c);
  update public.known_stores set lat = null, lng = null
   where added_by = v_uid and (lat is not null or lng is not null);
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('store_gps', v_c);
  delete from public.meal_cook_ratings where user_id = v_uid;
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('ratings', v_c);
  delete from public.user_hidden_items where clerk_id = p_clerk_id;              -- keyed by clerk_id (C7): before it goes
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('hidden', v_c);
  update public.meal_gifts set given_by = null, snapshot = snapshot - 'giver_first_name' where given_by = v_uid;
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('gifts_unnamed', v_c);
  update public.trip_records set wrapped_by = null where wrapped_by = v_uid;     -- the prompt: clear wrapped_by
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('trips_unnamed', v_c);
  delete from public.beta_signups where lower(btrim(email)) = lower(btrim(v_email));
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('beta_signups', v_c);
  update public.users set referred_by = null where referred_by = v_uid;
  update storage.objects set owner_id = null where owner_id = p_clerk_id;        -- D5
  get diagnostics v_c = row_count; v_n := v_n || jsonb_build_object('object_owner', v_c);

  -- the empty marker: built from the row's own random id; nothing in it says who it was
  update public.users set
    clerk_id = 'deleted:' || id::text,
    email = 'deleted-' || id::text || '@deleted.invalid',
    full_name = null, avatar_url = null, referral_code = null, referred_by = null,
    data_sharing_consent = false, deleted_at = now(), updated_at = now()
  where id = v_uid;

  update public.account_deletions
     set db_done_at = now(), pending_objects = v_objs, counts = v_n,
         purged_at = case when cardinality(v_purge) = 0 then now() end
   where id = v_id;
  return public.account_deletion_state(v_id);
end;
$function$;

-- ── 10b. fix 4: every place to purge is done or stuck → purged_at (objects and complete can be stamped) ───────────
create or replace function public.account_deletion_settle(p_deletion_id uuid)
 returns void
 language sql
 security definer
 set search_path to ''
as $function$
  update public.account_deletions d
     set purged_at = coalesce(d.purged_at, now())
   where d.id = p_deletion_id and d.db_done_at is not null
     and not exists (select 1 from unnest(d.places_purge) as t(p)
                      where not (t.p = any (d.places_done)) and not (t.p = any (d.places_stuck)));
$function$;

-- fix 4: a place that can't go yet is recorded (not raised, so it commits) and reported until it's resolved
create or replace function public.account_deletion_stick(p_deletion_id uuid, p_household_id uuid, p_why text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  update public.account_deletions
     set places_stuck = case when p_household_id = any (places_stuck) then places_stuck else places_stuck || p_household_id end
   where id = p_deletion_id;
  perform public.account_deletion_settle(p_deletion_id);
  return jsonb_build_object('household_id', p_household_id, 'stuck', p_why);
end;
$function$;

-- ── 11. A6: purge one place (one transaction per call) ────────────────────────────────────────────────────────────
create or replace function public.purge_household(p_deletion_id uuid, p_household_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_purge  uuid[];
  v_done   uuid[];
  v_dbdone timestamptz;
  v_user   uuid;
  v_next   uuid;
  v_host   uuid;
  v_del    timestamptz;
  v_objs   jsonb;
  v_rows   integer := 0;
  v_c      integer;
begin
  select d.places_purge, d.places_done, d.db_done_at, d.user_id into v_purge, v_done, v_dbdone, v_user
    from public.account_deletions d where d.id = p_deletion_id for update;
  if not found or v_dbdone is null or not (p_household_id = any (v_purge)) then
    raise exception 'not a place this deletion purges' using errcode = '42501';
  end if;
  if p_household_id = any (v_done) then
    return jsonb_build_object('household_id', p_household_id, 'already', true);
  end if;

  select h.host_household_id, h.deleted_at into v_host, v_del
    from public.households h where h.id = p_household_id for update;
  if not found then   -- gone already (a re-run after a commit that lost its stamp)
    update public.account_deletions set places_done = places_done || p_household_id,
                                        places_stuck = array_remove(places_stuck, p_household_id) where id = p_deletion_id;
    perform public.account_deletion_settle(p_deletion_id);
    return jsonb_build_object('household_id', p_household_id, 'already', true);
  end if;

  -- THE GUARD, after the lock: never a live place with a live member who has an open account (D3: soft-deleted
  -- places are already gone for everyone). Fix 2 (design review 2026-12-23): it doesn't only refuse, it leaves
  -- nobody without an owner — the place is handed to the member who joined earliest and comes off the purge list.
  if v_del is null then
    -- a hosted event whose host gained a live member: the host carries on (handed over now, if it was to go) and the
    -- event follows it, as its creator_moves would have
    if v_host is not null and exists (select 1 from public.household_members m join public.users u on u.id = m.user_id
                                       join public.households hh on hh.id = m.household_id
                                      where m.household_id = v_host and hh.deleted_at is null
                                        and m.deleted_at is null and u.deleted_at is null) then
      if v_host = any (v_purge) and not (v_host = any (v_done)) then
        perform public.household_set_owner(v_host, public.account_deletion_successor(v_host, v_user));
        update public.account_deletions set places_purge = array_remove(places_purge, v_host),
                                            places_stuck = array_remove(places_stuck, v_host)
         where id = p_deletion_id;
      end if;
      update public.households set created_by = (select hh.created_by from public.households hh where hh.id = v_host),
                                   updated_at = now()
       where id = p_household_id;
      update public.account_deletions set places_purge = array_remove(places_purge, p_household_id),
                                          places_stuck = array_remove(places_stuck, p_household_id),
                                          counts = counts || jsonb_build_object('handed_over_late', coalesce((counts ->> 'handed_over_late')::integer, 0) + 1)
       where id = p_deletion_id;
      perform public.account_deletion_settle(p_deletion_id);
      return jsonb_build_object('household_id', p_household_id, 'handed_over', true, 'follows_host', v_host);
    end if;
    v_next := public.account_deletion_successor(p_household_id, v_user);
    if v_next is not null then
      if v_host is not null then   -- its host is going (D1): detached, the earliest guest owns it
        update public.households set host_household_id = null, updated_at = now() where id = p_household_id;
      end if;
      perform public.household_set_owner(p_household_id, v_next);
      update public.account_deletions set places_purge = array_remove(places_purge, p_household_id),
                                          places_stuck = array_remove(places_stuck, p_household_id),
                                          counts = counts || jsonb_build_object('handed_over_late', coalesce((counts ->> 'handed_over_late')::integer, 0) + 1)
       where id = p_deletion_id;
      perform public.account_deletion_settle(p_deletion_id);
      return jsonb_build_object('household_id', p_household_id, 'handed_over', true);
    end if;
  end if;
  -- its household events go first (or were detached in step 2). Fix 4: when every one left is stuck, so is this place.
  if exists (select 1 from public.households e where e.host_household_id = p_household_id) then
    if exists (select 1 from public.households e where e.host_household_id = p_household_id
                and not exists (select 1 from public.account_deletions d where d.id = p_deletion_id and e.id = any (d.places_stuck))) then
      raise exception 'its household events go first' using errcode = '55000';
    end if;
    return public.account_deletion_stick(p_deletion_id, p_household_id, 'events_stuck');
  end if;
  -- D4: another place still uses this place's items (pre-092): delete nothing. Fix 4: not a refusal that holds up the
  -- rest — the place is recorded as stuck (this commits), the others, the photos and Clerk go on, and the daily job
  -- reports it and tries it again until it's resolved.
  if exists (select 1 from public.list_items li join public.catalog_items ci on ci.id = li.catalog_item_id
              where ci.household_id = p_household_id and li.household_id <> p_household_id)
     or exists (select 1 from public.waste_events w join public.catalog_items ci on ci.id = w.catalog_item_id
              where ci.household_id = p_household_id and w.household_id <> p_household_id)
     or exists (select 1 from public.meal_ingredients mi join public.meals m on m.id = mi.meal_id
                  join public.catalog_items ci on ci.id = mi.catalog_item_id
              where ci.household_id = p_household_id and m.household_id <> p_household_id)
     or exists (select 1 from public.household_staples s join public.catalog_items ci on ci.id = s.catalog_item_id
              where ci.household_id = p_household_id and s.household_id <> p_household_id)
     or exists (select 1 from public.ask_shelf_items x join public.asks a on a.id = x.ask_id
                  join public.catalog_items ci on ci.id = x.catalog_item_id
              where ci.household_id = p_household_id and a.household_id <> p_household_id)
     or exists (select 1 from public.household_item_photos p join public.catalog_items ci on ci.id = p.catalog_item_id
              where ci.household_id = p_household_id and p.household_id <> p_household_id) then
    return public.account_deletion_stick(p_deletion_id, p_household_id, 'items_in_use');
  end if;

  -- the objects: every folder of the place, and its gifts' folders (gift-photos is filed by gift id, C5)
  v_objs := jsonb_build_array(
              jsonb_build_object('bucket', 'meal-photos', 'prefix', p_household_id::text || '/'),
              jsonb_build_object('bucket', 'item-photos', 'prefix', p_household_id::text || '/'),
              jsonb_build_object('bucket', 'household-photos', 'prefix', p_household_id::text || '/'))
            || coalesce((select jsonb_agg(jsonb_build_object('bucket', 'gift-photos', 'prefix', g.id::text || '/'))
                           from public.meal_gifts g where g.from_household_id = p_household_id), '[]'::jsonb);

  -- references from other places into this one
  update public.households set brought_back_from = null where brought_back_from = p_household_id;
  update public.list_item_events set session_id = null
   where household_id <> p_household_id
     and session_id in (select s.id from public.shopping_sessions s where s.household_id = p_household_id);
  delete from public.user_hidden_items
   where catalog_item_id in (select ci.id from public.catalog_items ci where ci.household_id = p_household_id);

  -- children first
  delete from public.list_item_contributors c using public.list_items li
   where c.list_item_id = li.id and li.household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.list_item_events where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.list_items where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.waste_events where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.trip_records where household_id = p_household_id;      -- the prompt: a solo place's records go
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.shopping_sessions where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.provision_cycles where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.known_stores where household_id = p_household_id;      -- stores (public places) stay
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_gift_receipts where to_household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_gifts where from_household_id = p_household_id;   -- D2: other places' receipts cascade
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_cook_ratings where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_photos where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_ready_events where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_cooks where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meal_placements where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.meals where household_id = p_household_id;            -- ingredients and list links cascade
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.ask_landings where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.asks where household_id = p_household_id;             -- shelf items cascade
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.household_item_photos where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.household_staples where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.household_categories where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.catalog_items where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.household_invites where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.household_members where household_id = p_household_id;
  get diagnostics v_c = row_count; v_rows := v_rows + v_c;
  delete from public.households where id = p_household_id;

  update public.account_deletions
     set places_done = places_done || p_household_id,
         places_stuck = array_remove(places_stuck, p_household_id),                -- fix 4: resolved
         pending_objects = pending_objects || v_objs,
         counts = counts || jsonb_build_object('purged_rows', coalesce((counts ->> 'purged_rows')::integer, 0) + v_rows + 1)
   where id = p_deletion_id;
  perform public.account_deletion_settle(p_deletion_id);
  return jsonb_build_object('household_id', p_household_id, 'rows', v_rows + 1, 'objects', v_objs);
end;
$function$;

-- ── 12. stamps (A8 steps 3–5) ─────────────────────────────────────────────────────────────────────────────────────
create or replace function public.account_deletion_mark(p_deletion_id uuid, p_step text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  d public.account_deletions;
begin
  select * into d from public.account_deletions where id = p_deletion_id for update;
  if not found then
    raise exception 'no such deletion' using errcode = 'P0002';
  end if;
  if p_step = 'clerk' then
    update public.account_deletions set clerk_done_at = coalesce(clerk_done_at, now()) where id = p_deletion_id;
  elsif p_step = 'objects' then
    -- every object listed so far is removed; only once every place is purged (a later purge adds more)
    if d.purged_at is null then
      raise exception 'purge every place first' using errcode = '55000';
    end if;
    update public.account_deletions set pending_objects = '[]'::jsonb, objects_done_at = now() where id = p_deletion_id;
  elsif p_step = 'complete' then
    if d.db_done_at is null or d.clerk_done_at is null or d.purged_at is null
       or d.objects_done_at is null or d.pending_objects <> '[]'::jsonb then
      raise exception 'not every step is done' using errcode = '55000';
    end if;
    update public.account_deletions set completed_at = coalesce(completed_at, now()) where id = p_deletion_id;
  else
    raise exception 'unknown step' using errcode = '22023';
  end if;
  return public.account_deletion_state(p_deletion_id);
end;
$function$;

-- ── 13. the daily job (A8: finishes what a failure left, clears clerk_id after 24 h) ──────────────────────────────
create or replace function public.account_deletions_due()
 returns setof jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  update public.account_deletions
     set clerk_id = null, clerk_id_cleared_at = now()
   where completed_at < now() - interval '24 hours' and clerk_id is not null;
  -- fix 4: a completed deletion with a stuck place (or objects a late purge added) stays on the list until it's resolved
  return query
    select public.account_deletion_state(d.id) from public.account_deletions d
     where d.completed_at is null or cardinality(d.places_stuck) > 0 or d.pending_objects <> '[]'::jsonb
     order by d.requested_at;
end;
$function$;

-- ── 14. grants: revoke from all four first (Supabase's defaults grant EXECUTE), then exactly what's needed ────────
revoke all on function public.users_refuse_deleted_clerk()                      from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_successor(uuid, uuid)            from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_plan(uuid)                       from public, anon, authenticated, service_role;
revoke all on function public.household_set_owner(uuid, uuid)                   from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_state(uuid)                      from public, anon, authenticated, service_role;
revoke all on function public.transfer_household_owner(uuid, uuid)              from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_preview()                        from public, anon, authenticated, service_role;
revoke all on function public.delete_account_begin(text, boolean, uuid[])       from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_dry_run(text)                    from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_settle(uuid)                     from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_stick(uuid, uuid, text)          from public, anon, authenticated, service_role;
revoke all on function public.purge_household(uuid, uuid)                       from public, anon, authenticated, service_role;
revoke all on function public.account_deletion_mark(uuid, text)                 from public, anon, authenticated, service_role;
revoke all on function public.account_deletions_due()                           from public, anon, authenticated, service_role;
grant execute on function public.transfer_household_owner(uuid, uuid)           to authenticated;
grant execute on function public.account_deletion_preview()                     to authenticated;
grant execute on function public.delete_account_begin(text, boolean, uuid[])    to service_role;
grant execute on function public.purge_household(uuid, uuid)                    to service_role;
grant execute on function public.account_deletion_dry_run(text)                 to service_role;
grant execute on function public.account_deletion_mark(uuid, text)              to service_role;
grant execute on function public.account_deletions_due()                        to service_role;

commit;

-- READ-BACK (after the apply; one row). Expect: which_db; account_deletions no grant for PUBLIC/anon/authenticated/
-- service_role, rls true, no policy; the trigger on users; each function's ACL exactly as granted above, definer,
-- search_path "" and its md5.
with f as (
  select p.proname, p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as body,
         (select coalesce(string_agg(g.x, ',' order by g.x), '') from (
            select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as x
              from aclexplode(p.proacl) a where a.grantee <> p.proowner) g) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('users_refuse_deleted_clerk', 'account_deletion_successor', 'account_deletion_plan',
                       'household_set_owner', 'account_deletion_state', 'transfer_household_owner',
                       'account_deletion_preview', 'delete_account_begin', 'purge_household', 'account_deletion_mark',
                       'account_deletions_due', 'account_deletion_settle', 'account_deletion_stick', 'account_deletion_dry_run')
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select coalesce(string_agg(grantee || '=' || privilege_type, ',' order by grantee, privilege_type), 'none')
     from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'account_deletions'
      and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')) as table_grants,
  (select relrowsecurity from pg_class where oid = 'public.account_deletions'::regclass) as rls,
  (select count(*) from pg_policy where polrelid = 'public.account_deletions'::regclass) as policies,
  (select string_agg(tgname, ',') from pg_trigger where tgrelid = 'public.users'::regclass and not tgisinternal) as users_triggers,
  (select string_agg(proname || '=' || acl || case when prosecdef then ' definer' else ' invoker' end
                     || ' ' || coalesce(array_to_string(proconfig, ';'), '-') || ' ' || body, ' | ' order by proname) from f) as functions;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '104_account_deletion'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '104_account_deletion');
