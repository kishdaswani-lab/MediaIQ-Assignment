-- The reservation counter no longer needs to read usage or reconciliation rows.
-- A singleton stores the two quota integers. Row triggers maintain it from the
-- changed row only. The count function returns those integers and nothing else.
-- Ordinary runtime roles cannot execute private MIA functions.
--
-- private.current_session_owner() stays owned by the migration role. Custom
-- roles cannot keep USAGE on schema auth in this Supabase image, so the helper
-- cannot be owned by mediaiq_evidence_owner. It returns auth.uid() only.
-- EXECUTE is limited to mediaiq_evidence_owner. authenticated cannot assume
-- the migration role.
--
-- This file was not applied to hosted Supabase or to the existing local
-- MediaIQ database.

grant mediaiq_evidence_owner to current_user with set true, inherit false;
grant create on schema private to mediaiq_evidence_owner;
set role mediaiq_evidence_owner;

create table private.mia_hold_count (
  singleton boolean primary key default true,
  unreconciled_unknown integer not null,
  processing_usage integer not null,
  constraint mia_hold_count_singleton_check check (singleton = true),
  constraint mia_hold_count_nonnegative_check check (
    unreconciled_unknown >= 0
    and processing_usage >= 0
  )
);

revoke all on table private.mia_hold_count
  from public, anon, authenticated, service_role, mediaiq_evidence_writer,
    mediaiq_mia_reservation_reader, mediaiq_mia_reservation_counter;
grant select on table private.mia_hold_count to mediaiq_evidence_owner;

insert into private.mia_hold_count (singleton, unreconciled_unknown, processing_usage)
select true, counts.unreconciled_unknown, counts.processing_usage
from private.count_unreconciled_mia_usage() as counts;

create function private.apply_mia_hold_delta(
  unknown_delta integer,
  processing_delta integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.mia_hold_count as hold
  set unreconciled_unknown = hold.unreconciled_unknown + unknown_delta,
      processing_usage = hold.processing_usage + processing_delta
  where hold.singleton;
end;
$$;

create function private.mia_usage_hold_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_unknown integer := 0;
  new_unknown integer := 0;
  old_processing integer := 0;
  new_processing integer := 0;
  old_reconciled boolean;
  new_reconciled boolean;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    select exists (
      select 1
      from private.mia_reservation_reconciliation as reconciliation
      where reconciliation.accounting_ref = old.accounting_ref
        and reconciliation.attempt_number = old.attempt_number
    ) into old_reconciled;
    old_unknown := case when old.billing_status = 'unknown' and not old_reconciled then 1 else 0 end;
    old_processing := case when old.outcome = 'processing' then 1 else 0 end;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    select exists (
      select 1
      from private.mia_reservation_reconciliation as reconciliation
      where reconciliation.accounting_ref = new.accounting_ref
        and reconciliation.attempt_number = new.attempt_number
    ) into new_reconciled;
    new_unknown := case when new.billing_status = 'unknown' and not new_reconciled then 1 else 0 end;
    new_processing := case when new.outcome = 'processing' then 1 else 0 end;
  end if;

  perform private.apply_mia_hold_delta(new_unknown - old_unknown, new_processing - old_processing);
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create function private.mia_reconciliation_hold_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  usage_billing text;
begin
  select usage.billing_status
    into usage_billing
  from private.mia_usage as usage
  where usage.accounting_ref = new.accounting_ref
    and usage.attempt_number = new.attempt_number;

  if usage_billing = 'unknown' then
    perform private.apply_mia_hold_delta(-1, 0);
  end if;
  return new;
end;
$$;

reset role;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

-- The evidence owner revoked its own TRIGGER privilege. The owner can grant
-- that privilege back, create these two triggers, and revoke it again.
grant trigger on table private.mia_usage to mediaiq_evidence_owner;
grant trigger on table private.mia_reservation_reconciliation to mediaiq_evidence_owner;

create trigger mia_usage_hold_count
  after insert or update or delete on private.mia_usage
  for each row
  execute function private.mia_usage_hold_change();

create trigger mia_reconciliation_hold_count
  after insert on private.mia_reservation_reconciliation
  for each row
  execute function private.mia_reconciliation_hold_change();

revoke trigger on table private.mia_usage from mediaiq_evidence_owner;
revoke trigger on table private.mia_reservation_reconciliation from mediaiq_evidence_owner;

revoke all on function private.apply_mia_hold_delta(integer, integer)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.mia_usage_hold_change()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.mia_reconciliation_hold_change()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
grant execute on function private.apply_mia_hold_delta(integer, integer) to mediaiq_evidence_owner;
grant execute on function private.mia_usage_hold_change() to mediaiq_evidence_owner;
grant execute on function private.mia_reconciliation_hold_change() to mediaiq_evidence_owner;

drop policy if exists mia_usage_counter_select on private.mia_usage;
drop policy if exists mia_reservation_reconciliation_counter_select on private.mia_reservation_reconciliation;

revoke all on table private.mia_usage from mediaiq_mia_reservation_counter;
revoke all on table private.mia_reservation_reconciliation from mediaiq_mia_reservation_counter;

reset role;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;

grant mediaiq_mia_reservation_counter to current_user with set true, inherit false;
grant mediaiq_evidence_owner to mediaiq_mia_reservation_counter;
grant create on schema private to mediaiq_mia_reservation_counter;
grant create on schema private to mediaiq_evidence_owner;
set role mediaiq_mia_reservation_counter;

create or replace function private.count_unreconciled_mia_usage()
returns table (
  unreconciled_unknown integer,
  processing_usage integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  select hold.unreconciled_unknown, hold.processing_usage
  from private.mia_hold_count as hold
  where hold.singleton;
end;
$$;

alter function private.count_unreconciled_mia_usage() owner to mediaiq_evidence_owner;

reset role;
revoke mediaiq_evidence_owner from mediaiq_mia_reservation_counter;
revoke create on schema private from mediaiq_mia_reservation_counter;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_mia_reservation_counter from current_user;

revoke all on function private.current_session_owner()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer,
    mediaiq_mia_reservation_reader, mediaiq_mia_reservation_counter;
grant execute on function private.current_session_owner() to mediaiq_evidence_owner;

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure::text as signature
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    join pg_roles as r on r.oid = p.proowner
    where n.nspname = 'private'
      and r.rolname = 'mediaiq_evidence_owner'
      and (
        has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute')
        or has_function_privilege('service_role', p.oid, 'execute')
        or has_function_privilege('mediaiq_evidence_writer', p.oid, 'execute')
        or has_function_privilege('mediaiq_mia_reservation_reader', p.oid, 'execute')
        or has_function_privilege('mediaiq_mia_reservation_counter', p.oid, 'execute')
      )
  loop
    execute format(
      'revoke all on function %s from public, anon, authenticated, service_role, mediaiq_evidence_writer, mediaiq_mia_reservation_reader, mediaiq_mia_reservation_counter',
      fn.signature
    );
  end loop;
end
$$;

reset role;
revoke set option for mediaiq_evidence_owner from current_user;

do $$
declare
  exposed text;
begin
  if has_table_privilege('mediaiq_mia_reservation_counter', 'private.mia_usage', 'select')
    or has_table_privilege('mediaiq_mia_reservation_counter', 'private.mia_reservation_reconciliation', 'select')
    or has_table_privilege('authenticated', 'private.mia_hold_count', 'select')
    or has_table_privilege('mediaiq_mia_reservation_counter', 'private.mia_hold_count', 'select') then
    raise exception 'reservation counter can still read owner rows or the hold table is exposed';
  end if;
  if has_function_privilege('authenticated', 'private.current_session_owner()', 'execute')
    or has_function_privilege('anon', 'private.current_session_owner()', 'execute')
    or has_function_privilege('mediaiq_evidence_writer', 'private.current_session_owner()', 'execute')
    or has_function_privilege('service_role', 'private.current_session_owner()', 'execute')
    or pg_has_role('authenticated', 'postgres', 'member')
    or pg_has_role('authenticated', 'mediaiq_mia_reservation_counter', 'member')
    or pg_has_role('mediaiq_evidence_owner', 'postgres', 'member')
    or pg_has_role('mediaiq_evidence_writer', 'mediaiq_mia_reservation_counter', 'member') then
    raise exception 'session helper or counter role is exposed to a runtime role';
  end if;
  select string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text)
    into exposed
  from pg_proc as p
  join pg_namespace as n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and (
      p.proname like '%mia%'
      or p.proname like '%campaign_evidence%'
      or p.proname like '%hold%'
    )
    and (
      has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('service_role', p.oid, 'execute')
      or has_function_privilege('mediaiq_evidence_writer', p.oid, 'execute')
      or has_function_privilege('mediaiq_mia_reservation_counter', p.oid, 'execute')
      or has_function_privilege('mediaiq_mia_reservation_reader', p.oid, 'execute')
    );
  if exposed is not null then
    raise exception 'private MIA or evidence function remains executable: %', exposed;
  end if;
end
$$;
