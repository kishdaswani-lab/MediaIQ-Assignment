-- Remove service_role table access from the five foundation tables, and stop
-- the same default from copying that access onto later public tables created
-- by postgres.
--
-- On the hosted development database, pg_default_acl has no global table
-- default. The schema-specific default for role postgres in schema public
-- grants select, insert, update, delete, truncate, references, trigger, and
-- maintain to anon, authenticated, and service_role. The migration runner
-- creates MediaIQ public tables as postgres, so that default is the grantor
-- observed on the five foundation tables. 20261118020645 revokes those
-- privileges from public, anon, and authenticated, then grants a narrower set
-- back to authenticated. It does not revoke service_role.
--
-- The application does not use a service-role client against these tables.
-- service_role has bypassrls, so a remaining table privilege is not limited
-- by row-level security. Truncate is not limited by row-level security.
-- Supabase documents a revoke from service_role as the removal of secret-key
-- Data API access. Dashboard queries run as postgres, the table owner, and do
-- not need the service_role grant. These tables are not in supabase_realtime.
--
-- The default change is for role postgres in schema public only. It does not
-- change defaults owned by supabase_admin, defaults in other schemas, or
-- defaults for sequences and functions. anon and authenticated remain in the
-- postgres public-table default; a later table migration still has to revoke
-- the privileges it does not intend to keep. Existing tables are changed only
-- by the five revoke statements below.
--
-- This migration does not change ownership, role attributes, memberships,
-- policies, functions, or grants held by anon, authenticated, postgres, or the
-- MediaIQ roles. Repeating it removes nothing further.

revoke all privileges on table public.workspaces from service_role;

revoke all privileges on table public.workspace_members from service_role;

revoke all privileges on table public.businesses from service_role;

revoke all privileges on table public.business_members from service_role;

revoke all privileges on table public.industry_taxonomy from service_role;

alter default privileges for role postgres in schema public
  revoke all on tables from service_role;
