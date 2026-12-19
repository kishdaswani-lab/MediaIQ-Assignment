-- Owner approval for one bounded summary experiment on evidence the session owns.
-- The caller chooses the evidence id. The caller cannot choose the provider,
-- model, endpoint, dispatch count, or USD cap. This file does not insert a row.
-- It does not alter the stopped Harbor experiment.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

create function private.approve_bounded_summary_experiment(p_evidence_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_bounded_summary$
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
  order by experiment_row.created_at
  limit 1;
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
    endpoint
  ) values (
    pg_catalog.gen_random_uuid(),
    session_owner,
    p_evidence_id,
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
end;
$approve_bounded_summary$;

create function public.approve_bounded_summary_experiment(p_evidence_id uuid)
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_bounded_summary_public$
begin
  if (select private.current_session_owner()) is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select decision.result_code, decision.experiment_id, decision.status, decision.dispatch_count
  from private.approve_bounded_summary_experiment(p_evidence_id) as decision;
end;
$approve_bounded_summary_public$;

comment on function private.approve_bounded_summary_experiment(uuid) is
  'Creates one one-dispatch USD 0.00055 summary experiment for evidence owned by the session. It does not contact a provider.';

comment on function public.approve_bounded_summary_experiment(uuid) is
  'Session wrapper for one bounded summary experiment. The caller cannot select the limits.';

revoke all on function private.approve_bounded_summary_experiment(uuid)
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.approve_bounded_summary_experiment(uuid)
  from public, anon, service_role, mediaiq_evidence_writer;

grant execute on function public.approve_bounded_summary_experiment(uuid) to authenticated;

alter function private.approve_bounded_summary_experiment(uuid) owner to mediaiq_evidence_owner;
alter function public.approve_bounded_summary_experiment(uuid) owner to mediaiq_evidence_owner;

reset role;
revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
