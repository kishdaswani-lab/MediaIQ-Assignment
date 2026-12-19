-- Request-scoped Ask MIA approval.
-- The approved question is copied from the stored request. The caller cannot supply it.
-- One approval authorizes one dispatch of that request only, at USD 0.00055.
-- Completed Summary and question experiments are not updated.
-- Applying this file does not call a provider.
-- Schema CREATE is granted for this migration and revoked after the role reset.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

alter table private.mia_experiment
  add column approved_request_id uuid;

comment on column private.mia_experiment.approved_request_id is
  'The one evidence question this experiment may dispatch. Null keeps an earlier experiment on its original permitted question.';

alter table private.mia_experiment
  drop constraint mia_experiment_permitted_question_check;

alter table private.mia_experiment
  add constraint mia_experiment_permitted_question_check
  check (
    (
      approved_request_id is null
      and (
        permitted_question is null
        or permitted_question = 'Which platform is delivering more clicks?'
      )
    )
    or (
      approved_request_id is not null
      and purpose = 'question'
      and permitted_question is not null
      and char_length(permitted_question) between 12 and 4000
    )
  );

create unique index mia_experiment_one_approved_request
  on private.mia_experiment (approved_request_id)
  where approved_request_id is not null;

create or replace function private.enforce_permitted_question()
returns trigger
language plpgsql
security definer
set search_path = ''
as $enforce_permitted_question$
declare
  permitted text;
  approved_request uuid;
  asked text;
begin
  select experiment.permitted_question, experiment.approved_request_id
    into permitted, approved_request
  from private.mia_experiment as experiment
  where experiment.id = new.experiment_id;
  if approved_request is not null and approved_request is distinct from new.request_id then
    raise exception 'question_not_approved' using errcode = '42501';
  end if;
  if permitted is null then
    return new;
  end if;
  select request.question_text
    into asked
  from private.mia_request as request
  where request.id = new.request_id;
  if asked is distinct from permitted then
    raise exception 'question_not_approved' using errcode = '42501';
  end if;
  return new;
end;
$enforce_permitted_question$;

create function private.approve_question_request(p_request_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer,
  question_text text
)
language plpgsql
security definer
set search_path = ''
as $approve_question_request$
declare
  session_owner uuid := (select private.current_session_owner());
  historical_evidence constant uuid := '287359bb-62c6-445b-af8b-4e0c0e6e9301'::uuid;
  stored private.mia_request;
  evidence_owner uuid;
  existing_experiment private.mia_experiment;
  other_open private.mia_experiment;
  created_experiment uuid;
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  if p_request_id is null then
    return query select 'not_found'::text, null::uuid, null::text, null::integer, null::text;
    return;
  end if;

  select request_row.*
    into stored
  from private.mia_request as request_row
  where request_row.id = p_request_id
  for update;
  if not found then
    return query select 'not_found'::text, null::uuid, null::text, null::integer, null::text;
    return;
  end if;
  if stored.owner_id is distinct from session_owner then
    return query select 'owner_mismatch'::text, null::uuid, null::text, null::integer, null::text;
    return;
  end if;
  if stored.evidence_id = historical_evidence then
    return query select 'historical_evidence'::text, null::uuid, null::text, null::integer, null::text;
    return;
  end if;

  select evidence.owner_id
    into evidence_owner
  from private.campaign_evidence as evidence
  where evidence.id = stored.evidence_id
  for update;
  if evidence_owner is null or evidence_owner is distinct from session_owner then
    return query select 'owner_mismatch'::text, null::uuid, null::text, null::integer, null::text;
    return;
  end if;
  if stored.request_type is distinct from 'evidence_question'
    or stored.state is distinct from 'validating'
    or stored.question_text is null
    or char_length(stored.question_text) < 12
    or char_length(stored.question_text) > 4000 then
    return query select 'not_eligible'::text, null::uuid, null::text, null::integer, stored.question_text;
    return;
  end if;
  if exists (
    select 1
    from private.mia_experiment_dispatch as dispatch
    where dispatch.request_id = stored.id
  ) or exists (
    select 1
    from private.mia_usage as usage
    where usage.accounting_ref = stored.id
  ) then
    return query select 'consumed'::text, null::uuid, null::text, null::integer, stored.question_text;
    return;
  end if;

  select experiment_row.*
    into existing_experiment
  from private.mia_experiment as experiment_row
  where experiment_row.approved_request_id = stored.id
  for update;
  if found then
    if existing_experiment.permitted_question is distinct from stored.question_text
      or existing_experiment.owner_id is distinct from session_owner
      or existing_experiment.evidence_id is distinct from stored.evidence_id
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
        existing_experiment.dispatch_count,
        stored.question_text;
      return;
    end if;
    if existing_experiment.status in ('approved', 'active') and existing_experiment.dispatch_count = 0 then
      return query
      select
        'already_approved'::text,
        existing_experiment.id,
        existing_experiment.status,
        existing_experiment.dispatch_count,
        stored.question_text;
      return;
    end if;
    return query
    select
      'consumed'::text,
      existing_experiment.id,
      existing_experiment.status,
      existing_experiment.dispatch_count,
      stored.question_text;
    return;
  end if;

  select experiment_row.*
    into other_open
  from private.mia_experiment as experiment_row
  where experiment_row.owner_id = session_owner
    and experiment_row.evidence_id = stored.evidence_id
    and experiment_row.purpose = 'question'
    and experiment_row.status in ('approved', 'active')
  for update;
  if found then
    return query
    select
      'approval_in_use'::text,
      other_open.id,
      other_open.status,
      other_open.dispatch_count,
      other_open.permitted_question;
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
    endpoint,
    permitted_question,
    approved_request_id
  ) values (
    pg_catalog.gen_random_uuid(),
    session_owner,
    stored.evidence_id,
    'question',
    'approved',
    1,
    0.00055,
    0,
    'openai',
    'gpt-6-luna',
    'https://api.openai.com/v1/responses',
    stored.question_text,
    stored.id
  )
  returning id into created_experiment;

  return query
  select 'approved'::text, created_experiment, 'approved'::text, 0, stored.question_text;
exception
  when unique_violation then
    select experiment_row.*
      into existing_experiment
    from private.mia_experiment as experiment_row
    where experiment_row.approved_request_id = stored.id
       or (
         experiment_row.owner_id = session_owner
         and experiment_row.evidence_id = stored.evidence_id
         and experiment_row.purpose = 'question'
         and experiment_row.status in ('approved', 'active')
       )
    limit 1;
    if not found then
      raise;
    end if;
    return query
    select
      case
        when existing_experiment.approved_request_id = stored.id then 'already_approved'
        else 'approval_in_use'
      end,
      existing_experiment.id,
      existing_experiment.status,
      existing_experiment.dispatch_count,
      stored.question_text;
end;
$approve_question_request$;

create function public.approve_question_request(p_request_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer,
  question_text text
)
language plpgsql
security definer
set search_path = ''
as $approve_question_request_public$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select decision.result_code, decision.experiment_id, decision.status, decision.dispatch_count, decision.question_text
  from private.approve_question_request(p_request_id) as decision;
end;
$approve_question_request_public$;

create function private.read_owned_question_request(
  p_owner_id uuid,
  p_evidence_id uuid,
  p_request_id uuid
)
returns table (
  request_id uuid,
  evidence_id uuid,
  question_text text,
  state text
)
language sql
stable
security definer
set search_path = ''
as $read_owned_question$
  select request.id, request.evidence_id, request.question_text, request.state
  from private.mia_request as request
  join private.campaign_evidence as evidence
    on evidence.id = request.evidence_id
   and evidence.owner_id = request.owner_id
  where request.id = p_request_id
    and request.evidence_id = p_evidence_id
    and request.owner_id = p_owner_id
    and request.request_type = 'evidence_question';
$read_owned_question$;

create function public.read_owned_question_request(
  p_evidence_id uuid,
  p_request_id uuid
)
returns table (
  request_id uuid,
  evidence_id uuid,
  question_text text,
  state text
)
language plpgsql
stable
security definer
set search_path = ''
as $read_owned_question_public$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select stored.request_id, stored.evidence_id, stored.question_text, stored.state
  from private.read_owned_question_request(session_owner, p_evidence_id, p_request_id) as stored;
end;
$read_owned_question_public$;

create function private.read_latest_question_attempt(
  p_owner_id uuid,
  p_evidence_id uuid
)
returns table (
  request_id uuid,
  question_text text,
  state text,
  provider_request_id text,
  input_tokens integer,
  output_tokens integer,
  actual_cost text,
  dispatch_count integer,
  max_dispatches integer,
  max_usd text,
  experiment_status text
)
language sql
stable
security definer
set search_path = ''
as $read_latest_question$
  select
    request.id,
    request.question_text,
    request.state,
    usage.provider_request_id,
    usage.input_tokens,
    usage.output_tokens,
    usage.actual_cost::text,
    experiment.dispatch_count,
    experiment.max_dispatches,
    experiment.max_usd::text,
    experiment.status
  from private.mia_request as request
  join private.campaign_evidence as evidence
    on evidence.id = request.evidence_id
   and evidence.owner_id = request.owner_id
  left join private.mia_usage as usage
    on usage.accounting_ref = request.id
   and usage.owner_id = request.owner_id
   and usage.attempt_number = 1
  left join private.mia_experiment_dispatch as dispatch
    on dispatch.request_id = request.id
   and dispatch.owner_id = request.owner_id
  left join private.mia_experiment as experiment
    on experiment.id = dispatch.experiment_id
  where request.owner_id = p_owner_id
    and request.evidence_id = p_evidence_id
    and evidence.owner_id = p_owner_id
    and request.request_type = 'evidence_question'
  order by request.created_at desc
  limit 1;
$read_latest_question$;

create function public.read_latest_question_attempt(p_evidence_id uuid)
returns table (
  request_id uuid,
  question_text text,
  state text,
  provider_request_id text,
  input_tokens integer,
  output_tokens integer,
  actual_cost text,
  dispatch_count integer,
  max_dispatches integer,
  max_usd text,
  experiment_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $read_latest_question_public$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select
    attempt.request_id,
    attempt.question_text,
    attempt.state,
    attempt.provider_request_id,
    attempt.input_tokens,
    attempt.output_tokens,
    attempt.actual_cost,
    attempt.dispatch_count,
    attempt.max_dispatches,
    attempt.max_usd,
    attempt.experiment_status
  from private.read_latest_question_attempt(session_owner, p_evidence_id) as attempt;
end;
$read_latest_question_public$;

comment on function private.approve_question_request(uuid) is
  'Approves the stored question on one validating request. One dispatch, USD 0.00055, and no provider call.';

comment on function public.approve_question_request(uuid) is
  'Session wrapper. The approved question is the stored request text, not a caller argument.';

revoke all on function private.approve_question_request(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.approve_question_request(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function private.read_owned_question_request(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.read_owned_question_request(uuid, uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function private.read_latest_question_attempt(uuid, uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.read_latest_question_attempt(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;

grant execute on function public.approve_question_request(uuid) to authenticated;
grant execute on function public.read_owned_question_request(uuid, uuid) to authenticated;
grant execute on function public.read_latest_question_attempt(uuid) to authenticated;

alter function private.approve_question_request(uuid) owner to mediaiq_evidence_owner;
alter function public.approve_question_request(uuid) owner to mediaiq_evidence_owner;
alter function private.read_owned_question_request(uuid, uuid, uuid) owner to mediaiq_evidence_owner;
alter function public.read_owned_question_request(uuid, uuid) owner to mediaiq_evidence_owner;
alter function private.read_latest_question_attempt(uuid, uuid) owner to mediaiq_evidence_owner;
alter function public.read_latest_question_attempt(uuid) owner to mediaiq_evidence_owner;

reset role;

revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;

-- Rollback, not executed:
-- Drop the public and private approval and read functions.
-- Drop mia_experiment_one_approved_request.
-- Restore mia_experiment_permitted_question_check to null or the original fixed question,
-- but only when every approved_request_id is null.
-- Drop column approved_request_id.
-- Restore private.enforce_permitted_question from 20261210143000_approve_bounded_question_experiment.sql.
-- Do not delete historical request, usage, experiment, or dispatch rows.
