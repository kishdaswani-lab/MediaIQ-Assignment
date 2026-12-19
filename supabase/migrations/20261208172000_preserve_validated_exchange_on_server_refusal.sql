-- A validated factual exchange lives on private.campaign_evidence.
-- A recommendation, benchmark, prediction, or causal refusal lives on the
-- request. This replacement keeps the request update and stops copying the
-- refusal onto the evidence exchange. It does not change ownership, grants,
-- reservation tables, or historical rows.

grant create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

create or replace function private.refuse_validated_mia_question(
  p_owner_id uuid,
  p_evidence_id uuid,
  p_request_id uuid,
  p_refusal_code text
) returns table (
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
  current_state text;
  current_type text;
  current_question text;
  current_rendered text;
  sentence text;
  usage_exists boolean;
begin
  if p_owner_id is null or p_evidence_id is null or p_request_id is null then
    raise exception 'owner_id, evidence id, and request id are required' using errcode = '22023';
  end if;

  sentence := case p_refusal_code
    when 'recommendation' then 'MIA cannot recommend a campaign or budget change from this evidence.'
    when 'external_benchmark' then 'MIA cannot use an external benchmark. Only this saved evidence is available.'
    when 'prediction' then 'MIA cannot predict future performance from this evidence.'
    when 'causal_claim' then 'MIA cannot explain a cause from this evidence.'
    else null
  end;
  if sentence is null then
    raise exception 'refusal code is not a validated server refusal' using errcode = '22023';
  end if;

  perform pg_catalog.set_config('mediaiq.evidence_owner_id', p_owner_id::text, true);

  perform 1
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
    and evidence.owner_id = p_owner_id
  for update;

  if not found then
    return query select null::uuid, null::text, 'not_found'::text, null::text;
    return;
  end if;

  select request.state, request.request_type, request.question_text, request.rendered_text
    into current_state, current_type, current_question, current_rendered
  from private.mia_request as request
  where request.id = p_request_id
    and request.owner_id = p_owner_id
    and request.evidence_id = p_evidence_id
  for update;

  if not found or current_type is distinct from 'evidence_question' then
    return query select null::uuid, null::text, 'not_found'::text, null::text;
    return;
  end if;

  if current_state = 'refused' then
    return query select p_request_id, 'refused'::text, 'unchanged'::text, current_rendered;
    return;
  end if;

  if current_state is distinct from 'validating' or current_question is null then
    return query select p_request_id, current_state, 'not_refusable'::text, current_rendered;
    return;
  end if;

  select exists (
    select 1
    from private.mia_usage as usage
    where usage.accounting_ref = p_request_id
      and usage.owner_id = p_owner_id
  )
    into usage_exists;

  if usage_exists then
    return query select p_request_id, current_state, 'not_refusable'::text, current_rendered;
    return;
  end if;

  update private.mia_request as request
  set
    state = 'refused',
    rendered_text = sentence,
    validated_references = pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('kind', 'server_refusal', 'code', p_refusal_code)
    ),
    failure_category = null,
    completed_at = pg_catalog.now()
  where request.id = p_request_id
    and request.owner_id = p_owner_id
    and request.evidence_id = p_evidence_id
    and request.state = 'validating';

  if not found then
    return query select p_request_id, current_state, 'not_refusable'::text, current_rendered;
    return;
  end if;

  return query select p_request_id, 'refused'::text, 'refused'::text, sentence;
end;
$$;

comment on function private.refuse_validated_mia_question(uuid, uuid, uuid, text) is
  'Refuses one owned validating question with a server sentence. It writes no usage row, accepts no caller answer, and does not replace the saved evidence exchange.';

alter function private.refuse_validated_mia_question(uuid, uuid, uuid, text)
  owner to mediaiq_evidence_owner;

reset role;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;
