-- 099_place_loss.sql — why a place left my places: deleted, or access lost (Dan 2026-12-16).
--
-- Found on dev d88ab33: Test Dan deleted the event Test2 while DH had its Edit sheet open. DH's app read "No longer a
-- member of Madbury_Dev". The notice should say what happened: a deleted event reads "<event> was deleted by
-- <First>." ("<event> was deleted." when the deleter is unknown); being removed from a place keeps "No longer a member
-- of <place>". Once deleted, the event's row is unreadable to everyone (households' SELECT is is_member_of, which
-- excludes a deleted place), so the client can't tell a delete from a lost membership without asking the server.
--
-- get_place_loss(p_household_id) → table(kind, deleted, creator_first, creator_is_me). SECURITY DEFINER, search_path
-- pinned, read-only. ONE row only for someone who was aboard:
--   · the caller has (or had) a household_members row for it — any deleted_at (a delete soft-deletes them all), or
--   · it is an event whose host the caller is a live member of (094's household events; a delete keeps
--     host_household_id, a detach clears it — so a detached event answers nothing: access lost, not deleted).
--   Anyone else: no row (never 42501: the client reads "no row" as "access lost").
-- deleted = households.deleted_at is not null. Only a place's creator can delete it (delete_household, 051), so the
-- deleter is households.created_by: creator_first (the first word of users.full_name, as get_contributor_names, 097)
-- and creator_is_me are returned for a deleted place only (null otherwise).
-- Grants: revoked from public, anon, authenticated, service_role; EXECUTE to authenticated. Read back exactly.
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to
--   zxwtxjjmssykhqrghouf), never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`.
--   Proofs: 099_proofs.sql (a fixture as real dev users, rolled back by RAISE). Run as postgres.
-- PROD (NOT APPLIED): its own prompt, on Dan's go, BEFORE the client promotion. A client without the call keeps
--   "No longer a member of <place>" for every loss; the client treats a failed call the same way.
-- ROLLBACK: 099_rollback.sql (drops the function; the client then says "No longer a member of <event>").
--
-- APPLIED ON DEV 2026-12-16 05:36 UTC (Claude Code, through the CLI linked to zxwtxjjmssykhqrghouf; LF sent, no CR;
--   Dan chose the migration over a client guess). Before it: 099_proofs.sql with this body inline, 13/13, rolled back
--   (one result-block error of mine first). Read back: which_db 7642734024280108049, body
--   8acf5b78b8fa943c1a420652b566ce34 = this file's, ACL authenticated=EXECUTE only, secdef, search_path=public, one
--   overload. Ledger 20261216053620 099_place_loss. NOT ON PROD.
--
-- APPLIED ON PROD 2026-12-16 13:00 UTC (prompt b404039, on Dan's go, after the full set went green in one run on
--   ebbebca's app tree; Claude Code through `npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes -f`,
--   the repo still linked to dev). Prod copy = this file with the preflight narrowed to 7606130613603586966 only; LF,
--   no CR; the ledger insert left commented (prod's ledger is not kept by these applies). Read back: which_db
--   7606130613603586966, body 8acf5b78b8fa943c1a420652b566ce34 = this file's, ACL authenticated=EXECUTE (plus the
--   owner's own), secdef, search_path=public, one overload (p_household_id uuid). Applied before the client promotion.

begin;

do $preflight$
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '099: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '099: run as postgres — current_user is %', current_user;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'households' and column_name = 'host_household_id') then
    raise exception '099: 093 / 094 are not on this database (households.host_household_id missing)';
  end if;
end
$preflight$;

create or replace function public.get_place_loss(p_household_id uuid)
 returns table(kind text, deleted boolean, creator_first text, creator_is_me boolean)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select h.kind,
         h.deleted_at is not null,
         case when h.deleted_at is not null
              then nullif(split_part(btrim(coalesce(u.full_name, '')), ' ', 1), '') end,
         case when h.deleted_at is not null
              then h.created_by = get_current_user_id() end
  from households h
  left join users u on u.id = h.created_by and u.deleted_at is null
  where h.id = p_household_id
    and get_current_user_id() is not null
    and (
      exists (select 1 from household_members hm
               where hm.household_id = h.id and hm.user_id = get_current_user_id())
      or (h.kind = 'event' and h.host_household_id is not null and exists (
            select 1 from household_members hm2
              join households hh on hh.id = hm2.household_id
             where hm2.household_id = h.host_household_id
               and hm2.user_id = get_current_user_id()
               and hm2.deleted_at is null
               and hh.deleted_at is null))
    );
$function$;

revoke all on function public.get_place_loss(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_place_loss(uuid) to authenticated;

commit;

-- READ BACK (after commit): which_db, the body md5 (CR stripped), the ACL exactly
--   {authenticated=EXECUTE}, secdef true, search_path=public.
with f as (
  select p.proname, md5(replace(p.prosrc, E'\r', '')) as body, p.prosecdef, p.proconfig,
         (select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type, ',' order by 1), '')
            from aclexplode(p.proacl) a where a.grantee <> p.proowner) as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'get_place_loss'
)
select
  (select system_identifier from pg_control_system())::text as which_db,
  (select body from f)      as body_md5,
  (select acl from f)       as acl,
  (select prosecdef from f) as secdef,
  (select proconfig from f) as config,
  (select count(*) from f)  as overloads;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '099_place_loss'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '099_place_loss');
