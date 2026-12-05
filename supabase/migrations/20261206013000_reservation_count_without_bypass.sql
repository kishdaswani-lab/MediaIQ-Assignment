-- Removes BYPASSRLS from the reservation reader and counter.
-- The global hold count stays a pair of integers from a security-definer
-- function. That function can read every usage row through a policy that
-- applies only to the nologin counter role. It does not return owner ids.
-- The evidence functions below no longer trust a caller-supplied owner id.
-- The old signatures raise instead of accepting one, so a later grant cannot
-- restore that path.
--
-- This file was not applied to hosted Supabase or to the existing local
-- MediaIQ database.

alter role mediaiq_mia_reservation_counter nobypassrls;
alter role mediaiq_mia_reservation_reader nobypassrls;

grant create on schema private to mediaiq_mia_reservation_reader;
grant create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to mediaiq_mia_reservation_reader;
grant mediaiq_mia_reservation_reader to current_user with set true, inherit false;
set role mediaiq_mia_reservation_reader;

create or replace function private.list_eligible_mia_reservations(p_owner_id uuid)
returns table (
  request_id uuid,
  attempt_number integer,
  billing_status text,
  php_amount text,
  usd_amount text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  open_unknown integer;
  processing_count integer;
begin
  if p_owner_id is null or p_owner_id is distinct from (select private.current_session_owner()) then
    raise exception 'reservation owner does not match the authenticated session'
      using errcode = '42501';
  end if;

  select counts.unreconciled_unknown, counts.processing_usage
    into open_unknown, processing_count
  from private.count_unreconciled_mia_usage() as counts;

  if open_unknown is distinct from 1 or processing_count is distinct from 0 then
    return;
  end if;

  return query
  select
    usage.accounting_ref,
    usage.attempt_number,
    usage.billing_status,
    budget.php_hold::text,
    budget.usd_hold::text
  from private.mia_usage as usage
  left join private.mia_request as request
    on request.id = usage.accounting_ref
   and request.owner_id = usage.owner_id
  join private.mia_test_budget as budget
    on budget.singleton
  where usage.owner_id = (select private.current_session_owner())
    and usage.attempt_number = 1
    and usage.billing_status = 'unknown'
    and usage.outcome in ('failed', 'timed_out', 'refused', 'reconciliation_required')
    and (request.id is null or request.state = usage.outcome)
    and budget.php_reserved = budget.php_hold
    and budget.usd_reserved = budget.usd_hold
    and budget.php_hold > 0
    and budget.usd_hold > 0
    and not exists (
      select 1
      from private.mia_reservation_reconciliation as reconciliation
      where reconciliation.accounting_ref = usage.accounting_ref
        and reconciliation.attempt_number = usage.attempt_number
    );
end;
$$;

alter function private.list_eligible_mia_reservations(uuid) owner to mediaiq_evidence_owner;

reset role;
revoke mediaiq_evidence_owner from mediaiq_mia_reservation_reader;
revoke create on schema private from mediaiq_mia_reservation_reader;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_mia_reservation_reader from current_user;

grant mediaiq_evidence_owner to current_user with set true, inherit false;
grant create on schema private to mediaiq_evidence_owner;
grant create on schema public to mediaiq_evidence_owner;
set role mediaiq_evidence_owner;

create policy mia_usage_counter_select
  on private.mia_usage
  for select
  to mediaiq_mia_reservation_counter
  using (true);

create policy mia_reservation_reconciliation_counter_select
  on private.mia_reservation_reconciliation
  for select
  to mediaiq_mia_reservation_counter
  using (true);

revoke all on table private.mia_usage from mediaiq_mia_reservation_reader;
revoke all on table private.mia_request from mediaiq_mia_reservation_reader;
revoke all on table private.mia_test_budget from mediaiq_mia_reservation_reader;
revoke all on table private.mia_reservation_reconciliation from mediaiq_mia_reservation_reader;

create or replace function private.insert_campaign_evidence(
  p_owner_id uuid,
  p_source_text text,
  p_summary jsonb,
  p_parser_version text,
  p_calculation_version text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'this owner-parameter evidence function is retired'
    using errcode = '42501';
end;
$$;

create or replace function private.read_campaign_evidence(
  p_owner_id uuid,
  p_evidence_id uuid
)
returns table (
  id uuid,
  owner_id uuid,
  created_at timestamptz,
  source_text text,
  summary jsonb,
  parser_version text,
  calculation_version text,
  latest_question text,
  latest_answer text,
  latest_exchange_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'this owner-parameter evidence function is retired'
    using errcode = '42501';
end;
$$;

create or replace function private.delete_campaign_evidence(
  p_owner_id uuid,
  p_evidence_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'this owner-parameter evidence function is retired'
    using errcode = '42501';
end;
$$;

create or replace function private.list_campaign_evidence(
  p_owner_id uuid,
  p_limit integer,
  p_before_created_at timestamptz,
  p_before_id uuid
)
returns table (
  id uuid,
  created_at timestamptz,
  parser_version text,
  calculation_version text,
  period_start text,
  period_end text,
  campaign_count integer,
  channel_count integer,
  currency_codes text[]
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'this owner-parameter evidence function is retired'
    using errcode = '42501';
end;
$$;

create function private.insert_campaign_evidence(
  p_source_text text,
  p_summary jsonb,
  p_parser_version text,
  p_calculation_version text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
  new_id uuid;
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  if p_source_text is null
    or pg_catalog.octet_length(p_source_text) < 1
    or pg_catalog.octet_length(p_source_text) > 1048576 then
    raise exception 'source_text is outside the approved size' using errcode = '22023';
  end if;
  if p_summary is null
    or pg_catalog.jsonb_typeof(p_summary) <> 'object'
    or p_summary ? 'rows' then
    raise exception 'summary is not an evidence summary' using errcode = '22023';
  end if;
  if p_parser_version is null
    or pg_catalog.btrim(p_parser_version) = ''
    or p_calculation_version is null
    or pg_catalog.btrim(p_calculation_version) = ''
    or p_summary->>'parserVersion' is distinct from p_parser_version
    or p_summary->>'calculationVersion' is distinct from p_calculation_version then
    raise exception 'summary versions do not match' using errcode = '22023';
  end if;

  insert into private.campaign_evidence (
    owner_id, source_text, summary, parser_version, calculation_version,
    latest_question, latest_answer, latest_exchange_at
  ) values (
    session_owner, p_source_text, p_summary, p_parser_version, p_calculation_version,
    null, null, null
  )
  returning id into new_id;
  return new_id;
end;
$$;

create function private.read_campaign_evidence(p_evidence_id uuid)
returns table (
  id uuid,
  created_at timestamptz,
  summary jsonb,
  parser_version text,
  calculation_version text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null or p_evidence_id is null then
    raise exception 'authenticated session and evidence id are required' using errcode = '28000';
  end if;
  return query
  select evidence.id, evidence.created_at, evidence.summary, evidence.parser_version, evidence.calculation_version
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
    and evidence.owner_id = session_owner;
end;
$$;

create function private.list_campaign_evidence(
  p_limit integer,
  p_before_created_at timestamptz,
  p_before_id uuid
)
returns table (
  id uuid,
  created_at timestamptz,
  parser_version text,
  calculation_version text,
  period_start text,
  period_end text,
  campaign_count integer,
  channel_count integer,
  currency_codes text[]
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'page limit must be from 1 to 50' using errcode = '22023';
  end if;
  if (p_before_created_at is null) is distinct from (p_before_id is null) then
    raise exception 'page cursor requires both created_at and id' using errcode = '22023';
  end if;
  return query
  select
    evidence.id,
    evidence.created_at,
    evidence.parser_version,
    evidence.calculation_version,
    case when pg_catalog.jsonb_typeof(evidence.summary #> '{period,start}') = 'string'
      then evidence.summary #>> '{period,start}' else null end,
    case when pg_catalog.jsonb_typeof(evidence.summary #> '{period,end}') = 'string'
      then evidence.summary #>> '{period,end}' else null end,
    case when pg_catalog.jsonb_typeof(evidence.summary -> 'campaigns') = 'array'
      then pg_catalog.jsonb_array_length(evidence.summary -> 'campaigns') else null end,
    case when pg_catalog.jsonb_typeof(evidence.summary -> 'channels') = 'array'
      then pg_catalog.jsonb_array_length(evidence.summary -> 'channels') else null end,
    case when pg_catalog.jsonb_typeof(evidence.summary -> 'currencies') = 'array'
      then coalesce((
        select pg_catalog.array_agg(currency_item.code order by currency_item.ordinality)
        from (
          select item.ordinality, item.value ->> 'currency' as code
          from pg_catalog.jsonb_array_elements(evidence.summary -> 'currencies')
            with ordinality as item(value, ordinality)
          where pg_catalog.jsonb_typeof(item.value -> 'currency') = 'string'
        ) as currency_item
      ), '{}'::text[])
      else '{}'::text[] end
  from private.campaign_evidence as evidence
  where evidence.owner_id = session_owner
    and (
      p_before_created_at is null
      or (evidence.created_at, evidence.id) < (p_before_created_at, p_before_id)
    )
  order by evidence.created_at desc, evidence.id desc
  limit p_limit;
end;
$$;

create function private.delete_campaign_evidence(p_evidence_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
  deleted_id uuid;
begin
  if session_owner is null or p_evidence_id is null then
    raise exception 'authenticated session and evidence id are required' using errcode = '28000';
  end if;
  perform 1
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
    and evidence.owner_id = session_owner
  for update;
  delete from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
    and evidence.owner_id = session_owner
  returning evidence.id into deleted_id;
  return deleted_id;
end;
$$;

create or replace function public.insert_campaign_evidence(
  p_source_text text,
  p_summary jsonb,
  p_parser_version text,
  p_calculation_version text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return private.insert_campaign_evidence(
    p_source_text, p_summary, p_parser_version, p_calculation_version
  );
end;
$$;

create or replace function public.read_campaign_evidence(p_evidence_id uuid)
returns table (
  id uuid,
  created_at timestamptz,
  summary jsonb,
  parser_version text,
  calculation_version text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select evidence.id, evidence.created_at, evidence.summary, evidence.parser_version, evidence.calculation_version
  from private.read_campaign_evidence(p_evidence_id) as evidence;
end;
$$;

create or replace function public.list_campaign_evidence(
  p_limit integer,
  p_before_created_at timestamptz,
  p_before_id uuid
)
returns table (
  id uuid,
  created_at timestamptz,
  parser_version text,
  calculation_version text,
  period_start text,
  period_end text,
  campaign_count integer,
  channel_count integer,
  currency_codes text[]
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select listed.id, listed.created_at, listed.parser_version, listed.calculation_version,
    listed.period_start, listed.period_end, listed.campaign_count, listed.channel_count, listed.currency_codes
  from private.list_campaign_evidence(p_limit, p_before_created_at, p_before_id) as listed;
end;
$$;

create or replace function public.delete_campaign_evidence(p_evidence_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return private.delete_campaign_evidence(p_evidence_id);
end;
$$;

revoke all on function private.insert_campaign_evidence(uuid, text, jsonb, text, text)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.read_campaign_evidence(uuid, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.list_campaign_evidence(uuid, integer, timestamptz, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.delete_campaign_evidence(uuid, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.insert_campaign_evidence(text, jsonb, text, text)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.read_campaign_evidence(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.list_campaign_evidence(integer, timestamptz, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.delete_campaign_evidence(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;

reset role;
revoke create on schema private from mediaiq_evidence_owner;
revoke create on schema public from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;

do $$
begin
  if (select rolbypassrls from pg_roles where rolname = 'mediaiq_mia_reservation_counter')
    or (select rolbypassrls from pg_roles where rolname = 'mediaiq_mia_reservation_reader') then
    raise exception 'reservation roles still bypass row level security';
  end if;
  if has_function_privilege('authenticated', 'private.insert_campaign_evidence(uuid, text, jsonb, text, text)', 'execute')
    or has_function_privilege('service_role', 'private.insert_campaign_evidence(uuid, text, jsonb, text, text)', 'execute')
    or has_function_privilege('mediaiq_evidence_writer', 'private.insert_campaign_evidence(text, jsonb, text, text)', 'execute') then
    raise exception 'retired or private evidence execution is still granted';
  end if;
end
$$;
