-- Purpose-aware experiment approval.
-- A locked, completed, or stopped experiment stays unchanged.
-- Summary and Ask MIA each have their own open experiment, dispatch limit, and USD cap.
-- This file does not update historical rows and does not call a provider.
-- Applying it to the working database requires a separate owner approval.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

alter table private.mia_experiment
  add column purpose text;

alter table private.mia_experiment
  add constraint mia_experiment_purpose_check
  check (purpose is null or purpose in ('summary', 'question'));

comment on column private.mia_experiment.purpose is
  'Approved intelligence purpose. Null preserves an experiment created before purpose-aware approval.';

drop index private.mia_experiment_one_open;

create unique index mia_experiment_one_open_purpose
  on private.mia_experiment (owner_id, evidence_id, purpose)
  where status in ('approved', 'active')
    and purpose is not null;

create unique index mia_experiment_one_open_untyped
  on private.mia_experiment (owner_id, evidence_id)
  where status in ('approved', 'active')
    and purpose is null;

create or replace function private.approve_bounded_summary_experiment(p_evidence_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_summary_purpose$
declare
  session_owner uuid := (select private.current_session_owner());
  historical_evidence constant uuid := '287359bb-62c6-445b-af8b-4e0c0e6e9301'::uuid;
  evidence_owner uuid;
  existing_experiment private.mia_experiment;
  created_experiment uuid;
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  if p_evidence_id is null or p_evidence_id = historical_evidence then
    return query select 'historical_evidence'::text, null::uuid, null::text, null::integer;
    return;
  end if;

  select evidence.owner_id
    into evidence_owner
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
  for update;
  if evidence_owner is null then
    return query select 'evidence_not_found'::text, null::uuid, null::text, null::integer;
    return;
  end if;
  if evidence_owner is distinct from session_owner then
    return query select 'owner_mismatch'::text, null::uuid, null::text, null::integer;
    return;
  end if;

  select experiment_row.*
    into existing_experiment
  from private.mia_experiment as experiment_row
  where experiment_row.evidence_id = p_evidence_id
    and experiment_row.purpose = 'summary'
    and experiment_row.status in ('approved', 'active')
  order by experiment_row.created_at
  for update;
  if found then
    if existing_experiment.owner_id is distinct from session_owner
      or existing_experiment.max_dispatches is distinct from 1
      or existing_experiment.max_usd is distinct from 0.00055
      or existing_experiment.provider is distinct from 'openai'
      or existing_experiment.model is distinct from 'gpt-6-luna'
      or existing_experiment.endpoint is distinct from 'https://api.openai.com/v1/responses'
      or existing_experiment.permitted_question is not null then
      return query
      select
        'invalid_experiment'::text,
        existing_experiment.id,
        existing_experiment.status,
        existing_experiment.dispatch_count;
      return;
    end if;
    return query
    select
      'already_approved'::text,
      existing_experiment.id,
      existing_experiment.status,
      existing_experiment.dispatch_count;
    return;
  end if;

  insert into private.mia_experiment (
    id,
    owner_id,
    evidence_id,
    purpose,
    status,
    max_dispatches,
    max_usd,
    dispatch_count,
    provider,
    model,
    endpoint
  ) values (
    pg_catalog.gen_random_uuid(),
    session_owner,
    p_evidence_id,
    'summary',
    'approved',
    1,
    0.00055,
    0,
    'openai',
    'gpt-6-luna',
    'https://api.openai.com/v1/responses'
  )
  returning id into created_experiment;

  return query select 'approved'::text, created_experiment, 'approved'::text, 0;
exception
  when unique_violation then
    select experiment_row.*
      into existing_experiment
    from private.mia_experiment as experiment_row
    where experiment_row.owner_id = session_owner
      and experiment_row.evidence_id = p_evidence_id
      and experiment_row.purpose = 'summary'
      and experiment_row.status in ('approved', 'active')
    limit 1;
    if not found then
      raise;
    end if;
    return query
    select
      'already_approved'::text,
      existing_experiment.id,
      existing_experiment.status,
      existing_experiment.dispatch_count;
end;
$approve_summary_purpose$;

create or replace function private.approve_bounded_question_experiment(p_evidence_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_question_purpose$
declare
  session_owner uuid := (select private.current_session_owner());
  historical_evidence constant uuid := '287359bb-62c6-445b-af8b-4e0c0e6e9301'::uuid;
  permitted constant text := 'Which platform is delivering more clicks?';
  evidence_owner uuid;
  existing_experiment private.mia_experiment;
  created_experiment uuid;
  prepared_evidence constant uuid := 'd95a1de7-308d-41cc-a64d-be4de6532622'::uuid;
  prepared_experiment constant uuid := 'c44a0001-44a1-444a-84a1-c44a000144a1'::uuid;
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  if p_evidence_id is null or p_evidence_id = historical_evidence then
    return query select 'historical_evidence'::text, null::uuid, null::text, null::integer;
    return;
  end if;

  select evidence.owner_id
    into evidence_owner
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
  for update;
  if evidence_owner is null then
    return query select 'evidence_not_found'::text, null::uuid, null::text, null::integer;
    return;
  end if;
  if evidence_owner is distinct from session_owner then
    return query select 'owner_mismatch'::text, null::uuid, null::text, null::integer;
    return;
  end if;

  select experiment_row.*
    into existing_experiment
  from private.mia_experiment as experiment_row
  where experiment_row.evidence_id = p_evidence_id
    and experiment_row.purpose = 'question'
    and experiment_row.status in ('approved', 'active')
    and experiment_row.permitted_question = permitted
  order by experiment_row.created_at
  for update;
  if found then
    if existing_experiment.owner_id is distinct from session_owner
      or existing_experiment.max_dispatches is distinct from 1
      or existing_experiment.max_usd is distinct from 0.00055
      or existing_experiment.provider is distinct from 'openai'
      or existing_experiment.model is distinct from 'gpt-6-luna'
      or existing_experiment.endpoint is distinct from 'https://api.openai.com/v1/responses' then
      return query
      select
        'invalid_experiment'::text,
        existing_experiment.id,
        existing_experiment.status,
        existing_experiment.dispatch_count;
      return;
    end if;
    return query
    select
      'already_approved'::text,
      existing_experiment.id,
      existing_experiment.status,
      existing_experiment.dispatch_count;
    return;
  end if;

  created_experiment := case
    when p_evidence_id = prepared_evidence
      and not exists (
        select 1
        from private.mia_experiment as experiment_row
        where experiment_row.id = prepared_experiment
      )
      then prepared_experiment
    else pg_catalog.gen_random_uuid()
  end;

  insert into private.mia_experiment (
    id,
    owner_id,
    evidence_id,
    purpose,
    status,
    max_dispatches,
    max_usd,
    dispatch_count,
    provider,
    model,
    endpoint,
    permitted_question
  ) values (
    created_experiment,
    session_owner,
    p_evidence_id,
    'question',
    'approved',
    1,
    0.00055,
    0,
    'openai',
    'gpt-6-luna',
    'https://api.openai.com/v1/responses',
    permitted
  )
  returning id into created_experiment;

  return query select 'approved'::text, created_experiment, 'approved'::text, 0;
exception
  when unique_violation then
    select experiment_row.*
      into existing_experiment
    from private.mia_experiment as experiment_row
    where experiment_row.owner_id = session_owner
      and experiment_row.evidence_id = p_evidence_id
      and experiment_row.purpose = 'question'
      and experiment_row.status in ('approved', 'active')
    limit 1;
    if not found then
      raise;
    end if;
    return query
    select
      'already_approved'::text,
      existing_experiment.id,
      existing_experiment.status,
      existing_experiment.dispatch_count;
end;
$approve_question_purpose$;

create or replace function private.authorize_experiment_dispatch(
  p_owner_id uuid,
  p_request_id uuid
) returns table (
  authorized boolean,
  provider text,
  model text,
  result_code text
)
language plpgsql
security definer
set search_path = ''
as $authorize_purpose$
declare
  request_owner uuid;
  request_question text;
  request_purpose text;
  request_evidence uuid;
  current_state text;
  active_count integer;
  stopped_count integer;
  locked_count integer;
  completed_count integer;
  expired_count integer;
  proposed_count integer;
  experiment private.mia_experiment%rowtype;
  budget private.mia_test_budget%rowtype;
  approved_count integer;
  approved_provider text;
  approved_model text;
  proposed_usd numeric;
  actual_usd numeric;
  open_usd numeric;
  unknown_count integer;
  processing_count integer;
  claim_authorized boolean;
  claim_provider text;
  claim_model text;
begin
  if p_owner_id is null or p_request_id is null then
    raise exception 'owner_id and request id are required' using errcode = '22023';
  end if;
  if p_owner_id is distinct from (select private.current_session_owner()) then
    return query select false, null::text, null::text, 'owner_mismatch'::text;
    return;
  end if;

  perform pg_catalog.set_config('mediaiq.evidence_owner_id', p_owner_id::text, true);

  select request.owner_id, request.evidence_id, request.state, request.question_text
    into request_owner, request_evidence, current_state, request_question
  from private.mia_request as request
  where request.id = p_request_id;

  if request_owner is null then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;
  if request_owner is distinct from p_owner_id then
    return query select false, null::text, null::text, 'owner_mismatch'::text;
    return;
  end if;

  request_purpose := case
    when request_question is null then 'summary'
    else 'question'
  end;

  select * into budget
  from private.mia_test_budget as account
  where account.singleton
  for update;

  perform 1
  from private.campaign_evidence as evidence
  where evidence.id = request_evidence
    and evidence.owner_id = p_owner_id
  for update;

  if not found then
    return query select false, null::text, null::text, 'owner_mismatch'::text;
    return;
  end if;

  select request.state
    into current_state
  from private.mia_request as request
  where request.id = p_request_id
    and request.owner_id = p_owner_id
  for update;

  perform 1
  from private.mia_experiment as experiment_lock
  where experiment_lock.owner_id = p_owner_id
    and experiment_lock.evidence_id = request_evidence
  for update;

  if exists (
    select 1
    from private.mia_experiment_dispatch as dispatch
    where dispatch.request_id = p_request_id
  ) then
    return query select false, null::text, null::text, 'already_dispatched'::text;
    return;
  end if;

  select
    count(*) filter (where experiment_row.status in ('approved', 'active')),
    count(*) filter (where experiment_row.status = 'stopped'),
    count(*) filter (where experiment_row.status = 'locked'),
    count(*) filter (where experiment_row.status = 'completed'),
    count(*) filter (where experiment_row.status = 'expired'),
    count(*) filter (where experiment_row.status = 'proposed')
    into active_count, stopped_count, locked_count, completed_count, expired_count, proposed_count
  from private.mia_experiment as experiment_row
  where experiment_row.owner_id = p_owner_id
    and experiment_row.evidence_id = request_evidence
    and experiment_row.purpose is not distinct from request_purpose;

  if active_count > 1 then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;
  if active_count = 0 then
    if locked_count > 0 then
      return query select false, null::text, null::text, 'unknown_usage_reconciliation_required'::text;
    elsif stopped_count > 0 or completed_count > 0 then
      return query select false, null::text, null::text, 'experiment_stopped'::text;
    elsif expired_count > 0 then
      return query select false, null::text, null::text, 'invalid_experiment'::text;
    elsif proposed_count > 0 then
      return query select false, null::text, null::text, 'experiment_not_approved'::text;
    else
      return query select false, null::text, null::text, 'experiment_not_approved'::text;
    end if;
    return;
  end if;

  select experiment_row.*
    into experiment
  from private.mia_experiment as experiment_row
  where experiment_row.owner_id = p_owner_id
    and experiment_row.evidence_id = request_evidence
    and experiment_row.status in ('approved', 'active')
    and experiment_row.purpose is not distinct from request_purpose;

  if experiment.provider is distinct from 'openai'
    or experiment.model is distinct from 'gpt-6-luna'
    or experiment.endpoint is distinct from 'https://api.openai.com/v1/responses' then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;
  if (request_purpose = 'summary' and experiment.permitted_question is not null)
    or (request_purpose = 'question' and experiment.permitted_question is distinct from request_question) then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;

  if current_state is distinct from 'validating' then
    if current_state = 'processing' then
      return query select false, null::text, null::text, 'reservation_already_open'::text;
    else
      return query select false, null::text, null::text, 'invalid_experiment'::text;
    end if;
    return;
  end if;

  select count(*)::integer
    into unknown_count
  from private.mia_experiment_dispatch as dispatch
  join private.mia_usage as usage
    on usage.accounting_ref = dispatch.request_id
   and usage.owner_id = dispatch.owner_id
   and usage.attempt_number = 1
  where dispatch.experiment_id = experiment.id
    and usage.billing_status = 'unknown'
    and usage.outcome is distinct from 'processing';

  if unknown_count > 0 then
    update private.mia_experiment as experiment_row
    set status = 'locked', stop_reason = 'unknown_usage'
    where experiment_row.id = experiment.id
      and experiment_row.status in ('approved', 'active');
    return query select false, null::text, null::text, 'unknown_usage_reconciliation_required'::text;
    return;
  end if;

  if exists (
    select 1
    from private.mia_experiment_dispatch as dispatch
    join private.mia_request as prior
      on prior.id = dispatch.request_id
     and prior.owner_id = dispatch.owner_id
    join private.mia_request as current_request
      on current_request.id = p_request_id
     and current_request.owner_id = p_owner_id
    where dispatch.experiment_id = experiment.id
      and prior.id is distinct from current_request.id
      and prior.request_type is not distinct from current_request.request_type
      and prior.question_text is not distinct from current_request.question_text
  ) then
    return query select false, null::text, null::text, 'already_dispatched'::text;
    return;
  end if;

  if experiment.dispatch_count >= experiment.max_dispatches then
    return query select false, null::text, null::text, 'dispatch_limit_reached'::text;
    return;
  end if;

  select count(*)::integer
    into processing_count
  from private.mia_usage as usage
  where usage.outcome = 'processing';

  if processing_count > 0
    or budget.singleton is distinct from true
    or budget.usd_reserved > 0
    or budget.php_reserved > 0 then
    return query select false, null::text, null::text, 'reservation_already_open'::text;
    return;
  end if;

  if budget.usd_per_million_uncached_input is null
    or budget.usd_per_million_output is null
    or budget.max_input_tokens is null
    or budget.max_output_tokens is null then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;

  proposed_usd := (
    budget.max_input_tokens * budget.usd_per_million_uncached_input
    + budget.max_output_tokens * budget.usd_per_million_output
  ) / 1000000;

  select coalesce(sum(usage.actual_cost), 0)
    into actual_usd
  from private.mia_experiment_dispatch as dispatch
  join private.mia_usage as usage
    on usage.accounting_ref = dispatch.request_id
   and usage.owner_id = dispatch.owner_id
   and usage.attempt_number = 1
  where dispatch.experiment_id = experiment.id
    and usage.billing_status = 'reported'
    and usage.actual_cost is not null;

  select coalesce(sum(dispatch.reserved_usd), 0)
    into open_usd
  from private.mia_experiment_dispatch as dispatch
  left join private.mia_usage as usage
    on usage.accounting_ref = dispatch.request_id
   and usage.owner_id = dispatch.owner_id
   and usage.attempt_number = 1
  where dispatch.experiment_id = experiment.id
    and (
      usage.accounting_ref is null
      or usage.outcome = 'processing'
      or usage.billing_status = 'unknown'
      or usage.actual_cost is null
    )
    and coalesce(usage.billing_status, '') is distinct from 'non_billable'
    and coalesce(usage.billing_status, '') is distinct from 'reported';

  if actual_usd is null or open_usd is null or proposed_usd is null
    or exists (
      select 1
      from private.mia_experiment_dispatch as dispatch
      join private.mia_usage as usage
        on usage.accounting_ref = dispatch.request_id
       and usage.owner_id = dispatch.owner_id
       and usage.attempt_number = 1
      where dispatch.experiment_id = experiment.id
        and usage.billing_status = 'reported'
        and usage.actual_cost is null
    ) then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;

  if actual_usd + open_usd + proposed_usd > experiment.max_usd then
    update private.mia_experiment as experiment_row
    set status = 'stopped', stop_reason = 'spend_limit'
    where experiment_row.id = experiment.id
      and experiment_row.status in ('approved', 'active');
    return query select false, null::text, null::text, 'spend_limit_reached'::text;
    return;
  end if;

  select count(*)::integer, min(approval.provider), min(approval.model)
    into approved_count, approved_provider, approved_model
  from private.mia_approved_provider as approval;

  if approved_count is distinct from 1
    or approved_provider is distinct from 'openai'
    or approved_model is distinct from 'gpt-6-luna' then
    return query select false, null::text, null::text, 'invalid_experiment'::text;
    return;
  end if;

  select claimed.authorized, claimed.provider, claimed.model
    into claim_authorized, claim_provider, claim_model
  from private.claim_mia_dispatch(p_owner_id, p_request_id) as claimed;

  if claim_authorized is distinct from true then
    return query select false, null::text, null::text, 'reservation_already_open'::text;
    return;
  end if;
  if claim_provider is distinct from 'openai' or claim_model is distinct from 'gpt-6-luna' then
    raise exception 'experiment provider did not match the approved adapter' using errcode = 'P0001';
  end if;

  insert into private.mia_experiment_dispatch (
    experiment_id,
    request_id,
    owner_id,
    reserved_usd
  ) values (
    experiment.id,
    p_request_id,
    p_owner_id,
    proposed_usd
  );

  update private.mia_experiment as experiment_row
  set
    dispatch_count = experiment_row.dispatch_count + 1,
    status = 'active'
  where experiment_row.id = experiment.id
    and experiment_row.status in ('approved', 'active')
    and experiment_row.dispatch_count < experiment_row.max_dispatches;

  if not found then
    raise exception 'experiment slot was not consumed' using errcode = 'P0001';
  end if;

  return query select true, claim_provider, claim_model, 'authorized'::text;
end;
$authorize_purpose$;

create or replace function private.mia_transport_stage(
  p_failure_category text,
  p_transport_outcome text
) returns text
language sql
immutable
set search_path = ''
as $transport_stage$
  select case
    when p_failure_category = 'provider_not_sent_dns' then 'dns'
    when p_failure_category = 'provider_not_sent_refused' then 'connection_refused'
    when p_failure_category = 'provider_not_sent_connect_timeout' then 'connection_timeout'
    when p_failure_category like 'provider_not_sent_tls%' then 'tls'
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
$transport_stage$;

revoke all on function private.mia_transport_stage(text, text)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
grant execute on function private.mia_transport_stage(text, text) to mediaiq_evidence_owner;

comment on function private.approve_bounded_summary_experiment(uuid) is
  'Creates one open summary experiment for evidence owned by the session. A locked or completed experiment is not reused.';

comment on function private.approve_bounded_question_experiment(uuid) is
  'Creates one open Ask MIA experiment for the fixed question. A locked question experiment is not reopened.';

reset role;

revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
