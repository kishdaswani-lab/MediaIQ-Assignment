import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";
import { HARBOR_EXPERIMENT_EVIDENCE_ID, HARBOR_EXPERIMENT_ID, HARBOR_EXPERIMENT_OWNER_ID } from "./harbor-experiment";

const liveUrl = process.env.MEDIAIQ_SUMMARY_EXPERIMENT_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerId = HARBOR_EXPERIMENT_OWNER_ID;
const newEvidenceId = "12121212-1212-4121-8121-121212121212";
const requestId = "34343434-3434-4434-8434-343434343434";
const experimentMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql", import.meta.url),
  "utf8",
);
const approvalMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261210010000_approve_bounded_summary_experiment.sql", import.meta.url),
  "utf8",
);
const questionMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261210143000_approve_bounded_question_experiment.sql", import.meta.url),
  "utf8",
);
const budgetMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261122173000_mia_test_budget.sql", import.meta.url),
  "utf8",
);

function claimFunction(): string {
  const start = budgetMigration.indexOf("create or replace function private.claim_mia_dispatch(");
  const end = budgetMigration.indexOf("create or replace function private.record_mia_attempt_outcome(", start);
  assert.ok(start > 0 && end > start);
  return budgetMigration.slice(start, end);
}

describe("bounded summary experiment on disposable PostgreSQL 17", () => {
  it("approves one USD 0.00055 dispatch and refuses a second, a foreign owner, and the historical evidence", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:summary-experiment. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    assert.equal(blockedPorts.has(Number(url.port)), false);
    assert.equal(Number(url.port), 55438);
    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await installSchema(sql);
      await sql.unsafe(experimentMigration);
      await sql.unsafe(`grant usage, create on schema public to mediaiq_evidence_owner; grant usage, create on schema private to mediaiq_evidence_owner;`);
      await sql.begin(async (tx) => {
        await tx.unsafe("set local role mediaiq_evidence_owner");
        await tx.unsafe(approvalMigration);
      });
      await sql.unsafe(`revoke create on schema public from mediaiq_evidence_owner; revoke create on schema private from mediaiq_evidence_owner;`);
      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id) values
          ('${newEvidenceId}', '${ownerId}'),
          ('${HARBOR_EXPERIMENT_EVIDENCE_ID}', '${ownerId}');
        insert into private.mia_experiment (
          id, owner_id, evidence_id, status, max_dispatches, max_usd, dispatch_count, provider, model, endpoint, stop_reason
        ) values (
          '${HARBOR_EXPERIMENT_ID}', '${ownerId}', '${HARBOR_EXPERIMENT_EVIDENCE_ID}',
          'stopped', 3, 0.01, 3, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'request_failed'
        );
      `);
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', false)`);
      const historical = await sql<{ result_code: string }[]>`
        select result_code from public.approve_bounded_summary_experiment(${HARBOR_EXPERIMENT_EVIDENCE_ID}::uuid)
      `;
      assert.equal(historical[0]?.result_code, "historical_evidence");
      const [historicalRow] = await sql<{ status: string; dispatch_count: number }[]>`
        select status, dispatch_count from private.mia_experiment where id = ${HARBOR_EXPERIMENT_ID}::uuid
      `;
      assert.equal(historicalRow?.status, "stopped");
      assert.equal(historicalRow?.dispatch_count, 3);
      const created = await sql<{ result_code: string; experiment_id: string; status: string; dispatch_count: number }[]>`
        select result_code, experiment_id::text, status, dispatch_count
        from public.approve_bounded_summary_experiment(${newEvidenceId}::uuid)
      `;
      assert.equal(created[0]?.result_code, "approved");
      assert.notEqual(created[0]?.experiment_id, HARBOR_EXPERIMENT_ID);
      const duplicate = await sql<{ result_code: string; experiment_id: string }[]>`
        select result_code, experiment_id::text from public.approve_bounded_summary_experiment(${newEvidenceId}::uuid)
      `;
      assert.equal(duplicate[0]?.result_code, "already_approved");
      assert.equal(duplicate[0]?.experiment_id, created[0]?.experiment_id);
      const [limits] = await sql<{ max_dispatches: number; max_usd: string; provider: string; model: string }[]>`
        select max_dispatches, max_usd::text, provider, model
        from private.mia_experiment where id = ${created[0]?.experiment_id}::uuid
      `;
      assert.equal(limits?.max_dispatches, 1);
      assert.equal(limits?.max_usd, "0.00055");
      assert.equal(limits?.provider, "openai");
      assert.equal(limits?.model, "gpt-6-luna");
      await sql.unsafe(`
        insert into private.mia_request (id, owner_id, evidence_id, request_type, state)
        values ('${requestId}', '${ownerId}', '${newEvidenceId}', 'performance_summary', 'validating');
      `);
      const first = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${requestId}::uuid)
      `;
      assert.equal(first[0]?.authorized, true);
      assert.equal(first[0]?.result_code, "authorized");
      const [reserved] = await sql<{ reserved_usd: string; dispatch_count: number }[]>`
        select dispatch.reserved_usd::text, experiment.dispatch_count
        from private.mia_experiment_dispatch dispatch
        join private.mia_experiment experiment on experiment.id = dispatch.experiment_id
        where dispatch.request_id = ${requestId}::uuid
      `;
      assert.equal(Number(reserved?.reserved_usd), 0.00055);
      assert.equal(reserved?.dispatch_count, 1);
      const secondRequest = "45454545-4545-4454-8454-454545454545";
      await sql.unsafe(`
        insert into private.mia_request (id, owner_id, evidence_id, request_type, state, question_text)
        values ('${secondRequest}', '${ownerId}', '${newEvidenceId}', 'evidence_question', 'validating', 'Which platform is delivering more clicks?');
      `);
      const second = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${secondRequest}::uuid)
      `;
      assert.equal(second[0]?.authorized, false);
      assert.equal(second[0]?.result_code, "dispatch_limit_reached");
      await sql.unsafe(`select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', false)`);
      const foreign = await sql<{ result_code: string }[]>`
        select result_code from public.approve_bounded_summary_experiment(${newEvidenceId}::uuid)
      `;
      assert.equal(foreign[0]?.result_code, "owner_mismatch");
      const [owners] = await sql<{ private_owner: string; public_owner: string; definer: boolean }[]>`
        select
          (select pg_get_userbyid(proowner) from pg_proc join pg_namespace on pg_namespace.oid = pronamespace
            where nspname = 'private' and proname = 'approve_bounded_summary_experiment') as private_owner,
          (select pg_get_userbyid(proowner) from pg_proc join pg_namespace on pg_namespace.oid = pronamespace
            where nspname = 'public' and proname = 'approve_bounded_summary_experiment') as public_owner,
          (select prosecdef from pg_proc join pg_namespace on pg_namespace.oid = pronamespace
            where nspname = 'public' and proname = 'approve_bounded_summary_experiment') as definer
      `;
      assert.equal(owners?.private_owner, "mediaiq_evidence_owner");
      assert.equal(owners?.public_owner, "mediaiq_evidence_owner");
      assert.equal(owners?.definer, true);
      const [authenticatedInsert] = await sql<{ allowed: boolean }[]>`
        select has_table_privilege('authenticated', 'private.mia_experiment', 'insert') as allowed
      `;
      assert.equal(authenticatedInsert?.allowed, false);

      await sql.unsafe(questionMigration);
      const questionEvidence = "56565656-5656-4565-8565-565656565656";
      const completedSummary = "67676767-6767-4676-8676-676767676767";
      const stoppedEvidence = "90909090-9090-4909-8909-909090909090";
      const concurrentEvidence = "a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1";
      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id) values
          ('${questionEvidence}', '${ownerId}'),
          ('${stoppedEvidence}', '${ownerId}'),
          ('${concurrentEvidence}', '${ownerId}');
        insert into private.mia_experiment (
          id, owner_id, evidence_id, status, max_dispatches, max_usd, dispatch_count, provider, model, endpoint, stop_reason
        ) values (
          '${completedSummary}', '${ownerId}', '${questionEvidence}',
          'completed', 1, 0.00055, 1, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'dispatch_limit'
        ), (
          '91919191-9191-4919-8919-919191919191', '${ownerId}', '${stoppedEvidence}',
          'stopped', 1, 0.00055, 1, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'request_failed'
        );
      `);
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', false)`);
      const question = await sql<{ result_code: string; experiment_id: string }[]>`
        select result_code, experiment_id::text
        from public.approve_bounded_question_experiment(${questionEvidence}::uuid)
      `;
      assert.equal(question[0]?.result_code, "approved");
      assert.notEqual(question[0]?.experiment_id, completedSummary);
      const [completedRow] = await sql<{ status: string; dispatch_count: number; permitted_question: string | null }[]>`
        select status, dispatch_count, permitted_question
        from private.mia_experiment where id = ${completedSummary}::uuid
      `;
      assert.equal(completedRow?.status, "completed");
      assert.equal(completedRow?.dispatch_count, 1);
      assert.equal(completedRow?.permitted_question, null);
      const repeated = await sql<{ result_code: string; experiment_id: string }[]>`
        select result_code, experiment_id::text
        from public.approve_bounded_question_experiment(${questionEvidence}::uuid)
      `;
      assert.equal(repeated[0]?.result_code, "already_approved");
      assert.equal(repeated[0]?.experiment_id, question[0]?.experiment_id);
      const blocked = await sql<{ result_code: string }[]>`
        select result_code from public.approve_bounded_question_experiment(${stoppedEvidence}::uuid)
      `;
      assert.equal(blocked[0]?.result_code, "invalid_experiment");
      const historicalQuestion = await sql<{ result_code: string }[]>`
        select result_code from public.approve_bounded_question_experiment(${HARBOR_EXPERIMENT_EVIDENCE_ID}::uuid)
      `;
      assert.equal(historicalQuestion[0]?.result_code, "historical_evidence");
      const questionRequest = "78787878-7878-4787-8787-787878787878";
      const wrongRequest = "89898989-8989-4898-8898-898989898989";
      await sql.unsafe(`
        insert into private.mia_request (id, owner_id, evidence_id, request_type, state, question_text)
        values
          ('${wrongRequest}', '${ownerId}', '${questionEvidence}', 'evidence_question', 'validating', 'What is the spend for Search?'),
          ('${questionRequest}', '${ownerId}', '${questionEvidence}', 'evidence_question', 'validating', 'Which platform is delivering more clicks?');
      `);
      const [probe] = await sql<{ permitted_question: string | null; status: string }[]>`
        select permitted_question, status from private.mia_experiment where id = ${question[0]?.experiment_id}::uuid
      `;
      const triggers = await sql<{ tgname: string }[]>`
        select tgname::text from pg_trigger where tgname = 'mia_dispatch_permitted_question'
      `;
      assert.equal(probe?.permitted_question, "Which platform is delivering more clicks?");
      assert.equal(triggers.length, 1);
      await sql`delete from private.mia_usage where outcome = 'processing'`;
      await sql`
        update private.mia_test_budget
        set usd_reserved = 0, php_reserved = 0, usd_hold = 0, php_hold = 0
      `;
      let wrongOutcome = "";
      try {
        await sql`select authorized from public.authorize_experiment_dispatch(${wrongRequest}::uuid)`;
      } catch (error) {
        wrongOutcome = error instanceof Error ? error.message : "";
      }
      assert.match(wrongOutcome, /question_not_approved/);
      const [stillOpen] = await sql<{ dispatch_count: number }[]>`
        select dispatch_count from private.mia_experiment where id = ${question[0]?.experiment_id}::uuid
      `;
      assert.equal(stillOpen?.dispatch_count, 0);
      const allowedQuestion = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${questionRequest}::uuid)
      `;
      assert.equal(allowedQuestion[0]?.authorized, true);
      assert.equal(allowedQuestion[0]?.result_code, "authorized");
      const repeatRequest = "abababab-abab-4aba-8aba-abababababab";
      await sql.unsafe(`
        insert into private.mia_request (id, owner_id, evidence_id, request_type, state, question_text)
        values ('${repeatRequest}', '${ownerId}', '${questionEvidence}', 'evidence_question', 'validating', 'Which platform is delivering more clicks?');
      `);
      const repeat = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${repeatRequest}::uuid)
      `;
      assert.equal(repeat[0]?.authorized, false);
      assert.equal(repeat[0]?.result_code, "already_dispatched");
      const pool = postgres(liveUrl, { max: 2, onnotice: () => undefined });
      try {
        const concurrent = await Promise.all([
          pool.unsafe(`
            with session as (select set_config('request.jwt.claim.sub', '${ownerId}', true))
            select result_code from session, public.approve_bounded_question_experiment('${concurrentEvidence}'::uuid)
          `),
          pool.unsafe(`
            with session as (select set_config('request.jwt.claim.sub', '${ownerId}', true))
            select result_code from session, public.approve_bounded_question_experiment('${concurrentEvidence}'::uuid)
          `),
        ]);
        const codes = concurrent.flat().map((row) => String(row.result_code)).sort();
        assert.deepEqual(codes, ["already_approved", "approved"]);
        const [count] = await pool<{ count: string }[]>`
          select count(*)::text as count from private.mia_experiment where evidence_id = ${concurrentEvidence}::uuid
        `;
        assert.equal(count?.count, "1");
      } finally {
        await pool.end({ timeout: 1 });
      }
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});

async function installSchema(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'mediaiq_evidence_owner') then
        create role mediaiq_evidence_owner nologin nosuperuser nobypassrls nocreaterole nocreatedb;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'mediaiq_evidence_writer') then
        create role mediaiq_evidence_writer nologin nosuperuser nobypassrls nocreaterole nocreatedb;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin nosuperuser nobypassrls nocreaterole nocreatedb;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin nosuperuser nobypassrls nocreaterole nocreatedb;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin nosuperuser nobypassrls nocreaterole nocreatedb;
      end if;
    end $$;
    create schema if not exists auth;
    create schema if not exists private;
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), ''::text)::uuid $$;
    create or replace function private.current_session_owner() returns uuid language sql stable security definer set search_path = '' as $$
      select auth.uid() $$;
    grant usage on schema private to mediaiq_evidence_owner;
    grant execute on function private.current_session_owner() to mediaiq_evidence_owner;
    create table private.campaign_evidence (id uuid primary key, owner_id uuid not null);
    create table private.mia_request (
      id uuid primary key, owner_id uuid not null, evidence_id uuid not null references private.campaign_evidence (id),
      request_type text not null, state text not null, question_text text
    );
    create table private.mia_usage (
      accounting_ref uuid not null, owner_id uuid not null, attempt_number integer not null,
      provider text not null, model text not null, input_tokens integer, cached_input_tokens integer,
      output_tokens integer, other_billable_tokens integer, estimated_cost numeric, actual_cost numeric,
      latency_ms integer, outcome text not null, billing_status text not null,
      primary key (accounting_ref, attempt_number)
    );
    create table private.mia_test_budget (
      singleton boolean primary key, php_ceiling numeric not null, php_reserved numeric not null, php_spent numeric not null,
      php_hold numeric not null, usd_ceiling numeric not null, usd_reserved numeric not null, usd_spent numeric not null,
      usd_hold numeric not null, max_input_tokens integer not null, max_output_tokens integer not null,
      php_per_million_uncached_input numeric, php_per_million_cached_input numeric, php_per_million_output numeric,
      usd_per_million_uncached_input numeric, usd_per_million_cached_input numeric, usd_per_million_output numeric
    );
    create table private.mia_approved_provider (
      singleton boolean primary key, provider text not null, model text not null
    );
    insert into private.mia_test_budget values (true, 500, 0, 0, 0, 8, 0, 0, 0, 3000, 500, 28, 2.8, 140, 0.10, 0.01, 0.50);
    insert into private.mia_approved_provider values (true, 'openai', 'gpt-6-luna');
    grant select, update on private.mia_test_budget to mediaiq_evidence_owner;
    grant select, update on private.mia_request to mediaiq_evidence_owner;
    grant select, update on private.campaign_evidence to mediaiq_evidence_owner;
    grant select, insert, update on private.mia_usage to mediaiq_evidence_owner;
    grant select on private.mia_approved_provider to mediaiq_evidence_owner;
  `);
  await sql.unsafe(claimFunction());
  await sql.unsafe(`
    create function public.claim_mia_dispatch(p_request_id uuid)
    returns table (authorized boolean, provider text, model text)
    language sql security definer set search_path = ''
    as $$
      select claimed.authorized, claimed.provider, claimed.model
      from private.claim_mia_dispatch((select private.current_session_owner()), p_request_id) as claimed
    $$;
    grant execute on function public.claim_mia_dispatch(uuid) to authenticated;
  `);
}
