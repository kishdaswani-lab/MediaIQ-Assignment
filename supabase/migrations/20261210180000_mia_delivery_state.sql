-- Records whether a failed MIA attempt is known not to have been sent.
-- An ambiguous network failure stays unknown and cannot be released as unused.
-- This file does not update historical rows and does not call a provider.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

alter table private.mia_usage
  add column delivery_state text,
  add column transport_stage text;

alter table private.mia_usage
  add constraint mia_usage_delivery_state_check
  check (
    delivery_state is null
    or delivery_state in (
      'not_sent',
      'possibly_sent',
      'response_received',
      'completed',
      'failed_with_known_outcome'
    )
  );

alter table private.mia_usage
  add constraint mia_usage_transport_stage_check
  check (
    transport_stage is null
    or transport_stage in (
      'dns',
      'connection_refused',
      'connection_timeout',
      'tls',
      'request_transmission',
      'response_timeout',
      'connection_reset',
      'http_error',
      'invalid_body',
      'incomplete_response',
      'usage_unavailable',
      'persistence',
      'unknown'
    )
  );

comment on column private.mia_usage.delivery_state is
  'Whether the provider request is known not to have been sent, may have been sent, or received a response. It is not shown to the user.';
comment on column private.mia_usage.transport_stage is
  'Controlled transport stage. It is not a provider payload and it is not rendered as an error.';

create function private.mia_release_permitted(
  p_failure_category text,
  p_transport_outcome text
) returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_failure_category like 'provider_not_sent%' then true
    when p_failure_category like 'provider_delivery_unknown%' then false
    when p_failure_category in ('provider_unreachable', 'provider_error', 'timeout') then false
    when p_transport_outcome in ('network', 'timeout') then false
    else true
  end;
$$;

create function private.mia_delivery_state(
  p_failure_category text,
  p_transport_outcome text
) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_failure_category like 'provider_not_sent%' then 'not_sent'
    when p_failure_category like 'provider_delivery_unknown%'
      or p_failure_category in ('provider_unreachable', 'provider_error', 'timeout')
      or p_transport_outcome in ('network', 'timeout') then 'possibly_sent'
    when p_failure_category = 'unreconciled_billing' then 'response_received'
    when p_failure_category in (
      'provider_rejected',
      'provider_response_unusable',
      'incomplete_response',
      'provider_failed',
      'unverified_provider',
      'provider_refusal'
    ) then 'failed_with_known_outcome'
    when p_transport_outcome = 'accepted' then 'completed'
    else null
  end;
$$;

create function private.mia_transport_stage(
  p_failure_category text,
  p_transport_outcome text
) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_failure_category = 'provider_not_sent_dns' then 'dns'
    when p_failure_category = 'provider_not_sent_refused' then 'connection_refused'
    when p_failure_category = 'provider_not_sent_connect_timeout' then 'connection_timeout'
    when p_failure_category = 'provider_not_sent_tls' then 'tls'
    when p_failure_category = 'provider_delivery_unknown_reset' then 'connection_reset'
    when p_failure_category in ('provider_delivery_unknown_timeout', 'timeout') then 'response_timeout'
    when p_failure_category = 'provider_delivery_unknown_write' then 'request_transmission'
    when p_failure_category = 'provider_rejected' or p_transport_outcome = 'http_rejected' then 'http_error'
    when p_failure_category = 'provider_response_unusable' or p_transport_outcome = 'malformed_response' then 'invalid_body'
    when p_failure_category = 'incomplete_response' then 'incomplete_response'
    when p_failure_category = 'unreconciled_billing' then 'usage_unavailable'
    when p_failure_category like 'provider_not_sent%'
      or p_failure_category like 'provider_delivery_unknown%'
      or p_failure_category in ('provider_unreachable', 'provider_error')
      or p_transport_outcome in ('network', 'timeout') then 'unknown'
    else null
  end;
$$;

create function private.sync_usage_delivery_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.failure_category is null then
    return new;
  end if;
  update private.mia_usage as usage
  set
    delivery_state = private.mia_delivery_state(new.failure_category, usage.transport_outcome),
    transport_stage = private.mia_transport_stage(new.failure_category, usage.transport_outcome)
  where usage.accounting_ref = new.id
    and usage.attempt_number = 1
    and usage.owner_id = new.owner_id;
  return new;
end;
$$;

grant trigger on table private.mia_request to mediaiq_evidence_owner;

create trigger mia_request_delivery_state
  after update of failure_category on private.mia_request
  for each row
  execute function private.sync_usage_delivery_state();

revoke trigger on table private.mia_request from mediaiq_evidence_owner;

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
    and private.mia_release_permitted(request.failure_category, usage.transport_outcome)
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

create or replace function public.reconcile_unknown_reservation(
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
  category text;
  transport text;
  already boolean;
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  perform pg_catalog.set_config('mediaiq.evidence_owner_id', session_owner::text, true);
  select exists (
    select 1
    from private.mia_reservation_reconciliation as reconciliation
    where reconciliation.accounting_ref = p_request_id
      and reconciliation.attempt_number = 1
      and reconciliation.owner_id = session_owner
  ) into already;
  if not coalesce(already, false) then
    select request.failure_category, usage.transport_outcome
      into category, transport
    from private.mia_usage as usage
    left join private.mia_request as request
      on request.id = usage.accounting_ref
     and request.owner_id = usage.owner_id
    where usage.accounting_ref = p_request_id
      and usage.attempt_number = 1
      and usage.owner_id = session_owner;
    if not private.mia_release_permitted(category, transport) then
      raise exception 'the provider may have received the request' using errcode = '22023';
    end if;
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

revoke all on function private.mia_release_permitted(text, text)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.mia_delivery_state(text, text)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.mia_transport_stage(text, text)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.sync_usage_delivery_state()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;

grant execute on function private.mia_release_permitted(text, text) to mediaiq_evidence_owner;
grant execute on function private.mia_delivery_state(text, text) to mediaiq_evidence_owner;
grant execute on function private.mia_transport_stage(text, text) to mediaiq_evidence_owner;
grant execute on function private.sync_usage_delivery_state() to mediaiq_evidence_owner;

alter function private.mia_release_permitted(text, text) owner to mediaiq_evidence_owner;
alter function private.mia_delivery_state(text, text) owner to mediaiq_evidence_owner;
alter function private.mia_transport_stage(text, text) owner to mediaiq_evidence_owner;
alter function private.sync_usage_delivery_state() owner to mediaiq_evidence_owner;
alter function private.list_eligible_mia_reservations(uuid) owner to mediaiq_evidence_owner;
alter function public.reconcile_unknown_reservation(uuid, text, text, text) owner to mediaiq_evidence_owner;

reset role;

revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
