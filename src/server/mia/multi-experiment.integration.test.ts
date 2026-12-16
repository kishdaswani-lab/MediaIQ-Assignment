import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";
import { HARBOR_EXPERIMENT_EVIDENCE_ID, HARBOR_EXPERIMENT_ID, HARBOR_EXPERIMENT_OWNER_ID } from "./harbor-experiment";

const liveUrl = process.env.MEDIAIQ_MULTI_EXPERIMENT_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerId = HARBOR_EXPERIMENT_OWNER_ID;
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const askEvidence = "d95a1de7-308d-41cc-a64d-be4de6532622";
const summaryEvidence = "817ea33e-bb2a-4469-a16d-6c334c00d932";
const ownerBEvidence = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01";
const cleanEvidence = "12121212-1212-4121-8121-121212121212";
const lockedOnlyEvidence = "13131313-1313-4131-8131-131313131313";
const concurrentSummaryEvidence = "a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1";
const concurrentQuestionEvidence = "a2a2a2a2-a2a2-42a2-82a2-a2a2a2a2a2a2";
const m42 = "8231bbf4-635d-4da7-9cca-76ad220fce35";
const m43 = "c43a0001-43a1-443a-83a1-c43a000143a1";
const m45 = "6a138a66-09a6-4d24-9042-4e809e693ee0";
const futureQuestion = "c44a0001-44a1-444a-84a1-c44a000144a1";
const question = "Which platform is delivering more clicks?";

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
const purposeMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261210200000_purpose_aware_experiment_approval.sql", import.meta.url),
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

describe("purpose-aware experiment approval on disposable PostgreSQL 17", () => {
  it("keeps historical experiments immutable and approves summary and Ask MIA independently", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:multi-experiment. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    assert.equal(blockedPorts.has(Number(url.port)), false);
    assert.equal(Number(url.port), 55440);
    assert.equal(purposeMigration.includes("reset role;"), true);
    assert.equal(purposeMigration.includes("https://api.openai.com/v1/responses"), true);
    assert.equal(/https?:\/\/api\.openai\.com/.test(purposeMigration.replaceAll("'https://api.openai.com/v1/responses'", "")), false);

    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await installSchema(sql);
      await sql.unsafe(experimentMigration);
      await sql.unsafe("grant usage, create on schema public to mediaiq_evidence_owner; grant usage, create on schema private to mediaiq_evidence_owner;");
      await sql.begin(async (tx) => {
        await tx.unsafe("set local role mediaiq_evidence_owner");
        await tx.unsafe(approvalMigration);
      });
      await sql.unsafe("revoke create on schema public from mediaiq_evidence_owner; revoke create on schema private from mediaiq_evidence_owner;");
      await sql.unsafe(questionMigration);
      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id) values
          ('${HARBOR_EXPERIMENT_EVIDENCE_ID}', '${ownerId}'),
          ('${askEvidence}', '${ownerId}'),
          ('${summaryEvidence}', '${ownerId}'),
          ('${ownerBEvidence}', '${ownerB}'),
          ('${cleanEvidence}', '${ownerId}'),
          ('${lockedOnlyEvidence}', '${ownerId}'),
          ('${concurrentSummaryEvidence}', '${ownerId}'),
          ('${concurrentQuestionEvidence}', '${ownerId}');
        insert into private.mia_experiment (
          id, owner_id, evidence_id, status, max_dispatches, max_usd, dispatch_count,
          provider, model, endpoint, stop_reason, permitted_question
        ) values
          ('${HARBOR_EXPERIMENT_ID}', '${ownerId}', '${HARBOR_EXPERIMENT_EVIDENCE_ID}', 'stopped', 3, 0.01, 3, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'request_failed', null),
          ('${m42}', '${ownerId}', '${askEvidence}', 'completed', 1, 0.00055, 1, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'dispatch_limit', null),
          ('${m43}', '${ownerId}', '${askEvidence}', 'locked', 1, 0.00055, 1, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'unknown_usage', '${question}'),
          ('${m45}', '${ownerId}', '${summaryEvidence}', 'locked', 1, 0.00055, 1, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'unknown_usage', null),
          ('14141414-1414-4141-8141-141414141414', '${ownerId}', '${lockedOnlyEvidence}', 'locked', 1, 0.00055, 1, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses', 'unknown_usage', null);
      `);

      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(purposeMigration);
          const [column] = await tx<{ present: boolean }[]>`
            select exists (
              select 1 from information_schema.columns
              where table_schema = 'private' and table_name = 'mia_experiment' and column_name = 'purpose'
            ) as present
          `;
          assert.equal(column?.present, true);
          throw new Error("rollback-check");
        });
        assert.fail("the rollback check should have aborted the transaction");
      } catch (error) {
        assert.equal(error instanceof Error ? error.message : "", "rollback-check");
      }
      const [afterRollback] = await sql<{ present: boolean; current_user: string }[]>`
        select
          exists (
            select 1 from information_schema.columns
            where table_schema = 'private' and table_name = 'mia_experiment' and column_name = 'purpose'
          ) as present,
          current_user
      `;
      assert.equal(afterRollback?.present, false);
      assert.equal(afterRollback?.current_user, "postgres");
      await sql.unsafe(purposeMigration);

      const before = await experimentState(sql);
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', false)`);
      await sql.unsafe(`select set_config('mediaiq.evidence_owner_id', '${ownerB}', false)`);

      const historical = await approve(sql, "summary", HARBOR_EXPERIMENT_EVIDENCE_ID);
      assert.equal(historical.result_code, "historical_evidence");
      const summary = await approve(sql, "summary", summaryEvidence);
      assert.equal(summary.result_code, "approved");
      assert.notEqual(summary.experiment_id, m45);
      const summaryAgain = await approve(sql, "summary", summaryEvidence);
      assert.equal(summaryAgain.result_code, "already_approved");
      assert.equal(summaryAgain.experiment_id, summary.experiment_id);

      const ask = await approve(sql, "question", askEvidence);
      assert.equal(ask.result_code, "approved");
      assert.equal(ask.experiment_id, futureQuestion);
      const askAgain = await approve(sql, "question", askEvidence);
      assert.equal(askAgain.result_code, "already_approved");
      assert.equal(askAgain.experiment_id, futureQuestion);
      const summaryOnAskEvidence = await approve(sql, "summary", askEvidence);
      assert.equal(summaryOnAskEvidence.result_code, "approved");
      assert.notEqual(summaryOnAskEvidence.experiment_id, m42);
      assert.notEqual(summaryOnAskEvidence.experiment_id, m43);
      assert.notEqual(summaryOnAskEvidence.experiment_id, futureQuestion);

      const [limits] = await sql<{
        summary_cap: string;
        question_cap: string;
        summary_dispatches: number;
        question_dispatches: number;
      }[]>`
        select
          (select max_usd::text from private.mia_experiment where id = ${summary.experiment_id}::uuid) as summary_cap,
          (select max_usd::text from private.mia_experiment where id = ${futureQuestion}::uuid) as question_cap,
          (select max_dispatches from private.mia_experiment where id = ${summary.experiment_id}::uuid) as summary_dispatches,
          (select max_dispatches from private.mia_experiment where id = ${futureQuestion}::uuid) as question_dispatches
      `;
      assert.equal(limits?.summary_cap, "0.00055");
      assert.equal(limits?.question_cap, "0.00055");
      assert.equal(limits?.summary_dispatches, 1);
      assert.equal(limits?.question_dispatches, 1);

      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerB}', false)`);
      const foreign = await approve(sql, "question", askEvidence);
      assert.equal(foreign.result_code, "owner_mismatch");
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '', false)`);
      await assert.rejects(
        () => approve(sql, "summary", cleanEvidence),
        (error: { code?: string }) => error.code === "28000",
      );
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', false)`);
      await sql.unsafe(`select set_config('mediaiq.evidence_owner_id', '${ownerB}', false)`);
      const spoofed = await approve(sql, "summary", cleanEvidence);
      assert.equal(spoofed.result_code, "approved");
      const [spoofOwner] = await sql<{ owner_id: string }[]>`
        select owner_id::text from private.mia_experiment where id = ${spoofed.experiment_id}::uuid
      `;
      assert.equal(spoofOwner?.owner_id, ownerId);

      const after = await experimentState(sql);
      assert.deepEqual(plainRows(after), plainRows(before));

      const summaryRequest = "34343434-3434-4434-8434-343434343434";
      const questionRequest = "45454545-4545-4454-8454-454545454545";
      await sql.unsafe(`
        insert into private.mia_request (id, owner_id, evidence_id, request_type, state, question_text) values
          ('${summaryRequest}', '${ownerId}', '${cleanEvidence}', 'performance_summary', 'validating', null),
          ('${questionRequest}', '${ownerId}', '${cleanEvidence}', 'evidence_question', 'validating', '${question}');
      `);
      const cleanQuestion = await approve(sql, "question", cleanEvidence);
      assert.equal(cleanQuestion.result_code, "approved");
      const summaryDispatch = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${summaryRequest}::uuid)
      `;
      assert.equal(summaryDispatch[0]?.authorized, true);
      assert.equal(summaryDispatch[0]?.result_code, "authorized");
      await sql.unsafe(`
        update private.mia_usage
        set outcome = 'failed', billing_status = 'non_billable'
        where accounting_ref = '${summaryRequest}';
        update private.mia_test_budget
        set usd_reserved = 0, usd_hold = 0, php_reserved = 0, php_hold = 0
        where singleton
      `);
      const questionDispatch = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${questionRequest}::uuid)
      `;
      assert.equal(questionDispatch[0]?.authorized, true);
      assert.equal(questionDispatch[0]?.result_code, "authorized");
      const [reservations] = await sql<{ summary_exact: boolean; question_exact: boolean; summary_count: number; question_count: number }[]>`
        select
          (select reserved_usd = 0.00055 from private.mia_experiment_dispatch where request_id = ${summaryRequest}::uuid) as summary_exact,
          (select reserved_usd = 0.00055 from private.mia_experiment_dispatch where request_id = ${questionRequest}::uuid) as question_exact,
          (select dispatch_count from private.mia_experiment where id = ${spoofed.experiment_id}::uuid) as summary_count,
          (select dispatch_count from private.mia_experiment where id = ${cleanQuestion.experiment_id}::uuid) as question_count
      `;
      assert.equal(reservations?.summary_exact, true);
      assert.equal(reservations?.question_exact, true);
      assert.equal(reservations?.summary_count, 1);
      assert.equal(reservations?.question_count, 1);

      const lockedRequest = "56565656-5656-4565-8565-565656565656";
      await sql.unsafe(`
        update private.mia_experiment
        set purpose = 'summary'
        where id = '14141414-1414-4141-8141-141414141414';
        insert into private.mia_request (id, owner_id, evidence_id, request_type, state)
        values ('${lockedRequest}', '${ownerId}', '${lockedOnlyEvidence}', 'performance_summary', 'validating');
      `);
      const lockedDispatch = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code from public.authorize_experiment_dispatch(${lockedRequest}::uuid)
      `;
      assert.equal(lockedDispatch[0]?.authorized, false);
      assert.equal(lockedDispatch[0]?.result_code, "unknown_usage_reconciliation_required");
      const [lockedRow] = await sql<{ status: string; dispatch_count: number }[]>`
        select status, dispatch_count from private.mia_experiment
        where evidence_id = ${lockedOnlyEvidence}::uuid and status = 'locked'
      `;
      assert.equal(lockedRow?.status, "locked");
      assert.equal(lockedRow?.dispatch_count, 1);

      const [stage] = await sql<{ expired: string; generic: string; dns: string }[]>`
        select
          private.mia_transport_stage('provider_not_sent_tls_expired', 'network') as expired,
          private.mia_transport_stage('provider_not_sent_tls', 'network') as generic,
          private.mia_transport_stage('provider_not_sent_dns', 'network') as dns
      `;
      assert.equal(stage?.expired, "tls");
      assert.equal(stage?.generic, "tls");
      assert.equal(stage?.dns, "dns");

      const [privileges] = await sql<{
        anon_execute: boolean;
        authenticated_execute: boolean;
        search_path: string;
        definer: boolean;
      }[]>`
        select
          has_function_privilege('anon', 'public.approve_bounded_question_experiment(uuid)', 'execute') as anon_execute,
          has_function_privilege('authenticated', 'public.approve_bounded_question_experiment(uuid)', 'execute') as authenticated_execute,
          (
            select proconfig[1]
            from pg_proc
            join pg_namespace on pg_namespace.oid = pronamespace
            where nspname = 'private' and proname = 'approve_bounded_question_experiment'
          ) as search_path,
          (
            select prosecdef
            from pg_proc
            join pg_namespace on pg_namespace.oid = pronamespace
            where nspname = 'public' and proname = 'approve_bounded_question_experiment'
          ) as definer
      `;
      assert.equal(privileges?.anon_execute, false);
      assert.equal(privileges?.authenticated_execute, true);
      assert.equal(privileges?.search_path, "search_path=\"\"");
      assert.equal(privileges?.definer, true);

      const concurrentSummary = await Promise.all([
        approveOnNewConnection(liveUrl, "summary", concurrentSummaryEvidence),
        approveOnNewConnection(liveUrl, "summary", concurrentSummaryEvidence),
      ]);
      assert.deepEqual(concurrentSummary.map((row) => row.result_code).sort(), ["already_approved", "approved"]);
      const concurrentQuestion = await Promise.all([
        approveOnNewConnection(liveUrl, "question", concurrentQuestionEvidence),
        approveOnNewConnection(liveUrl, "question", concurrentQuestionEvidence),
      ]);
      assert.deepEqual(concurrentQuestion.map((row) => row.result_code).sort(), ["already_approved", "approved"]);
      const [openCounts] = await sql<{ summary_open: string; question_open: string }[]>`
        select
          (select count(*)::text from private.mia_experiment
            where evidence_id = ${concurrentSummaryEvidence}::uuid and purpose = 'summary' and status in ('approved', 'active')) as summary_open,
          (select count(*)::text from private.mia_experiment
            where evidence_id = ${concurrentQuestionEvidence}::uuid and purpose = 'question' and status in ('approved', 'active')) as question_open
      `;
      assert.equal(openCounts?.summary_open, "1");
      assert.equal(openCounts?.question_open, "1");
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});

async function approve(
  sql: { unsafe: postgres.Sql["unsafe"] },
  purpose: "summary" | "question",
  evidenceId: string,
): Promise<{ result_code: string; experiment_id: string | null }> {
  const fn = purpose === "summary"
    ? "public.approve_bounded_summary_experiment"
    : "public.approve_bounded_question_experiment";
  const [row] = await sql.unsafe<{ result_code: string; experiment_id: string | null }[]>(
    `select result_code, experiment_id::text from ${fn}('${evidenceId}'::uuid)`,
  );
  assert.ok(row);
  return row;
}

async function approveOnNewConnection(
  url: string,
  purpose: "summary" | "question",
  evidenceId: string,
): Promise<{ result_code: string; experiment_id: string | null }> {
  const db = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    return await db.begin(async (tx) => {
      await tx.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', true)`);
      return approve(tx, purpose, evidenceId);
    });
  } finally {
    await db.end({ timeout: 1 });
  }
}

function plainRows(rows: Array<{ id: string; status: string; dispatch_count: number; stop_reason: string | null }>) {
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    dispatch_count: row.dispatch_count,
    stop_reason: row.stop_reason,
  }));
}

async function experimentState(sql: postgres.Sql): Promise<Array<{ id: string; status: string; dispatch_count: number; stop_reason: string | null }>> {
  return sql<{ id: string; status: string; dispatch_count: number; stop_reason: string | null }[]>`
    select id::text, status, dispatch_count, stop_reason
    from private.mia_experiment
    where id in (
      ${HARBOR_EXPERIMENT_ID}::uuid,
      ${m42}::uuid,
      ${m43}::uuid,
      ${m45}::uuid
    )
    order by id
  `;
}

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
