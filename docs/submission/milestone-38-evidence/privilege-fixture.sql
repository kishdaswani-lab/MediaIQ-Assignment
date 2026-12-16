-- Disposable fixture only. It reproduces the established public-schema ACL
-- closely enough to prove the wrapper can be created without a permanent grant.
-- Do not run this against the assignment database.

do $roles$
begin
  begin create role mediaiq_evidence_owner nologin nosuperuser nobypassrls; exception when duplicate_object then null; end;
  begin create role mediaiq_evidence_writer nologin nosuperuser nobypassrls; exception when duplicate_object then null; end;
  begin create role authenticated nologin nosuperuser nobypassrls; exception when duplicate_object then null; end;
  begin create role anon nologin nosuperuser nobypassrls; exception when duplicate_object then null; end;
  begin create role service_role nologin nosuperuser nobypassrls; exception when duplicate_object then null; end;
end
$roles$;

grant mediaiq_evidence_owner to postgres with admin option, inherit false, set false;

create schema if not exists private;
alter schema private owner to postgres;
revoke all on schema private from public;
grant usage on schema private to mediaiq_evidence_owner;

alter schema public owner to pg_database_owner;
revoke all on schema public from public;
grant usage on schema public to public;
grant usage on schema public to postgres;
grant usage on schema public to anon;
grant usage on schema public to authenticated;
grant usage on schema public to service_role;

create table private.campaign_evidence (
  id uuid primary key,
  source_text text,
  latest_question text,
  latest_answer text,
  latest_exchange_at timestamptz
);
insert into private.campaign_evidence (
  id, source_text, latest_question, latest_answer, latest_exchange_at
) values (
  '287359bb-62c6-445b-af8b-4e0c0e6e9301',
  repeat('x', 142),
  'What is the total spend across all campaigns?',
  'That response could not be checked against the saved evidence.',
  '2026-12-08 08:32:17.986506+00'
);

create table private.mia_request (
  id uuid primary key,
  state text,
  validated_references jsonb,
  rendered_text text,
  failure_category text
);
insert into private.mia_request (id, state, validated_references, rendered_text, failure_category)
values
  ('775f76b0-3717-415c-87d5-fff4ef9e6129', 'refused', '[]'::jsonb, 'That response could not be checked against the saved evidence.', null),
  ('aceaa365-7d2f-4d67-99a3-b3fbb838863f', 'failed', null, null, 'result_not_stored');

create table private.mia_test_budget (
  php_spent numeric,
  usd_spent numeric,
  php_reserved numeric,
  usd_reserved numeric,
  php_hold numeric,
  usd_hold numeric
);
insert into private.mia_test_budget values (0.00368192, 0.0000523, 0, 0, 0, 0);

create table private.mia_usage (
  accounting_ref uuid,
  owner_id uuid,
  outcome text,
  billing_status text,
  actual_cost numeric
);
alter table private.mia_usage owner to mediaiq_evidence_owner;
revoke all on table private.mia_usage from mediaiq_evidence_owner;
grant select, insert, update on table private.mia_usage to mediaiq_evidence_owner;

create table private.mia_reservation_reconciliation (
  id integer
);

create function private.current_session_owner()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select null::uuid $$;
alter function private.current_session_owner() owner to mediaiq_evidence_owner;

create function public.claim_mia_dispatch(p_request_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$ select false $$;
alter function public.claim_mia_dispatch(uuid) owner to mediaiq_evidence_owner;

create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  statements text[],
  name text
);
insert into supabase_migrations.schema_migrations (version, name, statements)
select '202601010000' || lpad(g::text, 2, '0'), 'fixture', array['select 1']
from generate_series(1, 28) as g;
insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261208172000', 'preserve_validated_exchange_on_server_refusal', array['select 1']);

grant usage on schema private to postgres;
grant select on all tables in schema private to postgres;
alter table supabase_migrations.schema_migrations owner to postgres;
grant usage on schema supabase_migrations to postgres;
