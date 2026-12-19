-- Owner-scoped approval for the one Milestone 39 Harbor experiment.
-- This file does not insert a row. The signed-in application calls
-- public.approve_harbor_experiment() after the migration is applied.
-- The caller cannot choose the owner, evidence, provider, model, endpoint,
-- dispatch limit, or USD cap.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

create function private.approve_harbor_experiment()
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_harbor$
declare
  session_owner uuid := (select private.current_session_owner());
  harbor_owner constant uuid := '3adf254b-abf2-4ec6-a5da-2dd512d6d19c'::uuid;
  harbor_evidence constant uuid := '287359bb-62c6-445b-af8b-4e0c0e6e9301'::uuid;
  approved_experiment constant uuid := 'a39e0001-39e0-49e0-89e0-000000000039'::uuid;
  evidence_owner uuid;
  existing_experiment private.mia_experiment;
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  if session_owner is distinct from harbor_owner then
    return query select 'owner_mismatch'::text, null::uuid, null::text, null::integer;
    return;
  end if;

  select evidence.owner_id
    into evidence_owner
  from private.campaign_evidence as evidence
  where evidence.id = harbor_evidence;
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
  where experiment_row.id = approved_experiment;
  if found then
    if existing_experiment.owner_id is distinct from harbor_owner
      or existing_experiment.evidence_id is distinct from harbor_evidence
      or existing_experiment.max_dispatches is distinct from 3
      or existing_experiment.max_usd is distinct from 0.01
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

  if exists (
    select 1
    from private.mia_experiment as experiment_row
    where experiment_row.owner_id = harbor_owner
      and experiment_row.evidence_id = harbor_evidence
      and experiment_row.status in ('approved', 'active')
  ) then
    return query select 'already_approved'::text, null::uuid, null::text, null::integer;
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
    approved_experiment,
    harbor_owner,
    harbor_evidence,
    'approved',
    3,
    0.01,
    0,
    'openai',
    'gpt-6-luna',
    'https://api.openai.com/v1/responses'
  );

  return query select 'approved'::text, approved_experiment, 'approved'::text, 0;
end;
$approve_harbor$;

create function public.approve_harbor_experiment()
returns table (
  result_code text,
  experiment_id uuid,
  status text,
  dispatch_count integer
)
language plpgsql
security definer
set search_path = ''
as $approve_harbor_public$
begin
  if (select private.current_session_owner()) is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select decision.result_code, decision.experiment_id, decision.status, decision.dispatch_count
  from private.approve_harbor_experiment() as decision;
end;
$approve_harbor_public$;

comment on function private.approve_harbor_experiment() is
  'Creates the one approved Harbor experiment for the session owner. It does not contact a provider.';

comment on function public.approve_harbor_experiment() is
  'Session wrapper for the approved Harbor experiment. It accepts no caller-selected limits.';

revoke all on function private.approve_harbor_experiment()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer;
revoke all on function public.approve_harbor_experiment()
  from public, anon, service_role, mediaiq_evidence_writer;

grant execute on function public.approve_harbor_experiment() to authenticated;

alter function private.approve_harbor_experiment() owner to mediaiq_evidence_owner;
alter function public.approve_harbor_experiment() owner to mediaiq_evidence_owner;

reset role;
revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
