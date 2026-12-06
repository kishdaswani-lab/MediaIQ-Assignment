-- Hosted database postflight. Read-only.
-- Prepared 6 December 2026. Run only after an owner-approved db push.
-- No INSERT, UPDATE, DELETE, DDL, GRANT, or REVOKE.
-- Every ok column must be true. A database error is also a failure.
-- Do not add a statement that prints role passwords, JWT secrets,
-- audit signing-key bytes, or email addresses.

select 'history_count' as check_name,
       count(*) = 27 as ok,
       count(*) as observed
from supabase_migrations.schema_migrations;

with expected(version) as (
  values
    ('20261118020645'),
    ('20261118055402'),
    ('20261119130000'),
    ('20261119131500'),
    ('20261119143000'),
    ('20261119151000'),
    ('20261119152000'),
    ('20261119160000'),
    ('20261119180000'),
    ('20261121231500'),
    ('20261122003000'),
    ('20261122143000'),
    ('20261122144600'),
    ('20261122150000'),
    ('20261122151000'),
    ('20261122152000'),
    ('20261122161000'),
    ('20261122173000'),
    ('20261122190000'),
    ('20261122194500'),
    ('20261122213000'),
    ('20261122223000'),
    ('20261122233000'),
    ('20261123183000'),
    ('20261205233000'),
    ('20261206013000'),
    ('20261206023000')
)
select expected.version,
       history.version is not null as ok
from expected
left join supabase_migrations.schema_migrations as history
  on history.version = expected.version
order by expected.version;

with expected(rolname, expect_login, expect_bypass) as (
  values
    ('mediaiq_evidence_owner', false, false),
    ('mediaiq_evidence_writer', true, false),
    ('mediaiq_security_owner', false, false),
    ('mediaiq_security_maintainer', false, false),
    ('mediaiq_security_operator', true, false),
    ('mediaiq_security_writer', true, false),
    ('mediaiq_mia_reservation_reader', false, false),
    ('mediaiq_mia_reservation_counter', false, false)
)
select expected.rolname,
       roles.rolname is not null
         and roles.rolcanlogin = expected.expect_login
         and roles.rolbypassrls = expected.expect_bypass
         and not roles.rolsuper as ok,
       roles.rolcanlogin as can_login,
       roles.rolbypassrls as bypass_rls
from expected
left join pg_roles as roles on roles.rolname = expected.rolname
order by expected.rolname;

with expected(regclass_name) as (
  values
    ('public.workspaces'),
    ('public.workspace_members'),
    ('public.businesses'),
    ('public.business_members'),
    ('public.industry_taxonomy'),
    ('private.campaign_evidence'),
    ('private.mia_request'),
    ('private.mia_usage'),
    ('private.mia_reservation_reconciliation'),
    ('private.mia_approved_provider'),
    ('public.audit_events')
)
select expected.regclass_name,
       cls.oid is not null
         and cls.relrowsecurity
         and cls.relforcerowsecurity as ok
from expected
left join pg_class as cls
  on cls.oid = to_regclass(expected.regclass_name)
order by expected.regclass_name;

select 'hold_table_present_without_rls' as check_name,
       cls.oid is not null
         and not cls.relrowsecurity as ok
from pg_class as cls
where cls.oid = to_regclass('private.mia_hold_count');

select 'hold_row' as check_name,
       count(*) = 1
         and bool_and(unreconciled_unknown >= 0)
         and bool_and(processing_usage >= 0) as ok,
       count(*) as row_count,
       min(unreconciled_unknown) as unreconciled_unknown,
       min(processing_usage) as processing_usage
from private.mia_hold_count;

select 'approved_provider_empty' as check_name,
       count(*) = 0 as ok,
       count(*) as observed
from private.mia_approved_provider;

select p.proname,
       r.rolname = 'postgres'
         and p.prosecdef
         and exists (
           select 1
           from unnest(coalesce(p.proconfig, array[]::text[])) as setting
           where replace(setting, '"', '') = 'search_path='
         ) as ok,
       r.rolname as owner
from pg_proc as p
join pg_namespace as n on n.oid = p.pronamespace
join pg_roles as r on r.oid = p.proowner
where n.nspname = 'private'
  and p.proname = 'current_session_owner';

select 'session_helper_not_executable_by_authenticated' as check_name,
       not has_function_privilege(
         'authenticated',
         'private.current_session_owner()',
         'execute'
       ) as ok;

select 'session_helper_not_executable_by_anon' as check_name,
       not has_function_privilege(
         'anon',
         'private.current_session_owner()',
         'execute'
       ) as ok;

select 'count_not_executable_by_authenticated' as check_name,
       not has_function_privilege(
         'authenticated',
         'private.count_unreconciled_mia_usage()',
         'execute'
       ) as ok;

select 'evidence_owner_cannot_use_auth_schema' as check_name,
       not has_schema_privilege('mediaiq_evidence_owner', 'auth', 'usage') as ok;

select 'service_role_cannot_select_evidence' as check_name,
       not has_table_privilege('service_role', 'private.campaign_evidence', 'select') as ok;

select 'service_role_cannot_select_usage' as check_name,
       not has_table_privilege('service_role', 'private.mia_usage', 'select') as ok;

select 'service_role_cannot_select_reconciliation' as check_name,
       not has_table_privilege(
         'service_role',
         'private.mia_reservation_reconciliation',
         'select'
       ) as ok;

select 'service_role_cannot_select_hold' as check_name,
       not has_table_privilege('service_role', 'private.mia_hold_count', 'select') as ok;

select 'authenticated_not_member_of_evidence_owner' as check_name,
       not pg_has_role('authenticated', 'mediaiq_evidence_owner', 'member') as ok;

select 'authenticated_not_member_of_counter' as check_name,
       not pg_has_role('authenticated', 'mediaiq_mia_reservation_counter', 'member') as ok;
