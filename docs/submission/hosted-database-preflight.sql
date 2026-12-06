-- Hosted database preflight. Read-only.
-- Prepared 6 December 2026. Do not run until the owner authorizes inspection
-- of a named project. Do not run against the local MediaIQ database or
-- against ports 54329-54334.
--
-- This file has no INSERT, UPDATE, DELETE, DDL, GRANT, or REVOKE.
-- It prints counts and catalog flags. It does not print passwords, tokens,
-- signing secrets, or email addresses.
--
-- Before the first apply, expect:
--   server_version major 17
--   current_user postgres, unless the owner accepted another executor
--   mediaiq role count 0
--   application object regs null
--   migration history absent or empty
--   gen_random_bytes length 32
-- A non-zero auth.users count means Auth backup is mandatory.
-- A non-null application object means stop unless history already records
-- the migration that created it.

select 'server_version' as check_name,
       current_setting('server_version') as observed;

select 'current_database' as check_name,
       current_database() as observed;

select 'current_user' as check_name,
       current_user as observed;

select rolname,
       rolcanlogin as can_login,
       rolsuper as is_superuser,
       rolcreatedb as can_create_db,
       rolcreaterole as can_create_role,
       rolbypassrls as bypass_rls
from pg_roles
where rolname in (
  'anon',
  'authenticated',
  'authenticator',
  'service_role',
  'postgres',
  'supabase_admin',
  'supabase_auth_admin'
)
order by rolname;

select count(*) as mediaiq_role_count
from pg_roles
where rolname like 'mediaiq\_%' escape '\';

select nspname as schema_name
from pg_namespace
where nspname in (
  'auth',
  'public',
  'private',
  'extensions',
  'storage',
  'supabase_migrations'
)
order by nspname;

select has_function_privilege(
         current_user,
         'extensions.gen_random_bytes(integer)',
         'execute'
       ) as can_call_gen_random_bytes,
       octet_length(extensions.gen_random_bytes(32)) as random_byte_length;

select to_regclass('supabase_migrations.schema_migrations') as migration_history_table;

-- If the table above is non-null, run this read-only statement by itself.
-- It is commented out so a first apply, where the table does not exist yet,
-- can run the rest of the file without an error.
-- select version
-- from supabase_migrations.schema_migrations
-- order by version;

select to_regclass('public.workspaces') as workspaces,
       to_regclass('public.workspace_members') as workspace_members,
       to_regclass('public.businesses') as businesses,
       to_regclass('public.business_members') as business_members,
       to_regclass('public.industry_taxonomy') as industry_taxonomy,
       to_regclass('public.audit_events') as audit_events,
       to_regclass('private.campaign_evidence') as campaign_evidence,
       to_regclass('private.mia_usage') as mia_usage,
       to_regclass('private.mia_hold_count') as mia_hold_count,
       to_regclass('private.audit_signing_key') as audit_signing_key;

select (select count(*) from auth.users) as auth_user_count;

-- Row counts below are commented because PostgreSQL plans every relation
-- named in a query. On a first apply these tables must be absent, and a
-- direct select would abort the file. If a regclass above is non-null,
-- run only the matching statement.
-- select count(*) as audit_event_count from public.audit_events;
-- select count(*) as campaign_evidence_count from private.campaign_evidence;
