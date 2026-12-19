-- Summary attempt supersession.
-- This file is prepared for a later owner approval. Applying it is a separate decision.
-- It does not insert an experiment, does not dispatch a request, and does not change
-- historical state, rendered text, usage, cost, or experiment dispatch counts.
-- The only write to an existing request is the new attempt_open flag.
-- Schema CREATE is granted for this migration and revoked after the role reset.
-- The backfill uses the existing session-owner check. It does not delete a row.

grant usage, create on schema public to mediaiq_evidence_owner;
grant usage, create on schema private to mediaiq_evidence_owner;
grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

select pg_catalog.set_config(
  'mediaiq.summary_backfill_owners',
  coalesce((
    select pg_catalog.string_agg(grouped.owner_id::text || ':' || grouped.summary_count::text, ',')
    from (
      select request.owner_id, count(*) as summary_count
      from private.mia_request as request
      where request.request_type = 'performance_summary'
      group by request.owner_id
    ) as grouped
  ), ''),
  true
);

alter table private.mia_request
  add column attempt_open boolean not null default false;

comment on column private.mia_request.attempt_open is
  'True while this Summary attempt holds the single open slot for its evidence. Closed attempts stay stored.';

create function private.summary_attempt_is_open(
  p_request_id uuid,
  p_request_type text,
  p_state text
) returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_request_type is distinct from 'performance_summary' then false
    when p_state in ('submitted', 'validating', 'processing', 'timed_out', 'reconciliation_required') then true
    when p_state = 'completed' then not exists (
      select 1
      from private.mia_usage as usage
      where usage.accounting_ref = p_request_id
        and usage.attempt_number = 1
        and usage.billing_status = 'reported'
        and usage.outcome = 'completed'
        and usage.delivery_state is distinct from 'possibly_sent'
        and usage.delivery_state is distinct from 'response_received'
    )
    when p_state = 'refused' then exists (
      select 1
      from private.mia_usage as usage
      where usage.accounting_ref = p_request_id
        and usage.attempt_number = 1
        and (
          usage.billing_status is distinct from 'reported'
          or usage.outcome = 'processing'
          or usage.delivery_state in ('possibly_sent', 'response_received')
        )
    )
    when p_state = 'failed' then not exists (
      select 1
      from private.mia_usage as usage
      where usage.accounting_ref = p_request_id
        and usage.attempt_number = 1
        and usage.billing_status = 'reported'
        and usage.outcome = 'failed'
        and usage.delivery_state in ('not_sent', 'failed_with_known_outcome')
    )
    else true
  end;
$$;

create function private.assign_summary_attempt_open()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.attempt_open := private.summary_attempt_is_open(new.id, new.request_type, new.state);
  return new;
end;
$$;

grant trigger on table private.mia_request to mediaiq_evidence_owner;

create trigger mia_request_assign_attempt_open
  before insert or update on private.mia_request
  for each row
  execute function private.assign_summary_attempt_open();

revoke trigger on table private.mia_request from mediaiq_evidence_owner;

create function private.refresh_summary_attempt_open()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update private.mia_request as request
  set attempt_open = private.summary_attempt_is_open(request.id, request.request_type, request.state)
  where request.id = new.accounting_ref;
  return new;
end;
$$;

grant trigger on table private.mia_usage to mediaiq_evidence_owner;

create trigger mia_usage_refresh_summary_attempt
  after update of billing_status, outcome, delivery_state on private.mia_usage
  for each row
  execute function private.refresh_summary_attempt_open();

revoke trigger on table private.mia_usage from mediaiq_evidence_owner;

do $backfill$
declare
  owner_text text;
  evidence_owner uuid;
  expected_count integer;
  visible_count integer;
  updated_count integer;
begin
  if coalesce(pg_catalog.current_setting('mediaiq.summary_backfill_owners', true), '') = '' then
    return;
  end if;
  foreach owner_text in array pg_catalog.string_to_array(
    pg_catalog.current_setting('mediaiq.summary_backfill_owners', true),
    ','
  )
  loop
    evidence_owner := split_part(owner_text, ':', 1)::uuid;
    expected_count := split_part(owner_text, ':', 2)::integer;
    perform pg_catalog.set_config('request.jwt.claim.sub', evidence_owner::text, true);
    if (select private.current_session_owner()) is distinct from evidence_owner then
      raise exception 'summary backfill session owner does not match the evidence owner'
        using errcode = '42501';
    end if;
    select count(*)
      into visible_count
    from private.mia_request as request
    where request.request_type = 'performance_summary'
      and request.owner_id = evidence_owner;
    update private.mia_request as request
    set attempt_open = private.summary_attempt_is_open(request.id, request.request_type, request.state)
    where request.request_type = 'performance_summary'
      and request.owner_id = evidence_owner;
    get diagnostics updated_count = row_count;
    if visible_count is distinct from expected_count
      or updated_count is distinct from expected_count
    then
      raise exception 'summary backfill could not update every saved attempt for the evidence owner'
        using errcode = '42501';
    end if;
  end loop;
  perform pg_catalog.set_config('request.jwt.claim.sub', '', true);
  perform pg_catalog.set_config('mediaiq.summary_backfill_owners', '', true);
end
$backfill$;

drop index private.mia_request_one_summary_per_evidence_idx;

create unique index mia_request_one_open_summary_per_evidence_idx
  on private.mia_request (evidence_id)
  where request_type = 'performance_summary'
    and attempt_open;

comment on index private.mia_request_one_open_summary_per_evidence_idx is
  'One open Summary attempt per evidence. Closed attempts remain as separate rows.';

create function private.summary_replacement_experiment_ready(
  p_owner_id uuid,
  p_evidence_id uuid
) returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from private.mia_experiment as experiment
    where experiment.owner_id = p_owner_id
      and experiment.evidence_id = p_evidence_id
      and experiment.purpose = 'summary'
      and experiment.status in ('approved', 'active')
      and experiment.dispatch_count < experiment.max_dispatches
  );
$$;

create or replace function private.open_mia_request(
  p_owner_id uuid,
  p_evidence_id uuid,
  p_request_type text,
  p_idempotency_key text,
  p_payload_fingerprint text,
  p_question_text text
) returns table (
  request_id uuid,
  state text,
  result_code text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_id uuid;
  existing_state text;
  existing_fingerprint text;
  existing_type text;
  created_id uuid;
begin
  if p_owner_id is null or p_evidence_id is null then
    raise exception 'owner_id and evidence id are required' using errcode = '22023';
  end if;
  if p_request_type not in ('performance_summary', 'evidence_question')
    or p_idempotency_key is null
    or pg_catalog.octet_length(p_idempotency_key) not between 1 and 200
    or p_payload_fingerprint is null
    or p_payload_fingerprint !~ '^[0-9a-f]{64}$'
  then
    raise exception 'mia request shape is invalid' using errcode = '22023';
  end if;
  if p_request_type = 'performance_summary' and p_question_text is not null then
    raise exception 'a summary request has no question' using errcode = '22023';
  end if;
  if p_request_type = 'evidence_question'
    and (
      p_question_text is null
      or pg_catalog.octet_length(p_question_text) not between 1 and 4000
    )
  then
    raise exception 'a question request requires question text' using errcode = '22023';
  end if;

  perform pg_catalog.set_config('mediaiq.evidence_owner_id', p_owner_id::text, true);

  perform 1
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
    and evidence.owner_id = p_owner_id
  for update;

  if not found then
    return query select null::uuid, null::text, 'not_found'::text;
    return;
  end if;

  if p_request_type = 'performance_summary' then
    select request.id, request.state, request.payload_fingerprint, request.request_type
      into existing_id, existing_state, existing_fingerprint, existing_type
    from private.mia_request as request
    where request.evidence_id = p_evidence_id
      and request.request_type = 'performance_summary'
      and request.owner_id = p_owner_id
      and request.attempt_open
    for update;

    if existing_id is null then
      select request.id, request.state, request.payload_fingerprint, request.request_type
        into existing_id, existing_state, existing_fingerprint, existing_type
      from private.mia_request as request
      where request.evidence_id = p_evidence_id
        and request.request_type = 'performance_summary'
        and request.owner_id = p_owner_id
        and not request.attempt_open
      order by request.created_at desc
      limit 1
      for update;
      if existing_id is not null then
        if private.summary_replacement_experiment_ready(p_owner_id, p_evidence_id) then
          return query select existing_id, existing_state, 'closed'::text;
        else
          return query select existing_id, existing_state, 'closed_ineligible'::text;
        end if;
        return;
      end if;
    end if;
  else
    select request.id, request.state, request.payload_fingerprint, request.request_type
      into existing_id, existing_state, existing_fingerprint, existing_type
    from private.mia_request as request
    where request.owner_id = p_owner_id
      and request.request_type = p_request_type
      and request.idempotency_key = p_idempotency_key
    for update;
  end if;

  if existing_id is not null then
    if existing_fingerprint is distinct from p_payload_fingerprint
      or existing_type is distinct from p_request_type
    then
      return query select existing_id, existing_state, 'fingerprint_mismatch'::text;
      return;
    end if;
    perform 1
    from private.mia_request as request
    where request.id = existing_id
      and request.evidence_id = p_evidence_id;
    if not found then
      return query select existing_id, existing_state, 'fingerprint_mismatch'::text;
      return;
    end if;
    if existing_state = 'submitted' then
      update private.mia_request as request
      set state = 'validating'
      where request.id = existing_id
        and request.state = 'submitted';
      return query select existing_id, 'validating'::text, 'progressed'::text;
      return;
    end if;
    return query select existing_id, existing_state, 'unchanged'::text;
    return;
  end if;

  begin
    insert into private.mia_request (
      owner_id,
      evidence_id,
      request_type,
      state,
      idempotency_key,
      payload_fingerprint,
      question_text
    ) values (
      p_owner_id,
      p_evidence_id,
      p_request_type,
      'submitted',
      p_idempotency_key,
      p_payload_fingerprint,
      p_question_text
    )
    returning id into created_id;
  exception
    when unique_violation then
      select request.id, request.state, request.payload_fingerprint
        into existing_id, existing_state, existing_fingerprint
      from private.mia_request as request
      where request.owner_id = p_owner_id
        and (
          (
            p_request_type = 'performance_summary'
            and request.request_type = 'performance_summary'
            and request.evidence_id = p_evidence_id
            and request.attempt_open
          )
          or (
            request.request_type = p_request_type
            and request.idempotency_key = p_idempotency_key
          )
        )
      for update;
      if existing_id is null then
        raise;
      end if;
      if existing_fingerprint is distinct from p_payload_fingerprint then
        return query select existing_id, existing_state, 'fingerprint_mismatch'::text;
        return;
      end if;
      return query select existing_id, existing_state, 'unchanged'::text;
      return;
  end;

  update private.mia_request as request
  set state = 'validating'
  where request.id = created_id
    and request.state = 'submitted';

  return query select created_id, 'validating'::text, 'created'::text;
end;
$$;

create function private.begin_summary_replacement(
  p_owner_id uuid,
  p_evidence_id uuid,
  p_idempotency_key text,
  p_payload_fingerprint text
) returns table (
  request_id uuid,
  state text,
  result_code text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_id uuid;
  open_state text;
  latest_closed uuid;
  created_id uuid;
begin
  if p_owner_id is null or p_evidence_id is null then
    raise exception 'owner_id and evidence id are required' using errcode = '22023';
  end if;
  if p_idempotency_key is null
    or pg_catalog.octet_length(p_idempotency_key) not between 1 and 200
    or p_payload_fingerprint is null
    or p_payload_fingerprint !~ '^[0-9a-f]{64}$'
  then
    raise exception 'mia request shape is invalid' using errcode = '22023';
  end if;
  if p_owner_id is distinct from (select private.current_session_owner()) then
    return query select null::uuid, null::text, 'owner_mismatch'::text;
    return;
  end if;

  perform pg_catalog.set_config('mediaiq.evidence_owner_id', p_owner_id::text, true);

  perform 1
  from private.campaign_evidence as evidence
  where evidence.id = p_evidence_id
    and evidence.owner_id = p_owner_id
  for update;

  if not found then
    return query select null::uuid, null::text, 'not_found'::text;
    return;
  end if;

  select request.id, request.state
    into open_id, open_state
  from private.mia_request as request
  where request.evidence_id = p_evidence_id
    and request.owner_id = p_owner_id
    and request.request_type = 'performance_summary'
    and request.attempt_open
  for update;

  if open_id is not null then
    return query select open_id, open_state, 'attempt_open'::text;
    return;
  end if;

  select request.id
    into latest_closed
  from private.mia_request as request
  where request.evidence_id = p_evidence_id
    and request.owner_id = p_owner_id
    and request.request_type = 'performance_summary'
    and not request.attempt_open
  order by request.created_at desc
  limit 1;

  if latest_closed is null
    or not private.summary_replacement_experiment_ready(p_owner_id, p_evidence_id)
  then
    return query select latest_closed, null::text, 'not_eligible'::text;
    return;
  end if;

  insert into private.mia_request (
    owner_id,
    evidence_id,
    request_type,
    state,
    idempotency_key,
    payload_fingerprint,
    question_text
  ) values (
    p_owner_id,
    p_evidence_id,
    'performance_summary',
    'submitted',
    p_idempotency_key,
    p_payload_fingerprint,
    null
  )
  returning id into created_id;

  update private.mia_request as request
  set state = 'validating'
  where request.id = created_id
    and request.state = 'submitted';

  return query select created_id, 'validating'::text, 'created'::text;
end;
$$;

create function public.begin_summary_replacement(
  p_evidence_id uuid,
  p_idempotency_key text,
  p_payload_fingerprint text
) returns table (
  request_id uuid,
  state text,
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
  select opened.request_id, opened.state, opened.result_code
  from private.begin_summary_replacement(
    session_owner,
    p_evidence_id,
    p_idempotency_key,
    p_payload_fingerprint
  ) as opened;
end;
$$;

revoke all on function private.summary_attempt_is_open(uuid, text, text) from public;
revoke all on function private.assign_summary_attempt_open() from public;
revoke all on function private.refresh_summary_attempt_open() from public;
revoke all on function private.summary_replacement_experiment_ready(uuid, uuid) from public;
revoke all on function private.begin_summary_replacement(uuid, uuid, text, text) from public;
revoke all on function public.begin_summary_replacement(uuid, text, text)
  from public, anon, service_role, mediaiq_evidence_writer;

grant execute on function public.begin_summary_replacement(uuid, text, text) to authenticated;

alter function private.summary_attempt_is_open(uuid, text, text) owner to mediaiq_evidence_owner;
alter function private.assign_summary_attempt_open() owner to mediaiq_evidence_owner;
alter function private.refresh_summary_attempt_open() owner to mediaiq_evidence_owner;
alter function private.summary_replacement_experiment_ready(uuid, uuid) owner to mediaiq_evidence_owner;
alter function private.open_mia_request(uuid, uuid, text, text, text, text) owner to mediaiq_evidence_owner;
alter function private.begin_summary_replacement(uuid, uuid, text, text) owner to mediaiq_evidence_owner;
alter function public.begin_summary_replacement(uuid, text, text) owner to mediaiq_evidence_owner;

reset role;

revoke create on schema public from mediaiq_evidence_owner;
revoke create on schema private from mediaiq_evidence_owner;
revoke set option for mediaiq_evidence_owner from current_user;

-- Rollback, not executed:
-- Drop the public and private replacement functions.
-- Drop both triggers and private.summary_attempt_is_open.
-- Drop mia_request_one_open_summary_per_evidence_idx.
-- Recreate mia_request_one_summary_per_evidence_idx only when each evidence has one Summary row.
-- If a replacement row exists, rollback stops until that row is retained by an approved later migration.
-- Restore private.open_mia_request from 20261122143000_mia_request_lifecycle.sql.
-- Drop column attempt_open.
-- Return to the migration role and leave schema CREATE revoked.
-- Do not delete historical request, usage, or experiment rows as part of rollback.
