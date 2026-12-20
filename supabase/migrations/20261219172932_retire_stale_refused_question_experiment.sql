-- Retire one stale approved question experiment whose request was refused
-- before provider dispatch. This file does not delete history, does not
-- change provider approval, pricing, budget ceilings, or reservations, and
-- does not create a replacement experiment.
-- Applying this file does not call a provider.

do $locate_owner$
declare
  v_experiment_id constant uuid := '2a69e7fc-3346-4292-811a-f31c5852cfbe'::uuid;
  v_evidence_id constant uuid := 'd6ad7434-141f-44ca-824c-7869c8a57de4'::uuid;
  v_expected_owner_id constant uuid := '831a1842-7d9a-4a84-adcf-4768a1c54bfc'::uuid;
  v_found_owner uuid;
  v_found_evidence uuid;
begin
  select experiment.owner_id, experiment.evidence_id
    into v_found_owner, v_found_evidence
  from private.mia_experiment as experiment
  where experiment.id = v_experiment_id;

  if v_found_owner is null then
    raise exception 'stale question experiment % was not found', v_experiment_id
      using errcode = 'P0001';
  end if;
  if v_found_evidence is distinct from v_evidence_id then
    raise exception 'stale question experiment % does not belong to evidence %', v_experiment_id, v_evidence_id
      using errcode = 'P0001';
  end if;
  if v_found_owner is distinct from v_expected_owner_id then
    raise exception 'stale question experiment % owner does not match the expected evidence owner', v_experiment_id
      using errcode = 'P0001';
  end if;

  perform pg_catalog.set_config('mediaiq.retire_question_owner', v_expected_owner_id::text, true);
end
$locate_owner$;

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

do $retire_stale_question$
declare
  v_experiment_id constant uuid := '2a69e7fc-3346-4292-811a-f31c5852cfbe'::uuid;
  v_evidence_id constant uuid := 'd6ad7434-141f-44ca-824c-7869c8a57de4'::uuid;
  v_request_id constant uuid := '997baa73-3444-4af6-ac5d-2bf61c4da4b8'::uuid;
  v_expected_owner_id constant uuid := '831a1842-7d9a-4a84-adcf-4768a1c54bfc'::uuid;
  v_expected_question constant text := 'which channel has delivered most clicks?';
  v_session_owner_id uuid := nullif(pg_catalog.current_setting('mediaiq.retire_question_owner', true), '')::uuid;
  v_experiment private.mia_experiment%rowtype;
  v_stored_request private.mia_request%rowtype;
  v_evidence_owner uuid;
  v_dispatch_rows integer;
  v_usage_rows integer;
  v_processing_rows integer;
  v_open_question_rows integer;
  v_updated_count integer;
  v_already_retired boolean := false;
begin
  if v_session_owner_id is null then
    raise exception 'stale question experiment owner was not resolved'
      using errcode = 'P0001';
  end if;
  if v_session_owner_id is distinct from v_expected_owner_id then
    raise exception 'stale question experiment session owner does not match the expected evidence owner'
      using errcode = '42501';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', v_expected_owner_id::text, true);
  perform pg_catalog.set_config('mediaiq.evidence_owner_id', v_expected_owner_id::text, true);
  if (select private.current_session_owner()) is distinct from v_expected_owner_id
    or nullif(pg_catalog.current_setting('mediaiq.evidence_owner_id', true), '')::uuid is distinct from v_expected_owner_id then
    raise exception 'stale question experiment session owner does not match the evidence owner'
      using errcode = '42501';
  end if;

  select evidence.owner_id
    into v_evidence_owner
  from private.campaign_evidence as evidence
  where evidence.id = v_evidence_id
  for update;
  if v_evidence_owner is null then
    raise exception 'evidence % was not found', v_evidence_id
      using errcode = 'P0001';
  end if;
  if v_evidence_owner is distinct from v_expected_owner_id then
    raise exception 'evidence % owner does not match the expected evidence owner', v_evidence_id
      using errcode = 'P0001';
  end if;

  select experiment_row.*
    into v_experiment
  from private.mia_experiment as experiment_row
  where experiment_row.id = v_experiment_id
  for update;
  if not found then
    raise exception 'stale question experiment % was not visible to the evidence owner', v_experiment_id
      using errcode = 'P0001';
  end if;

  select request_row.*
    into v_stored_request
  from private.mia_request as request_row
  where request_row.id = v_request_id
  for update;
  if not found then
    raise exception 'associated request % was not found', v_request_id
      using errcode = 'P0001';
  end if;

  if v_experiment.evidence_id is distinct from v_evidence_id then
    raise exception 'stale question experiment % does not belong to evidence %', v_experiment_id, v_evidence_id
      using errcode = 'P0001';
  end if;
  if v_experiment.purpose is distinct from 'question' then
    raise exception 'stale question experiment % purpose is %, not question', v_experiment_id, v_experiment.purpose
      using errcode = 'P0001';
  end if;
  if v_experiment.owner_id is distinct from v_evidence_owner
    or v_experiment.owner_id is distinct from v_expected_owner_id then
    raise exception 'stale question experiment % owner does not match the evidence owner', v_experiment_id
      using errcode = 'P0001';
  end if;
  if v_experiment.max_dispatches is distinct from 1
    or v_experiment.dispatch_count is distinct from 0 then
    raise exception 'stale question experiment % dispatch counts are not 0 of 1', v_experiment_id
      using errcode = 'P0001';
  end if;
  if v_experiment.max_usd is distinct from 0.00055 then
    raise exception 'stale question experiment % USD allowance is not 0.00055', v_experiment_id
      using errcode = 'P0001';
  end if;
  if v_experiment.provider is distinct from 'openai'
    or v_experiment.model is distinct from 'gpt-6-luna'
    or v_experiment.endpoint is distinct from 'https://api.openai.com/v1/responses' then
    raise exception 'stale question experiment % does not match the approved OpenAI adapter', v_experiment_id
      using errcode = 'P0001';
  end if;
  if v_experiment.approved_request_id is distinct from v_request_id then
    raise exception 'stale question experiment % is not bound to request %', v_experiment_id, v_request_id
      using errcode = 'P0001';
  end if;
  if v_experiment.permitted_question is distinct from v_expected_question then
    raise exception 'stale question experiment % permitted question does not match the refused request', v_experiment_id
      using errcode = 'P0001';
  end if;

  if v_stored_request.evidence_id is distinct from v_evidence_id
    or v_stored_request.owner_id is distinct from v_evidence_owner
    or v_stored_request.owner_id is distinct from v_expected_owner_id then
    raise exception 'associated request % does not belong to evidence % and its owner', v_request_id, v_evidence_id
      using errcode = 'P0001';
  end if;
  if v_stored_request.request_type is distinct from 'evidence_question' then
    raise exception 'associated request % is not an evidence_question', v_request_id
      using errcode = 'P0001';
  end if;
  if v_stored_request.state is distinct from 'refused'
    or v_stored_request.attempt_open is distinct from false then
    raise exception 'associated request % is not a closed refused attempt', v_request_id
      using errcode = 'P0001';
  end if;
  if v_stored_request.question_text is distinct from v_expected_question then
    raise exception 'associated request % question text does not match the refused clicks question', v_request_id
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into v_dispatch_rows
  from private.mia_experiment_dispatch as dispatch
  where dispatch.experiment_id = v_experiment_id
     or dispatch.request_id = v_request_id;
  if v_dispatch_rows is distinct from 0 then
    raise exception 'stale question experiment % or request % already has a dispatch record', v_experiment_id, v_request_id
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into v_usage_rows
  from private.mia_usage as usage
  where usage.accounting_ref = v_request_id;
  if v_usage_rows is distinct from 0 then
    raise exception 'associated request % already has a usage record', v_request_id
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into v_processing_rows
  from private.mia_usage as usage
  where usage.accounting_ref = v_request_id
    and usage.outcome = 'processing';
  if v_processing_rows is distinct from 0 then
    raise exception 'associated request % already has an open processing reservation', v_request_id
      using errcode = 'P0001';
  end if;

  if v_experiment.status = 'stopped' and v_experiment.stop_reason = 'manual_stop' then
    v_already_retired := true;
  elsif v_experiment.status is distinct from 'approved' then
    raise exception 'stale question experiment % status is %, not approved', v_experiment_id, v_experiment.status
      using errcode = 'P0001';
  elsif v_experiment.stop_reason is not null then
    raise exception 'stale question experiment % already has stop reason %', v_experiment_id, v_experiment.stop_reason
      using errcode = 'P0001';
  end if;

  select count(*)::integer
    into v_open_question_rows
  from private.mia_experiment as experiment_row
  where experiment_row.owner_id = v_expected_owner_id
    and experiment_row.evidence_id = v_evidence_id
    and experiment_row.purpose = 'question'
    and experiment_row.status in ('approved', 'active');
  if v_already_retired then
    if v_open_question_rows is distinct from 0 then
      raise exception 'stale question experiment % is retired, but another open question experiment remains for this owner and evidence', v_experiment_id
        using errcode = 'P0001';
    end if;
    perform pg_catalog.set_config('request.jwt.claim.sub', '', true);
    perform pg_catalog.set_config('mediaiq.evidence_owner_id', '', true);
    perform pg_catalog.set_config('mediaiq.retire_question_owner', '', true);
    return;
  end if;
  if v_open_question_rows is distinct from 1 then
    raise exception 'stale question experiment % is not the only open question experiment for this owner and evidence', v_experiment_id
      using errcode = 'P0001';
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
    and experiment_row.provider = 'openai'
    and experiment_row.model = 'gpt-6-luna'
    and experiment_row.endpoint = 'https://api.openai.com/v1/responses'
    and experiment_row.approved_request_id = v_request_id
    and experiment_row.stop_reason is null;
  get diagnostics v_updated_count = row_count;
  if v_updated_count is distinct from 1 then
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
