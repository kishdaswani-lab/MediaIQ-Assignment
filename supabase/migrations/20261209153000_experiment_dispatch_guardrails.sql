-- Experiment dispatch guardrails.
-- This file does not insert an experiment, does not approve one, and does not
-- change historical evidence, requests, usage, or the USD 8 application ceiling.
-- Applying it requires a separate owner approval. Milestone 37 does not apply it
-- to the established assignment database.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;
grant trigger on table private.mia_usage to mediaiq_evidence_owner;

create table private.mia_experiment (
  id uuid primary key,
  owner_id uuid not null,
  evidence_id uuid not null,
  status text not null,
  max_dispatches integer not null,
  max_usd numeric not null,
  dispatch_count integer not null default 0,
  provider text not null,
  model text not null,
  endpoint text not null,
  stop_reason text,
  created_at timestamptz not null default pg_catalog.now(),
  constraint mia_experiment_status_check check (
    status in ('proposed', 'approved', 'active', 'completed', 'stopped', 'locked', 'expired')
  ),
  constraint mia_experiment_limits_check check (
    max_dispatches > 0
    and max_usd > 0
    and dispatch_count >= 0
    and dispatch_count <= max_dispatches
  ),
  constraint mia_experiment_adapter_check check (
    provider = 'openai'
    and model = 'gpt-6-luna'
    and endpoint = 'https://api.openai.com/v1/responses'
  ),
  constraint mia_experiment_stop_reason_check check (
    stop_reason is null
    or stop_reason in (
      'dispatch_limit',
      'spend_limit',
      'unknown_usage',
      'request_failed',
      'spend_above_reservation',
      'manual_stop'
    )
  )
);

create unique index mia_experiment_one_open
  on private.mia_experiment (owner_id, evidence_id)
  where status in ('approved', 'active');

create table private.mia_experiment_dispatch (
  experiment_id uuid not null references private.mia_experiment (id),
  request_id uuid primary key,
  owner_id uuid not null,
  reserved_usd numeric not null,
  consumed_at timestamptz not null default pg_catalog.now(),
  constraint mia_experiment_dispatch_reservation_check check (reserved_usd > 0)
);

comment on table private.mia_experiment is
  'Owner-approved live-validation experiment. No row is created by this migration.';

comment on table private.mia_experiment_dispatch is
  'One consumed provider dispatch slot. Rows are not deleted when a reservation is released.';

alter table private.mia_experiment enable row level security;
alter table private.mia_experiment force row level security;
alter table private.mia_experiment_dispatch enable row level security;
alter table private.mia_experiment_dispatch force row level security;

create policy mia_experiment_owner_all
  on private.mia_experiment
  for all
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()))
  with check (owner_id = (select private.current_session_owner()));

create policy mia_experiment_dispatch_owner_all
  on private.mia_experiment_dispatch
  for all
  to mediaiq_evidence_owner
  using (owner_id = (select private.current_session_owner()))
  with check (owner_id = (select private.current_session_owner()));

revoke all on table private.mia_experiment
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on table private.mia_experiment_dispatch
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;

create function private.stop_experiment_after_usage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dispatch_experiment uuid;
  reserved_usd numeric;
  experiment_status text;
  experiment_count integer;
  experiment_max integer;
begin
  select dispatch.experiment_id, dispatch.reserved_usd
    into dispatch_experiment, reserved_usd
  from private.mia_experiment_dispatch as dispatch
  where dispatch.request_id = new.accounting_ref
    and dispatch.owner_id = new.owner_id;

  if dispatch_experiment is null then
    return new;
  end if;

  select experiment.status, experiment.dispatch_count, experiment.max_dispatches
    into experiment_status, experiment_count, experiment_max
  from private.mia_experiment as experiment
  where experiment.id = dispatch_experiment
  for update;

  if experiment_status is null
    or experiment_status in ('stopped', 'locked', 'expired', 'completed', 'proposed') then
    return new;
  end if;

  if new.billing_status = 'unknown' and new.outcome is distinct from 'processing' then
    update private.mia_experiment as experiment
    set status = 'locked', stop_reason = 'unknown_usage'
    where experiment.id = dispatch_experiment;
    return new;
  end if;

  if new.actual_cost is not null and new.actual_cost > reserved_usd then
    update private.mia_experiment as experiment
    set status = 'stopped', stop_reason = 'spend_above_reservation'
    where experiment.id = dispatch_experiment;
    return new;
  end if;

  if new.outcome in ('failed', 'timed_out', 'reconciliation_required', 'refused')
    or new.billing_status = 'non_billable'
    or (new.outcome = 'completed' and (new.actual_cost is null or new.billing_status is distinct from 'reported')) then
    update private.mia_experiment as experiment
    set status = 'stopped', stop_reason = 'request_failed'
    where experiment.id = dispatch_experiment;
    return new;
  end if;

  if new.outcome = 'completed' and experiment_count >= experiment_max then
    update private.mia_experiment as experiment
    set status = 'completed', stop_reason = 'dispatch_limit'
    where experiment.id = dispatch_experiment;
  end if;

  return new;
end;
$$;

create trigger mia_usage_stop_experiment
  after update on private.mia_usage
  for each row
  when (
    old.outcome is distinct from new.outcome
    or old.billing_status is distinct from new.billing_status
    or old.actual_cost is distinct from new.actual_cost
  )
  execute function private.stop_experiment_after_usage();

create function private.authorize_experiment_dispatch(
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
as $$
declare
  request_owner uuid;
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

  select request.owner_id, request.evidence_id, request.state
    into request_owner, request_evidence, current_state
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
    and experiment_row.evidence_id = request_evidence;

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
    and experiment_row.status in ('approved', 'active');

  if experiment.provider is distinct from 'openai'
    or experiment.model is distinct from 'gpt-6-luna'
    or experiment.endpoint is distinct from 'https://api.openai.com/v1/responses' then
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
$$;

create function public.authorize_experiment_dispatch(p_request_id uuid)
returns table (
  authorized boolean,
  provider text,
  model text,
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
  select decision.authorized, decision.provider, decision.model, decision.result_code
  from private.authorize_experiment_dispatch(session_owner, p_request_id) as decision;
end;
$$;

comment on function private.authorize_experiment_dispatch(uuid, uuid) is
  'Consumes one experiment dispatch slot and the existing reservation in the same transaction. A false result does not call the provider.';

comment on function public.authorize_experiment_dispatch(uuid) is
  'Session-owner wrapper. Result codes are for the server. They are not evidence answers.';

revoke all on function private.authorize_experiment_dispatch(uuid, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function private.stop_experiment_after_usage()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.authorize_experiment_dispatch(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;

grant execute on function public.authorize_experiment_dispatch(uuid) to authenticated;

revoke all on function public.claim_mia_dispatch(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;

alter table private.mia_experiment owner to mediaiq_evidence_owner;
alter table private.mia_experiment_dispatch owner to mediaiq_evidence_owner;
alter function private.stop_experiment_after_usage() owner to mediaiq_evidence_owner;
alter function private.authorize_experiment_dispatch(uuid, uuid) owner to mediaiq_evidence_owner;
alter function public.authorize_experiment_dispatch(uuid) owner to mediaiq_evidence_owner;

revoke trigger on table private.mia_usage from mediaiq_evidence_owner;
reset role;
revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
