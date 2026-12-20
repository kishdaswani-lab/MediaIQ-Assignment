-- Retire one stale approved question experiment whose request was refused
-- before provider dispatch. This file does not delete history, does not
-- change provider approval, pricing, budget ceilings, or reservations, and
-- does not create a replacement experiment.
-- Applying this file does not call a provider.

do $locate_owner$
declare
  v_experiment_id constant uuid := '0dffe0ab-4b9e-4048-98fb-a1c5878c2d8c'::uuid;
  v_evidence_id constant uuid := '501ee0b6-ce73-44ef-938b-7e1c30581e74'::uuid;
  found_owner uuid;
  found_evidence uuid;
begin
  select experiment.owner_id, experiment.evidence_id
    into found_owner, found_evidence
  from private.mia_experiment as experiment
  where experiment.id = v_experiment_id;

  if found_owner is null then
    raise exception 'stale question experiment % was not found', v_experiment_id
      using errcode = 'P0001';
  end if;
  if found_evidence is distinct from v_evidence_id then
    raise exception 'stale question experiment % does not belong to evidence %', v_experiment_id, v_evidence_id
      using errcode = 'P0001';
  end if;

  perform pg_catalog.set_config('mediaiq.retire_question_owner', found_owner::text, true);
end
$locate_owner$;

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

do $retire_stale_question$
declare
  v_experiment_id constant uuid := '0dffe0ab-4b9e-4048-98fb-a1c5878c2d8c'::uuid;
  v_evidence_id constant uuid := '501ee0b6-ce73-44ef-938b-7e1c30581e74'::uuid;
  v_request_id constant uuid := '34a0da51-bb6f-4a9a-91e6-93033b6d5592'::uuid;
  expected_question constant text := 'which channel delivered more conversions?';
  v_expected_owner_id uuid := nullif(pg_catalog.current_setting('mediaiq.retire_question_owner', true), '')::uuid;
  experiment private.mia_experiment%rowtype;
  stored_request private.mia_request%rowtype;
  evidence_owner uuid;
  dispatch_rows integer;
  usage_rows integer;
  updated_count integer;
  already_retired boolean := false;
begin
  if v_expected_owner_id is null then
    raise exception 'stale question experiment owner was not resolved'
      using errcode = 'P0001';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', v_expected_owner_id::text, true);
  perform pg_catalog.set_config('mediaiq.evidence_owner_id', v_expected_owner_id::text, true);
  if (select private.current_session_owner()) is distinct from v_expected_owner_id
    or nullif(pg_catalog.current_setting('mediaiq.evidence_owner_id', true), '')::uuid is distinct from v_expected_owner_id then
    raise exception 'stale question experiment session owner does not match the evidence owner'
      using errcode = '42501';
  end if;

  select evidence.owner_id
    into evidence_owner
  from private.campaign_evidence as evidence
  where evidence.id = v_evidence_id
  for update;
  if evidence_owner is null then
    raise exception 'evidence % was not found', v_evidence_id
      using errcode = 'P0001';
  end if;

  select experiment_row.*
    into experiment
  from private.mia_experiment as experiment_row
  where experiment_row.id = v_experiment_id
  for update;
  if not found then
    raise exception 'stale question experiment % was not visible to the evidence owner', v_experiment_id
      using errcode = 'P0001';
  end if;

  select request_row.*
    into stored_request
  from private.mia_request as request_row
  where request_row.id = v_request_id
  for update;
  if not found then
    raise exception 'associated request % was not found', v_request_id
      using errcode = 'P0001';
  end if;

  if experiment.evidence_id is distinct from v_evidence_id then
    raise exception 'stale question experiment % does not belong to evidence %', v_experiment_id, v_evidence_id
      using errcode = 'P0001';
  end if;
  if experiment.purpose is distinct from 'question' then
    raise exception 'stale question experiment % purpose is %, not question', v_experiment_id, experiment.purpose
      using errcode = 'P0001';
  end if;
  if experiment.owner_id is distinct from evidence_owner
    or experiment.owner_id is distinct from v_expected_owner_id then
    raise exception 'stale question experiment % owner does not match the evidence owner', v_experiment_id
      using errcode = 'P0001';
  end if;
  if experiment.max_dispatches is distinct from 1
    or experiment.dispatch_count is distinct from 0 then
    raise exception 'stale question experiment % dispatch counts are not 0 of 1', v_experiment_id
      using errcode = 'P0001';
  end if;
  if experiment.max_usd is distinct from 0.00055 then
    raise exception 'stale question experiment % USD allowance is not 0.00055', v_experiment_id
      using errcode = 'P0001';
  end if;
  if experiment.provider is distinct from 'openai'
    or experiment.model is distinct from 'gpt-6-luna'
    or experiment.endpoint is distinct from 'https://api.openai.com/v1/responses' then
    raise exception 'stale question experiment % does not match the approved OpenAI adapter', v_experiment_id
      using errcode = 'P0001';
  end if;
  if experiment.approved_request_id is distinct from v_request_id then
    raise exception 'stale question experiment % is not bound to request %', v_experiment_id, v_request_id
      using errcode = 'P0001';
  end if;
  if experiment.permitted_question is distinct from expected_question then
    raise exception 'stale question experiment % permitted question does not match the refused request', v_experiment_id
      using errcode = 'P0001';
  end if;

  if stored_request.evidence_id is distinct from v_evidence_id
    or stored_request.owner_id is distinct from evidence_owner then
    raise exception 'associated request % does not belong to evidence % and its owner', v_request_id, v_evidence_id
      using errcode = 'P0001';
  end if;
  if stored_request.request_type is distinct from 'evidence_question' then
    raise exception 'associated request % is not an evidence_question', v_request_id
      using errcode = 'P0001';
  end if;
  if stored_request.state is distinct from 'refused'
    or stored_request.attempt_open is distinct from false then
    raise exception 'associated request % is not a closed refused attempt', v_request_id
      using errcode = 'P0001';
  end if;
  if stored_request.question_text is distinct from expected_question then
    raise exception 'associated request % question text does not match the approved conversion comparison', v_request_id
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into dispatch_rows
  from private.mia_experiment_dispatch as dispatch
  where dispatch.experiment_id = v_experiment_id
     or dispatch.request_id = v_request_id;
  if dispatch_rows is distinct from 0 then
    raise exception 'stale question experiment % or request % already has a dispatch record', v_experiment_id, v_request_id
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into usage_rows
  from private.mia_usage as usage
  where usage.accounting_ref = v_request_id;
  if usage_rows is distinct from 0 then
    raise exception 'associated request % already has a usage record', v_request_id
      using errcode = 'P0001';
  end if;

  if experiment.status = 'stopped' and experiment.stop_reason = 'manual_stop' then
    already_retired := true;
  elsif experiment.status is distinct from 'approved' then
    raise exception 'stale question experiment % status is %, not approved', v_experiment_id, experiment.status
      using errcode = 'P0001';
  elsif experiment.stop_reason is not null then
    raise exception 'stale question experiment % already has stop reason %', v_experiment_id, experiment.stop_reason
      using errcode = 'P0001';
  end if;

  if already_retired then
    perform pg_catalog.set_config('request.jwt.claim.sub', '', true);
    perform pg_catalog.set_config('mediaiq.evidence_owner_id', '', true);
    perform pg_catalog.set_config('mediaiq.retire_question_owner', '', true);
    return;
  end if;

  update private.mia_experiment as experiment_row
  set
    status = 'stopped',
    stop_reason = 'manual_stop'
  where experiment_row.id = v_experiment_id
    and experiment_row.evidence_id = v_evidence_id
    and experiment_row.owner_id = v_expected_owner_id
    and experiment_row.purpose = 'question'
    and experiment_row.status = 'approved'
    and experiment_row.dispatch_count = 0
    and experiment_row.max_dispatches = 1
    and experiment_row.max_usd = 0.00055
    and experiment_row.approved_request_id = v_request_id
    and experiment_row.stop_reason is null;
  get diagnostics updated_count = row_count;
  if updated_count is distinct from 1 then
    raise exception 'stale question experiment % was not retired', v_experiment_id
      using errcode = 'P0001';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', '', true);
  perform pg_catalog.set_config('mediaiq.evidence_owner_id', '', true);
  perform pg_catalog.set_config('mediaiq.retire_question_owner', '', true);
end
$retire_stale_question$;

reset role;
revoke set option for mediaiq_evidence_owner from current_user;
