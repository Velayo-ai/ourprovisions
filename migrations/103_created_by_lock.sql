-- 103_created_by_lock.sql — a place's owner can't be changed by a client PATCH (SPEC_account_deletion C3, split out of
-- the account deletion draft on Dan's word, 2026-12-23: "Ship the created_by lock on its own first, as migration 103";
-- account deletion becomes 104).
--
-- THE HOLE (live on dev and prod until this is applied): households_update is `is_member_of(id)` for USING and WITH
-- CHECK (005), and the 093 / 096 lock trigger guards kind, host, dates, brought_back_from and combined_view, but not
-- created_by. So any member can PATCH households.created_by to themselves through PostgREST, and created_by is what
-- delete_household and the owner-only checks read (042, 099). The client never writes created_by (useProvisions sends
-- only budget_goal, the banner columns and name), so closing it changes nothing a person can do in the app.
--
-- WHAT THIS CHANGES
--   · households_lock_event_columns() (the BEFORE UPDATE trigger on households, every row, no column list) gains
--     `or new.created_by is distinct from old.created_by`, and its message says "owner". Same signature, invoker,
--     search_path '', ACL untouched (create or replace keeps it: postgres only). A client role (current_user
--     authenticated / anon) changing created_by gets 42501. Security definer functions (current_user = their owner,
--     postgres) and service_role are not client roles and keep their path: 104's household_set_owner moves it.
--   · Nothing else: no table, no column, no grant, no data.
--
-- APPLY: dev first through the CLI (`npx --no-install supabase db query --linked -f`, linked to zxwtxjjmssykhqrghouf),
--   never the SQL editor (CRLF). PARSE CHECK = this file with `commit;` → `rollback;`. Proofs: 103_proofs.sql (body
--   spliced in before the apply; as applied after). ROLLBACK: 103_rollback.sql (restores 096's body exactly).
-- APPLIED ON DEV 2026-12-23 13:38 UTC (Dan's go typed in Claude Code). Before it: the parse check (rolled back) and
--   103_proofs.sql with this body spliced in, 18/18, rolled back (proof 2 showed the hole on 096's body: a member made
--   themselves owner). Through the CLI linked to zxwtxjjmssykhqrghouf, LF, no CR. Read back: which_db
--   7642734024280108049; body (CR stripped) 8b8f9467b4a0a55ebf13cad0480aa486; acl {postgres=X/postgres}; invoker;
--   search_path=""; the trigger unchanged. Proofs again after the apply: 18/18. Ledger 20261223133843 103_created_by_lock.
-- PROD (NOT APPLIED; on Dan's yes only): the same file; the preflight accepts prod's identity and refuses anything but
--   096's body (prod read 2026-12-23: 8ab09ffa…, the same trigger). First and after: 103_prodcheck.sql (read-only).
--   `npx -y supabase@3.6.0 db query --remote=parpauldmbetptkmdwbd --yes -f migrations/103_created_by_lock.sql`.
--   Prod has no ledger. Independent of any client change: no deploy goes with it.

begin;

do $preflight$
declare v_body text; v_trg text;
begin
  if (select system_identifier from pg_control_system())::text
       not in ('7642734024280108049', '7606130613603586966') then
    raise exception '103: unknown database';
  end if;
  if current_user <> 'postgres' then
    raise exception '103: run as postgres — current_user is %', current_user;
  end if;
  select md5(replace(p.prosrc, E'\r', '')) into v_body
    from pg_proc p where p.oid = to_regprocedure('public.households_lock_event_columns()');
  if v_body is null then
    raise exception '103: households_lock_event_columns() missing';
  end if;
  if v_body <> '8ab09ffae6fc85cb6536ad9078ca95ce' then
    raise exception '103: households_lock_event_columns() is not 096''s body (md5 %) — applied already, or changed since', v_body;
  end if;
  select pg_get_triggerdef(t.oid) into v_trg
    from pg_trigger t where t.tgrelid = 'public.households'::regclass and t.tgname = 'trg_households_lock_event_columns';
  if v_trg is distinct from
     'CREATE TRIGGER trg_households_lock_event_columns BEFORE UPDATE ON public.households FOR EACH ROW EXECUTE FUNCTION households_lock_event_columns()' then
    raise exception '103: the lock trigger is not the 093 one (every update, every row): %', coalesce(v_trg, 'missing');
  end if;
end
$preflight$;

create or replace function public.households_lock_event_columns()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  -- 093: a client role never changes what an event is or when it runs; create_event / update_event_dates
  -- (security definer, current_user = their owner) are the only writers. 096: + combined_view (set_event_combined_view).
  -- 103: + created_by, the owner; only security definer functions move it (104: household_set_owner).
  if current_user in ('authenticated', 'anon')
     and (new.kind is distinct from old.kind
          or new.host_household_id is distinct from old.host_household_id
          or new.starts_on is distinct from old.starts_on
          or new.ends_on is distinct from old.ends_on
          or new.brought_back_from is distinct from old.brought_back_from
          or new.combined_view is distinct from old.combined_view
          or new.created_by is distinct from old.created_by) then
    raise exception 'households: kind, host, dates, combined view and owner change only through their functions'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

commit;

-- READ-BACK (after the apply; one row). Expect: which_db 7642734024280108049 (dev) / 7606130613603586966 (prod);
-- body = this file's md5; acl {postgres=X/postgres}; invoker; search_path=""; the trigger as in the preflight.
select
  (select system_identifier from pg_control_system())::text as which_db,
  md5(replace(p.prosrc, E'\r', '')) as body,
  p.proacl::text as acl,
  case when p.prosecdef then 'definer' else 'invoker' end as security,
  array_to_string(p.proconfig, ';') as config,
  (select pg_get_triggerdef(t.oid) from pg_trigger t
    where t.tgrelid = 'public.households'::regclass and t.tgname = 'trg_households_lock_event_columns') as trigger
  from pg_proc p where p.oid = 'public.households_lock_event_columns()'::regprocedure;

-- LEDGER (dev only). The version is the apply time in UTC.
-- insert into supabase_migrations.schema_migrations (version, name)
-- select '<YYYYMMDDHHMMSS>', '103_created_by_lock'
-- where not exists (select 1 from supabase_migrations.schema_migrations where name = '103_created_by_lock');
