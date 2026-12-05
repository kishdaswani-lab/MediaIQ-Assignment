-- Option B: owner identity comes from auth.uid(), which Supabase sets only
-- after verifying the user JWT. These functions do not accept an owner id.
-- The evidence-writer login loses EXECUTE. It cannot choose an owner.
--
-- Rollback: drop the public functions in this file, restore the previous
-- mediaiq.evidence_owner_id policies from the earlier migrations, and grant
-- EXECUTE on the private functions back to mediaiq_evidence_writer only if
-- the owner explicitly returns to that design. Do not apply this file to
-- hosted Supabase until that migration is separately approved.
--
-- mediaiq_mia_reservation_counter keeps BYPASSRLS. Its function returns two
-- counts and no owner rows, and only mediaiq_evidence_owner may execute it.
-- mediaiq_mia_reservation_reader keeps BYPASSRLS so the single global hold
-- can be counted. list_eligible_mia_reservations rejects any owner id that
-- is not auth.uid(). Neither role is a login, and neither is granted to
-- authenticated or mediaiq_evidence_writer.

grant mediaiq_evidence_owner to current_user with set true, inherit false;
grant mediaiq_mia_reservation_reader to current_user with set true, inherit false;

grant usage on schema auth to mediaiq_evidence_owner, mediaiq_mia_reservation_reader;
grant execute on function auth.uid() to mediaiq_evidence_owner, mediaiq_mia_reservation_reader;
grant create on schema private to mediaiq_mia_reservation_reader;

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
begin
  if p_owner_id is null or p_owner_id is distinct from (select private.current_session_owner()) then
    raise exception 'reservation owner does not match the authenticated session'
      using errcode = '42501';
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
    )
    and (
      select count(*)::integer
      from private.mia_usage as open_usage
      where open_usage.billing_status = 'unknown'
        and not exists (
          select 1
          from private.mia_reservation_reconciliation as recorded
          where recorded.accounting_ref = open_usage.accounting_ref
            and recorded.attempt_number = open_usage.attempt_number
        )
    ) = 1
    and (
      select count(*)::integer
      from private.mia_usage as processing_usage
      where processing_usage.outcome = 'processing'
    ) = 0;
end;
$$;

revoke all on function private.list_eligible_mia_reservations(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
grant execute on function private.list_eligible_mia_reservations(uuid)
  to mediaiq_evidence_owner;

reset role;
revoke create on schema private from mediaiq_mia_reservation_reader;
revoke set option for mediaiq_mia_reservation_reader from current_user;

create function private.current_session_owner()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return auth.uid();
end;
$$;

revoke all on function private.current_session_owner() from public;
grant execute on function private.current_session_owner() to mediaiq_evidence_owner;

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

drop policy if exists campaign_evidence_owner_select on private.campaign_evidence;
drop policy if exists campaign_evidence_owner_insert on private.campaign_evidence;
drop policy if exists campaign_evidence_owner_delete on private.campaign_evidence;
drop policy if exists campaign_evidence_owner_exchange_update on private.campaign_evidence;
drop policy if exists mia_request_owner_select on private.mia_request;
drop policy if exists mia_request_owner_insert on private.mia_request;
drop policy if exists mia_request_owner_update on private.mia_request;
drop policy if exists mia_request_owner_delete on private.mia_request;
drop policy if exists mia_usage_owner_select on private.mia_usage;
drop policy if exists mia_usage_owner_insert on private.mia_usage;
drop policy if exists mia_usage_owner_update on private.mia_usage;
drop policy if exists mia_reservation_reconciliation_owner_select on private.mia_reservation_reconciliation;
drop policy if exists mia_reservation_reconciliation_owner_insert on private.mia_reservation_reconciliation;

create policy campaign_evidence_owner_select
  on private.campaign_evidence
  for select
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()));

create policy campaign_evidence_owner_insert
  on private.campaign_evidence
  for insert
  to mediaiq_evidence_owner
  with check (owner_id = (select private.current_session_owner()));

create policy campaign_evidence_owner_delete
  on private.campaign_evidence
  for delete
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()));

create policy campaign_evidence_owner_exchange_update
  on private.campaign_evidence
  for update
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()))
  with check (owner_id = (select private.current_session_owner()));

create policy mia_request_owner_select
  on private.mia_request
  for select
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()));

create policy mia_request_owner_insert
  on private.mia_request
  for insert
  to mediaiq_evidence_owner
  with check (owner_id = (select private.current_session_owner()));

create policy mia_request_owner_update
  on private.mia_request
  for update
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()))
  with check (owner_id = (select private.current_session_owner()));

create policy mia_request_owner_delete
  on private.mia_request
  for delete
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()));

create policy mia_usage_owner_select
  on private.mia_usage
  for select
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()));

create policy mia_usage_owner_insert
  on private.mia_usage
  for insert
  to mediaiq_evidence_owner
  with check (owner_id = (select private.current_session_owner()));

create policy mia_usage_owner_update
  on private.mia_usage
  for update
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()))
  with check (owner_id = (select private.current_session_owner()));

create policy mia_reservation_reconciliation_owner_select
  on private.mia_reservation_reconciliation
  for select
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()));

create policy mia_reservation_reconciliation_owner_insert
  on private.mia_reservation_reconciliation
  for insert
  to mediaiq_evidence_owner
  with check (owner_id = (select private.current_session_owner()));

do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure::text as signature, r.rolname as owner
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    join pg_roles as r on r.oid = p.proowner
    where n.nspname = 'private'
      and has_function_privilege('mediaiq_evidence_writer', p.oid, 'execute')
  loop
    if fn.owner not in ('mediaiq_evidence_owner', session_user) then
      raise exception 'writer can execute private function % owned by %', fn.signature, fn.owner;
    end if;
    execute format('set role %I', fn.owner);
    execute format('revoke all on function %s from mediaiq_evidence_writer', fn.signature);
  end loop;
  execute 'set role mediaiq_evidence_owner';
end
$$;

reset role;

alter table public.workspaces force row level security;
alter table public.workspace_members force row level security;
alter table public.businesses force row level security;
alter table public.business_members force row level security;
alter table public.industry_taxonomy force row level security;

create function public.insert_campaign_evidence(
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
    session_owner,
    p_source_text,
    p_summary,
    p_parser_version,
    p_calculation_version
  );
end;
$$;

create function public.read_campaign_evidence(p_evidence_id uuid)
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
  select
    evidence.id,
    evidence.created_at,
    evidence.summary,
    evidence.parser_version,
    evidence.calculation_version
  from private.read_campaign_evidence(session_owner, p_evidence_id) as evidence;
end;
$$;

create function public.list_campaign_evidence(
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
  select
    listed.id,
    listed.created_at,
    listed.parser_version,
    listed.calculation_version,
    listed.period_start,
    listed.period_end,
    listed.campaign_count,
    listed.channel_count,
    listed.currency_codes
  from private.list_campaign_evidence(
    session_owner,
    p_limit,
    p_before_created_at,
    p_before_id
  ) as listed;
end;
$$;

create function public.delete_campaign_evidence(p_evidence_id uuid)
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
  return private.delete_campaign_evidence(session_owner, p_evidence_id);
end;
$$;

create function public.read_mia_evidence_context(p_evidence_id uuid)
returns table (
  id uuid,
  summary jsonb,
  latest_question text,
  latest_answer text,
  latest_exchange_at timestamptz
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
  select context.id, context.summary, context.latest_question, context.latest_answer, context.latest_exchange_at
  from private.read_mia_evidence_context(session_owner, p_evidence_id) as context;
end;
$$;

create function public.open_mia_request(
  p_evidence_id uuid,
  p_request_type text,
  p_idempotency_key text,
  p_payload_fingerprint text,
  p_question_text text
)
returns table (
  request_id uuid,
  state text,
  result_code text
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
  select opened.request_id, opened.state, opened.result_code
  from private.open_mia_request(
    session_owner,
    p_evidence_id,
    p_request_type,
    p_idempotency_key,
    p_payload_fingerprint,
    p_question_text
  ) as opened;
end;
$$;

create function public.fail_mia_request_before_dispatch(
  p_evidence_id uuid,
  p_request_id uuid
)
returns table (result_code text)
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
  select failed.result_code
  from private.fail_mia_request_before_dispatch(session_owner, p_evidence_id, p_request_id) as failed;
end;
$$;

create function public.claim_mia_dispatch(p_request_id uuid)
returns table (
  authorized boolean,
  provider text,
  model text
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
  select claimed.authorized, claimed.provider, claimed.model
  from private.claim_mia_dispatch(session_owner, p_request_id) as claimed;
end;
$$;

create function public.record_mia_attempt_outcome(
  p_accounting_ref uuid,
  p_attempt_number integer,
  p_outcome text,
  p_billing_status text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_other_billable_tokens integer,
  p_estimated_cost numeric,
  p_actual_cost numeric,
  p_latency_ms integer,
  p_rendered_text text,
  p_validated_references jsonb,
  p_failure_category text,
  p_exchange_question text,
  p_exchange_answer text,
  p_cached_input_tokens integer,
  p_transport_outcome text,
  p_http_response_received boolean,
  p_http_status integer,
  p_provider_request_id text,
  p_usage_validated boolean
)
returns table (
  usage_updated boolean,
  request_state text,
  usage_outcome text,
  actual_cost numeric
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
  select recorded.usage_updated, recorded.request_state, recorded.usage_outcome, recorded.actual_cost
  from private.record_mia_attempt_outcome(
    session_owner,
    p_accounting_ref,
    p_attempt_number,
    p_outcome,
    p_billing_status,
    p_input_tokens,
    p_output_tokens,
    p_other_billable_tokens,
    p_estimated_cost,
    p_actual_cost,
    p_latency_ms,
    p_rendered_text,
    p_validated_references,
    p_failure_category,
    p_exchange_question,
    p_exchange_answer,
    p_cached_input_tokens,
    p_transport_outcome,
    p_http_response_received,
    p_http_status,
    p_provider_request_id,
    p_usage_validated
  ) as recorded;
end;
$$;

create function public.refuse_mia_selection(
  p_evidence_id uuid,
  p_request_id uuid,
  p_code text
)
returns table (
  request_id uuid,
  state text,
  result_code text,
  rendered_text text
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
  select refused.request_id, refused.state, refused.result_code, refused.rendered_text
  from private.refuse_mia_selection(session_owner, p_evidence_id, p_request_id, p_code) as refused;
end;
$$;

create function public.refuse_validated_mia_question(
  p_evidence_id uuid,
  p_request_id uuid,
  p_code text
)
returns table (
  request_id uuid,
  state text,
  result_code text,
  rendered_text text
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
  select refused.request_id, refused.state, refused.result_code, refused.rendered_text
  from private.refuse_validated_mia_question(
    session_owner,
    p_evidence_id,
    p_request_id,
    p_code
  ) as refused;
end;
$$;

create function public.read_mia_request(
  p_evidence_id uuid,
  p_request_id uuid
)
returns table (
  request_id uuid,
  request_type text,
  state text,
  rendered_text text,
  failure_category text,
  created_at timestamptz,
  completed_at timestamptz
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
  select
    stored.request_id,
    stored.request_type,
    stored.state,
    stored.rendered_text,
    stored.failure_category,
    stored.created_at,
    stored.completed_at
  from private.read_mia_request(session_owner, p_evidence_id, p_request_id) as stored;
end;
$$;

create function public.list_eligible_mia_reservations()
returns table (
  request_id uuid,
  attempt_number integer,
  billing_status text,
  php_amount text,
  usd_amount text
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
  select eligible.request_id, eligible.attempt_number, eligible.billing_status, eligible.php_amount, eligible.usd_amount
  from private.list_eligible_mia_reservations(session_owner) as eligible;
end;
$$;

create function public.reconcile_unknown_reservation(
  p_request_id uuid,
  p_php_amount text,
  p_usd_amount text,
  p_reason_code text
)
returns table (
  reconciled boolean,
  already_recorded boolean,
  php_reserved numeric,
  usd_reserved numeric,
  php_spent numeric,
  usd_spent numeric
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
  select
    reconciled.reconciled,
    reconciled.already_recorded,
    reconciled.php_reserved,
    reconciled.usd_reserved,
    reconciled.php_spent,
    reconciled.usd_spent
  from private.reconcile_unknown_reservation(
    session_owner,
    p_request_id,
    p_php_amount::numeric,
    p_usd_amount::numeric,
    p_reason_code
  ) as reconciled;
end;
$$;

revoke all on function public.insert_campaign_evidence(text, jsonb, text, text)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.read_campaign_evidence(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.list_campaign_evidence(integer, timestamptz, uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.delete_campaign_evidence(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.read_mia_evidence_context(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.open_mia_request(uuid, text, text, text, text)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.fail_mia_request_before_dispatch(uuid, uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.claim_mia_dispatch(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.record_mia_attempt_outcome(
  uuid, integer, text, text, integer, integer, integer, numeric, numeric, integer, text, jsonb, text, text, text, integer, text, boolean, integer, text, boolean
) from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.refuse_mia_selection(uuid, uuid, text)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.refuse_validated_mia_question(uuid, uuid, text)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.read_mia_request(uuid, uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.list_eligible_mia_reservations()
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function public.reconcile_unknown_reservation(uuid, text, text, text)
  from public, anon, service_role, mediaiq_evidence_writer;

grant execute on function public.insert_campaign_evidence(text, jsonb, text, text) to authenticated;
grant execute on function public.read_campaign_evidence(uuid) to authenticated;
grant execute on function public.list_campaign_evidence(integer, timestamptz, uuid) to authenticated;
grant execute on function public.delete_campaign_evidence(uuid) to authenticated;
grant execute on function public.read_mia_evidence_context(uuid) to authenticated;
grant execute on function public.open_mia_request(uuid, text, text, text, text) to authenticated;
grant execute on function public.fail_mia_request_before_dispatch(uuid, uuid) to authenticated;
grant execute on function public.claim_mia_dispatch(uuid) to authenticated;
grant execute on function public.record_mia_attempt_outcome(
  uuid, integer, text, text, integer, integer, integer, numeric, numeric, integer, text, jsonb, text, text, text, integer, text, boolean, integer, text, boolean
) to authenticated;
grant execute on function public.refuse_mia_selection(uuid, uuid, text) to authenticated;
grant execute on function public.refuse_validated_mia_question(uuid, uuid, text) to authenticated;
grant execute on function public.read_mia_request(uuid, uuid) to authenticated;
grant execute on function public.list_eligible_mia_reservations() to authenticated;
grant execute on function public.reconcile_unknown_reservation(uuid, text, text, text) to authenticated;

grant create on schema public to mediaiq_evidence_owner;
alter function public.insert_campaign_evidence(text, jsonb, text, text) owner to mediaiq_evidence_owner;
alter function public.read_campaign_evidence(uuid) owner to mediaiq_evidence_owner;
alter function public.list_campaign_evidence(integer, timestamptz, uuid) owner to mediaiq_evidence_owner;
alter function public.delete_campaign_evidence(uuid) owner to mediaiq_evidence_owner;
alter function public.read_mia_evidence_context(uuid) owner to mediaiq_evidence_owner;
alter function public.open_mia_request(uuid, text, text, text, text) owner to mediaiq_evidence_owner;
alter function public.fail_mia_request_before_dispatch(uuid, uuid) owner to mediaiq_evidence_owner;
alter function public.claim_mia_dispatch(uuid) owner to mediaiq_evidence_owner;
alter function public.record_mia_attempt_outcome(
  uuid, integer, text, text, integer, integer, integer, numeric, numeric, integer, text, jsonb, text, text, text, integer, text, boolean, integer, text, boolean
) owner to mediaiq_evidence_owner;
alter function public.refuse_mia_selection(uuid, uuid, text) owner to mediaiq_evidence_owner;
alter function public.refuse_validated_mia_question(uuid, uuid, text) owner to mediaiq_evidence_owner;
alter function public.read_mia_request(uuid, uuid) owner to mediaiq_evidence_owner;
alter function public.list_eligible_mia_reservations() owner to mediaiq_evidence_owner;
alter function public.reconcile_unknown_reservation(uuid, text, text, text) owner to mediaiq_evidence_owner;
revoke create on schema public from mediaiq_evidence_owner;

reset role;
revoke set option for mediaiq_evidence_owner from current_user;

do $$
begin
  if has_function_privilege(
    'mediaiq_evidence_writer',
    'public.insert_campaign_evidence(text, jsonb, text, text)',
    'execute'
  ) then
    raise exception 'evidence writer can execute the session insert';
  end if;
  if not has_function_privilege(
    'authenticated',
    'public.insert_campaign_evidence(text, jsonb, text, text)',
    'execute'
  ) then
    raise exception 'authenticated cannot execute the session insert';
  end if;
  if has_function_privilege(
    'mediaiq_evidence_writer',
    'private.insert_campaign_evidence(uuid, text, jsonb, text, text)',
    'execute'
  ) then
    raise exception 'evidence writer can execute the private insert';
  end if;
end
$$;
