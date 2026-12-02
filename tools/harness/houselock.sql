-- THE HOUSE LOCK (SPEC_parallel_testing, House lock; 2026-12-01). DEV ONLY — harness infrastructure, not app schema:
-- its own schema (never `public`, so the app's grants VERIFY and migration ledger never see it), reachable only as
-- postgres through the Supabase CLI linked to dev (tools/harness/houselock.js). One row: who holds the harness houses
-- (machine, runner), since when, until when (a lease: a crashed run frees them when it expires, ~90 min).
-- Apply: npx --no-install supabase db query --linked -f tools/harness/houselock.sql   (refuses anything but dev)
begin;
do $guard$
begin
  if (select system_identifier from pg_control_system())::text <> '7642734024280108049' then
    raise exception 'houselock: not the dev database';
  end if;
end
$guard$;
create schema if not exists harness;
revoke all on schema harness from public, anon, authenticated;
create table if not exists harness.house_lock (
  id          int primary key check (id = 1),
  token       text not null,
  machine     text not null,
  runner      text not null,
  started_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
revoke all on table harness.house_lock from public, anon, authenticated;
comment on table harness.house_lock is 'Harness house lock (dev only): one row, the current lease on the harness houses. tools/harness/houselock.js.';
-- read-back: the schema and table grant nothing to the API roles
select 'schema usage' as what, string_agg(r, ',') as granted_to
  from (select rolname as r from pg_roles where has_schema_privilege(rolname, 'harness', 'USAGE') and rolname in ('anon', 'authenticated', 'public')) x
union all
select 'table privileges', string_agg(grantee || ':' || privilege_type, ',')
  from information_schema.role_table_grants where table_schema = 'harness' and table_name = 'house_lock' and grantee in ('anon', 'authenticated', 'PUBLIC');
commit;
