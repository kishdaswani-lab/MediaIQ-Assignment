-- Catalog checks for the security roles after the local migration chain.
-- The transaction rolls back. This script does not set a password, read a
-- password hash, or create a credential. It was executed successfully in the
-- documented disposable PostgreSQL 17.12 rehearsal and rolled back. That
-- result is not hosted Supabase execution or production approval.
-- Run it only against a local database. Do not point it at hosted Supabase.

begin;

do $$
declare
  owner_oid oid;
  checked_table regclass;
  table_owner name;
  row_security boolean;
  forced_security boolean;
  operator_admin boolean;
begin
  if to_regclass('private.security_secrets') is not null then
    raise exception 'a stored password table is present';
  end if;

  if (
    select count(*)
    from pg_roles
    where rolname in (
      'mediaiq_security_owner',
      'mediaiq_security_maintainer',
      'mediaiq_security_operator',
      'mediaiq_security_writer'
    )
  ) <> 4 then
    raise exception 'a security role is missing';
  end if;

  if exists (
    select 1
    from pg_roles
    where rolname in (
      'mediaiq_security_owner',
      'mediaiq_security_maintainer',
      'mediaiq_security_operator',
      'mediaiq_security_writer'
    )
      and (rolsuper or rolcreaterole or rolcreatedb or rolbypassrls or rolinherit)
  ) then
    raise exception 'a security role is elevated';
  end if;

  if (select rolcanlogin from pg_roles where rolname = 'mediaiq_security_owner')
    or (select rolcanlogin from pg_roles where rolname = 'mediaiq_security_maintainer')
    or not (select rolcanlogin from pg_roles where rolname = 'mediaiq_security_writer')
    or not (select rolcanlogin from pg_roles where rolname = 'mediaiq_security_operator')
    or (select rolconnlimit from pg_roles where rolname = 'mediaiq_security_writer') <> 8
    or (select rolconnlimit from pg_roles where rolname = 'mediaiq_security_operator') <> 2
    or (select rolconnlimit from pg_roles where rolname = 'mediaiq_security_owner') <> -1
    or (select rolconnlimit from pg_roles where rolname = 'mediaiq_security_maintainer') <> -1 then
    raise exception 'security role login or connection limits are wrong';
  end if;

  if not exists (
    select 1
    from pg_roles role
    cross join lateral unnest(role.rolconfig) as setting
    where role.rolname = 'mediaiq_security_owner'
      and setting in ('search_path=', 'search_path=""')
  ) or not exists (
    select 1
    from pg_roles role
    cross join lateral unnest(role.rolconfig) as setting
    where role.rolname = 'mediaiq_security_writer'
      and setting in ('statement_timeout=5s', 'statement_timeout=5000')
  ) or not exists (
    select 1
    from pg_roles role
    cross join lateral unnest(role.rolconfig) as setting
    where role.rolname = 'mediaiq_security_writer'
      and setting in (
        'idle_in_transaction_session_timeout=10s',
        'idle_in_transaction_session_timeout=10000'
      )
  ) then
    raise exception 'security role session settings are wrong';
  end if;

  if exists (
    select 1
    from pg_auth_members member_row
    join pg_roles member_role on member_role.oid = member_row.member
    where member_role.rolname in (
      'mediaiq_security_writer',
      'mediaiq_security_owner',
      'mediaiq_security_maintainer'
    )
  ) then
    raise exception 'writer, owner, or maintainer has a role membership';
  end if;

  select member_row.admin_option
    into operator_admin
  from pg_auth_members member_row
  join pg_roles granted_role on granted_role.oid = member_row.roleid
  join pg_roles member_role on member_role.oid = member_row.member
  where member_role.rolname = 'mediaiq_security_operator'
    and granted_role.rolname = 'mediaiq_security_maintainer';

  if operator_admin is distinct from false
    or pg_catalog.pg_has_role('mediaiq_security_operator', 'mediaiq_security_maintainer', 'SET') is not true
    or pg_catalog.pg_has_role('mediaiq_security_operator', 'mediaiq_security_owner', 'MEMBER')
    or pg_catalog.pg_has_role('mediaiq_security_operator', 'mediaiq_security_writer', 'MEMBER')
    or pg_catalog.pg_has_role('mediaiq_security_writer', 'mediaiq_security_owner', 'SET')
    or pg_catalog.pg_has_role('mediaiq_security_writer', 'mediaiq_security_maintainer', 'SET')
    or pg_catalog.pg_has_role('mediaiq_security_writer', 'mediaiq_security_operator', 'SET') then
    raise exception 'role membership or assumption rights are wrong';
  end if;

  select oid into owner_oid from pg_roles where rolname = 'mediaiq_security_owner';

  foreach checked_table in array array[
    'private.auth_telemetry'::regclass,
    'private.audit_events_archive'::regclass,
    'private.security_counters'::regclass
  ]
  loop
    select pg_catalog.pg_get_userbyid(relation.relowner), relation.relrowsecurity, relation.relforcerowsecurity
      into table_owner, row_security, forced_security
    from pg_class relation
    where relation.oid = checked_table;

    if table_owner is distinct from 'mediaiq_security_owner'
      or row_security is not true
      or forced_security is not true then
      raise exception 'private security table ownership or row level security is wrong';
    end if;

    if exists (
      select 1
      from pg_policy policy
      where policy.polrelid = checked_table
        and (
          cardinality(policy.polroles) is distinct from 1
          or policy.polroles[1] is distinct from owner_oid
        )
    ) or not exists (
      select 1 from pg_policy policy where policy.polrelid = checked_table
    ) then
      raise exception 'a private security policy is not limited to the owner';
    end if;
  end loop;

  select pg_catalog.pg_get_userbyid(relation.relowner), relation.relrowsecurity, relation.relforcerowsecurity
    into table_owner, row_security, forced_security
  from pg_class relation
  where relation.oid = 'public.audit_events'::regclass;

  if table_owner is distinct from 'mediaiq_security_owner'
    or row_security is not true
    or forced_security is not true then
    raise exception 'audit event ownership or row level security is wrong';
  end if;

  select pg_catalog.pg_get_userbyid(relation.relowner)
    into table_owner
  from pg_class relation
  where relation.oid = 'private.audit_event_types'::regclass;

  if table_owner is distinct from 'mediaiq_security_owner' then
    raise exception 'audit event type ownership is wrong';
  end if;

  if to_regclass('private.audit_signing_key') is null then
    raise exception 'signing key table is missing';
  end if;

  select pg_catalog.pg_get_userbyid(relation.relowner), relation.relrowsecurity, relation.relforcerowsecurity
    into table_owner, row_security, forced_security
  from pg_class relation
  where relation.oid = 'private.audit_signing_key'::regclass;

  if table_owner is distinct from 'mediaiq_security_owner'
    or row_security is not true
    or forced_security is not true then
    raise exception 'signing key ownership or row level security is wrong';
  end if;

  if pg_catalog.has_table_privilege('mediaiq_security_writer', 'private.auth_telemetry', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'private.audit_events_archive', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'private.security_counters', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'private.audit_event_types', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'public.audit_events', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'private.audit_signing_key', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'public.businesses', 'SELECT')
    or pg_catalog.has_table_privilege('mediaiq_security_writer', 'public.workspaces', 'SELECT') then
    raise exception 'writer can read a protected table';
  end if;

  if pg_catalog.has_function_privilege(
      'mediaiq_security_writer',
      'private.record_trusted_auth_event(uuid,smallint,text,uuid,timestamptz,jsonb,jsonb,text)',
      'EXECUTE'
    ) is not true
    or pg_catalog.has_function_privilege(
      'mediaiq_security_writer',
      'private.record_auth_telemetry(text,jsonb,text)',
      'EXECUTE'
    ) is not true
    or pg_catalog.has_function_privilege(
      'mediaiq_security_writer',
      'private.consume_auth_throttle(text,text,text[])',
      'EXECUTE'
    ) is not true
    or pg_catalog.has_function_privilege(
      'mediaiq_security_writer',
      'private.maintain_security_retention()',
      'EXECUTE'
    )
    or pg_catalog.has_function_privilege(
      'mediaiq_security_writer',
      'private.rotate_audit_signing_key()',
      'EXECUTE'
    )
    or pg_catalog.has_function_privilege(
      'mediaiq_security_maintainer',
      'private.maintain_security_retention()',
      'EXECUTE'
    ) is not true
    or pg_catalog.has_function_privilege(
      'mediaiq_security_maintainer',
      'private.rotate_audit_signing_key()',
      'EXECUTE'
    ) is not true
    or pg_catalog.has_function_privilege(
      'mediaiq_security_operator',
      'private.rotate_audit_signing_key()',
      'EXECUTE'
    )
    or pg_catalog.has_function_privilege(
      'anon',
      'private.record_auth_telemetry(text,jsonb,text)',
      'EXECUTE'
    )
    or pg_catalog.has_function_privilege(
      'authenticated',
      'private.consume_auth_throttle(text,text,text[])',
      'EXECUTE'
    ) then
    raise exception 'function execution grants are wrong';
  end if;

  if pg_catalog.has_database_privilege('public', current_database(), 'CONNECT') is not true then
    raise exception 'public connect is absent and this migration cannot grant it';
  end if;
end $$;

do $$
begin
  raise notice 'security role separation checks completed; rolling back';
end $$;

rollback;
