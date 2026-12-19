-- Owner approval for one bounded question experiment on evidence the session owns.
-- The permitted question is fixed in this function. The caller cannot choose
-- the provider, model, endpoint, dispatch count, USD cap, or question.
-- This file does not insert a row. It does not alter a completed or stopped experiment.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

alter table private.mia_experiment
  add column permitted_question text;

alter table private.mia_experiment
  add constraint mia_experiment_permitted_question_check
  check (
    permitted_question is null
    or permitted_question = 'Which platform is delivering more clicks?'
  );

create function private.approve_bounded_question_experiment(p_evidence_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_bounded_question$
declare
  session_owner uuid := (select private.current_session_owner());
  historical_evidence constant uuid := '287359bb-62c6-445b-af8b-4e0c0e6e9301'::uuid;
  permitted constant text := 'Which platform is delivering more clicks?';
  evidence_owner uuid;
  existing_experiment private.mia_experiment;
  created_experiment uuid;
  prepared_evidence constant uuid := 'd95a1de7-308d-41cc-a64d-be4de6532622'::uuid;
  prepared_experiment constant uuid := 'c43a0001-43a1-443a-83a1-c43a000143a1'::uuid;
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

  if exists (
    select 1
    from private.mia_experiment as experiment_row
    where experiment_row.evidence_id = p_evidence_id
      and experiment_row.status in ('stopped', 'locked')
  ) then
    return query select 'invalid_experiment'::text, null::uuid, null::text, null::integer;
    return;
  end if;

  select experiment_row.*
    into existing_experiment
  from private.mia_experiment as experiment_row
  where experiment_row.evidence_id = p_evidence_id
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
      or existing_experiment.permitted_question is distinct from permitted then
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
    when p_evidence_id = prepared_evidence then prepared_experiment
    else pg_catalog.gen_random_uuid()
  end;

  insert into private.mia_experiment (
    id,
    owner_id,
    evidence_id,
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
end;
$approve_bounded_question$;

create function public.approve_bounded_question_experiment(p_evidence_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_bounded_question_public$
begin
  if (select private.current_session_owner()) is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select decision.result_code, decision.experiment_id, decision.status, decision.dispatch_count
  from private.approve_bounded_question_experiment(p_evidence_id) as decision;
end;
$approve_bounded_question_public$;

create function private.enforce_permitted_question()
returns trigger
language plpgsql
security definer
set search_path = ''
as $enforce_permitted_question$
declare
  permitted text;
  asked text;
begin
  select experiment.permitted_question
    into permitted
  from private.mia_experiment as experiment
  where experiment.id = new.experiment_id;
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

create trigger mia_dispatch_permitted_question
  before insert on private.mia_experiment_dispatch
  for each row
  execute function private.enforce_permitted_question();

comment on function private.approve_bounded_question_experiment(uuid) is
  'Creates one one-dispatch USD 0.00055 experiment for the fixed clicks comparison. It does not contact a provider or change another experiment.';

comment on function public.approve_bounded_question_experiment(uuid) is
  'Session wrapper for one bounded clicks-comparison experiment. The caller cannot select the question or the limits.';

revoke all on function private.approve_bounded_question_experiment(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.approve_bounded_question_experiment(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;
revoke all on function private.enforce_permitted_question()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;

grant execute on function public.approve_bounded_question_experiment(uuid) to authenticated;

alter function private.approve_bounded_question_experiment(uuid) owner to mediaiq_evidence_owner;
alter function public.approve_bounded_question_experiment(uuid) owner to mediaiq_evidence_owner;
alter function private.enforce_permitted_question() owner to mediaiq_evidence_owner;

reset role;
revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
