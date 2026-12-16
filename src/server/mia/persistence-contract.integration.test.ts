import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_PERSISTENCE_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const evidenceA = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const migration = new URL(
  "../../../supabase/migrations/20261122223000_mia_transport_diagnostics.sql",
  import.meta.url,
);

function outcomeFunction() {
  return functionText(migration, "create function private.record_mia_attempt_outcome(");
}

function readContextFunction() {
  return functionText(
    new URL("../../../supabase/migrations/20261122143000_mia_request_lifecycle.sql", import.meta.url),
    "create function private.read_mia_evidence_context(",
  );
}

function readRequestFunction() {
  return functionText(
    new URL("../../../supabase/migrations/20261122161000_refuse_validated_mia_question.sql", import.meta.url),
    "create function private.read_mia_request(",
  );
}

function functionText(file: URL, signature: string): string {
  const text = fs.readFileSync(file, "utf8");
  const start = text.indexOf(signature);
  const end = text.indexOf("$$;", start);
  assert.ok(start > 0 && end > start);
  return text.slice(start, end + 3);
}

describe("MIA persistence contract on disposable PostgreSQL 17", () => {
  it("persists a JSON array, rejects a JSON string, and keeps failed turns out of the exchange", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:persistence. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.ok(url.hostname === "127.0.0.1" || url.hostname === "localhost");
    assert.equal(blockedPorts.has(port), false);

    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await sql.unsafe("create schema if not exists private");
      await sql.unsafe(`
        create table private.campaign_evidence (
          id uuid primary key,
          owner_id uuid not null,
          latest_question text,
          latest_answer text,
          latest_exchange_at timestamptz
        )
      `);
      await sql.unsafe(`
        create table private.mia_request (
          id uuid primary key,
          owner_id uuid not null,
          evidence_id uuid not null references private.campaign_evidence (id),
          request_type text not null,
          state text not null,
          question_text text,
          rendered_text text,
          validated_references jsonb,
          failure_category text,
          completed_at timestamptz,
          constraint mia_request_references_check check (
            validated_references is null
            or pg_catalog.jsonb_typeof(validated_references) = 'array'
          )
        )
      `);
      await sql.unsafe(`
        create table private.mia_usage (
          accounting_ref uuid not null,
          owner_id uuid not null,
          attempt_number integer not null,
          provider text not null,
          model text not null,
          input_tokens integer,
          cached_input_tokens integer,
          output_tokens integer,
          other_billable_tokens integer,
          estimated_cost numeric,
          actual_cost numeric,
          latency_ms integer,
          outcome text not null,
          billing_status text not null,
          transport_outcome text,
          http_response_received boolean,
          http_status integer,
          provider_request_id text,
          usage_validated boolean,
          primary key (accounting_ref, attempt_number)
        )
      `);
      await sql.unsafe(`
        create table private.mia_test_budget (
          singleton boolean primary key,
          php_ceiling numeric not null,
          php_reserved numeric not null,
          php_spent numeric not null,
          php_hold numeric not null,
          usd_ceiling numeric not null,
          usd_reserved numeric not null,
          usd_spent numeric not null,
          usd_hold numeric not null,
          max_input_tokens integer not null,
          max_output_tokens integer not null,
          php_per_million_uncached_input numeric,
          php_per_million_cached_input numeric,
          php_per_million_output numeric,
          usd_per_million_uncached_input numeric,
          usd_per_million_cached_input numeric,
          usd_per_million_output numeric
        )
      `);
      await sql.unsafe(outcomeFunction());
      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id)
        values ('${evidenceA}', '${ownerA}')
      `);
      await sql.unsafe(`
        insert into private.mia_test_budget (
          singleton, php_ceiling, php_reserved, php_spent, php_hold,
          usd_ceiling, usd_reserved, usd_spent, usd_hold,
          max_input_tokens, max_output_tokens,
          php_per_million_uncached_input, php_per_million_cached_input, php_per_million_output,
          usd_per_million_uncached_input, usd_per_million_cached_input, usd_per_million_output
        ) values (
          true, 500, 1, 0, 1,
          8, 1, 0, 1,
          3000, 500,
          28, 2.8, 140,
          0.10, 0.01, 0.50
        )
      `);

      const references = [
        { metricId: "spend", dimension: "file", evidenceId: evidenceA },
        { metricId: "clicks", dimension: "file", evidenceId: evidenceA },
      ];
      const [budgetDiag] = await sql<{ diag: boolean | null; max_input: number }[]>`
        select (
          20 <= budget.max_input_tokens
          and 4 <= budget.max_output_tokens
        ) as diag, budget.max_input_tokens as max_input
        from private.mia_test_budget as budget
        where budget.singleton
      `;
      assert.equal(budgetDiag.diag, true, JSON.stringify(budgetDiag));
      const completedId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd4";
      await seed(sql, completedId, "processing");
      const completed = await record(sql, ownerA, completedId, {
        outcome: "completed",
        billing: "reported",
        input: 20,
        cached: 0,
        output: 4,
        other: null,
        latency: 12,
        rendered: "Spend for the file in USD was $20.00 USD.",
        references,
        failure: null,
        question: "What is the total spend across all campaigns?",
        answer: "Spend for the file in USD was $20.00 USD.",
        transport: "accepted",
        received: true,
        status: 200,
        requestId: "req_completed",
        validated: true,
      });
      assert.equal(completed.usage_updated, true);
      assert.equal(completed.request_state, "completed");
      const [stored] = await sql<{
        state: string;
        rendered_text: string;
        reference_type: string;
        reference_count: number;
        first_metric: string;
        input_tokens: number;
        cached_input_tokens: number;
        output_tokens: number;
        http_status: number;
        provider_request_id: string;
        actual_cost: string | null;
        usage_validated: boolean | null;
      }[]>`
        select request.state, request.rendered_text,
          pg_catalog.jsonb_typeof(request.validated_references) as reference_type,
          pg_catalog.jsonb_array_length(request.validated_references) as reference_count,
          request.validated_references->0->>'metricId' as first_metric,
          usage.input_tokens, usage.cached_input_tokens, usage.output_tokens,
          usage.http_status, usage.provider_request_id, usage.actual_cost::text,
          usage.usage_validated
        from private.mia_request as request
        join private.mia_usage as usage on usage.accounting_ref = request.id
        where request.id = ${completedId}::uuid
      `;
      assert.equal(stored.state, "completed");
      assert.equal(stored.rendered_text, "Spend for the file in USD was $20.00 USD.");
      assert.equal(stored.reference_type, "array");
      assert.equal(Number(stored.reference_count), 2);
      assert.equal(stored.first_metric, "spend");
      assert.equal(stored.usage_validated, true, JSON.stringify(stored));
      assert.equal(stored.input_tokens, 20);
      assert.equal(stored.output_tokens, 4);
      assert.equal(stored.cached_input_tokens, 0);
      assert.equal(stored.http_status, 200);
      assert.equal(stored.provider_request_id, "req_completed");
      assert.notEqual(stored.actual_cost, null);
      const [exchange] = await sql<{ latest_question: string }[]>`
        select latest_question from private.campaign_evidence where id = ${evidenceA}::uuid
      `;
      assert.equal(exchange.latest_question, "What is the total spend across all campaigns?");

      const repeated = await record(sql, ownerA, completedId, {
        outcome: "failed",
        billing: "unknown",
        input: 99,
        cached: 0,
        output: 9,
        other: null,
        latency: 1,
        rendered: "replacement",
        references: [],
        failure: "result_not_stored",
        question: "replacement?",
        answer: "replacement",
        transport: null,
        received: null,
        status: null,
        requestId: null,
        validated: true,
      });
      assert.equal(repeated.usage_updated, false);
      const [unchanged] = await sql<{ state: string; input_tokens: number }[]>`
        select request.state, usage.input_tokens
        from private.mia_request as request
        join private.mia_usage as usage on usage.accounting_ref = request.id
        where request.id = ${completedId}::uuid
      `;
      assert.equal(unchanged.state, "completed");
      assert.equal(unchanged.input_tokens, 20);

      await sql.unsafe(`
        update private.mia_test_budget
        set php_reserved = 1, php_spent = 0, php_hold = 1,
            usd_reserved = 1, usd_spent = 0, usd_hold = 1
      `);
      const failedId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5";
      await seed(sql, failedId, "processing");
      const failed = await record(sql, ownerA, failedId, {
        outcome: "failed",
        billing: "reported",
        input: 11,
        cached: 1,
        output: 3,
        other: null,
        latency: 3378,
        rendered: null,
        references: null,
        failure: "result_not_stored",
        question: "What is the total spend across all campaigns?",
        answer: "This must not become the follow-up.",
        transport: "accepted",
        received: true,
        status: 200,
        requestId: "req_failed_save",
        validated: true,
      });
      assert.equal(failed.usage_updated, true);
      assert.equal(failed.request_state, "failed");
      const [failedRow] = await sql<{
        state: string;
        rendered_text: string | null;
        failure_category: string;
        input_tokens: number;
        cached_input_tokens: number;
        output_tokens: number;
        http_status: number;
        provider_request_id: string;
        latest_question: string;
        latest_answer: string;
      }[]>`
        select request.state, request.rendered_text, request.failure_category,
          usage.input_tokens, usage.cached_input_tokens, usage.output_tokens,
          usage.http_status, usage.provider_request_id,
          evidence.latest_question, evidence.latest_answer
        from private.mia_request as request
        join private.mia_usage as usage on usage.accounting_ref = request.id
        join private.campaign_evidence as evidence on evidence.id = request.evidence_id
        where request.id = ${failedId}::uuid
      `;
      assert.equal(failedRow.state, "failed");
      assert.equal(failedRow.rendered_text, null);
      assert.equal(failedRow.failure_category, "result_not_stored");
      assert.equal(failedRow.input_tokens, 11);
      assert.equal(failedRow.cached_input_tokens, 1);
      assert.equal(failedRow.output_tokens, 3);
      assert.equal(failedRow.http_status, 200);
      assert.equal(failedRow.provider_request_id, "req_failed_save");
      assert.equal(failedRow.latest_question, "What is the total spend across all campaigns?");
      assert.equal(failedRow.latest_answer, "Spend for the file in USD was $20.00 USD.");

      const partialId = "ffffffff-ffff-4fff-8fff-fffffffffff6";
      await seed(sql, partialId, "processing");
      await record(sql, ownerA, partialId, {
        outcome: "failed",
        billing: "unknown",
        input: 5,
        cached: null,
        output: null,
        other: null,
        latency: 4,
        rendered: null,
        references: [],
        failure: "result_not_stored",
        question: null,
        answer: null,
        transport: "accepted",
        received: true,
        status: 200,
        requestId: null,
        validated: false,
      });
      const [partial] = await sql<{
        input_tokens: number;
        cached_input_tokens: number | null;
        output_tokens: number | null;
        actual_cost: string | null;
        billing_status: string;
        reference_type: string;
      }[]>`
        select usage.input_tokens, usage.cached_input_tokens, usage.output_tokens,
          usage.actual_cost::text, usage.billing_status,
          pg_catalog.jsonb_typeof(request.validated_references) as reference_type
        from private.mia_usage as usage
        join private.mia_request as request on request.id = usage.accounting_ref
        where usage.accounting_ref = ${partialId}::uuid
      `;
      assert.equal(partial.input_tokens, 5);
      assert.equal(partial.cached_input_tokens, null);
      assert.equal(partial.output_tokens, null);
      assert.equal(partial.actual_cost, null);
      assert.equal(partial.billing_status, "unknown");
      assert.equal(partial.reference_type, "array");

      const stringId = "99999999-9999-4999-8999-999999999997";
      await seed(sql, stringId, "processing");
      const stringCode = await fails(sql`
        select usage_updated
        from private.record_mia_attempt_outcome(
          ${ownerA}::uuid, ${stringId}::uuid, 1, 'failed', 'unknown',
          null, null, null, null, null, 1, null,
          to_jsonb('[{"metricId":"spend"}]'::text),
          'result_not_stored', null, null, null,
          null, null, null, null, false
        )
      `);
      assert.equal(stringCode, "22023");
      const [stringRow] = await sql<{ state: string; input_tokens: number | null }[]>`
        select request.state, usage.input_tokens
        from private.mia_request as request
        join private.mia_usage as usage on usage.accounting_ref = request.id
        where request.id = ${stringId}::uuid
      `;
      assert.equal(stringRow.state, "processing");
      assert.equal(stringRow.input_tokens, null);

      const objectCode = await fails(sql`
        select usage_updated
        from private.record_mia_attempt_outcome(
          ${ownerA}::uuid, ${stringId}::uuid, 1, 'failed', 'unknown',
          null, null, null, null, null, 1, null,
          '{"metricId":"spend"}'::jsonb,
          'result_not_stored', null, null, null,
          null, null, null, null, false
        )
      `);
      assert.equal(objectCode, "22023");

      const foreignId = "88888888-8888-4888-8888-888888888888";
      await seed(sql, foreignId, "processing");
      const foreignCode = await fails(record(sql, ownerB, foreignId, {
        outcome: "completed",
        billing: "reported",
        input: 1,
        cached: 0,
        output: 1,
        other: null,
        latency: 1,
        rendered: "foreign",
        references: [],
        failure: null,
        question: "foreign?",
        answer: "foreign",
        transport: "accepted",
        received: true,
        status: 200,
        requestId: "req_foreign",
        validated: true,
      }));
      assert.equal(foreignCode, "P0002");
      const [foreign] = await sql<{ state: string }[]>`
        select state from private.mia_request where id = ${foreignId}::uuid
      `;
      assert.equal(foreign.state, "processing");

      await sql.unsafe(`
        create function private.mia_request_transition_guard()
        returns trigger language plpgsql as $guard$
        begin
          if old.state = 'processing' and new.state in ('completed', 'refused', 'failed', 'timed_out', 'reconciliation_required') then
            return new;
          end if;
          if new.state = old.state then
            return new;
          end if;
          raise exception 'illegal mia request transition from % to %', old.state, new.state
            using errcode = '23514';
        end
        $guard$
      `);
      await sql.unsafe(`
        create trigger mia_request_transition_guard
        before update on private.mia_request
        for each row execute function private.mia_request_transition_guard()
      `);
      const illegal = await fails(sql.unsafe(
        `update private.mia_request set state = 'validating' where id = '${completedId}'`,
      ));
      assert.equal(illegal, "23514");
      const [stillCompleted] = await sql<{ state: string }[]>`
        select state from private.mia_request where id = ${completedId}::uuid
      `;
      assert.equal(stillCompleted.state, "completed");

      const evidenceB = "dddddddd-dddd-4ddd-8ddd-ddddddddddd4";
      const requestB = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee7";
      await sql.unsafe("alter table private.campaign_evidence add column if not exists summary jsonb");
      await sql.unsafe("alter table private.mia_request add column if not exists created_at timestamptz");
      await sql.unsafe(readContextFunction());
      await sql.unsafe(readRequestFunction());
      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id, summary, latest_question, latest_answer)
        values ('${evidenceB}', '${ownerB}', '{}'::jsonb, 'Owner B question', 'Owner B answer')
      `);
      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, rendered_text, created_at
        ) values (
          '${requestB}', '${ownerB}', '${evidenceB}', 'evidence_question', 'completed',
          'Clicks for the file was 300.', now()
        )
      `);
      const hiddenContext = await sql<{ id: string }[]>`
        select id from private.read_mia_evidence_context(${ownerA}::uuid, ${evidenceB}::uuid)
      `;
      const visibleContext = await sql<{ latest_answer: string }[]>`
        select latest_answer from private.read_mia_evidence_context(${ownerB}::uuid, ${evidenceB}::uuid)
      `;
      const hiddenRequest = await sql<{ rendered_text: string }[]>`
        select rendered_text from private.read_mia_request(${ownerA}::uuid, ${evidenceB}::uuid, ${requestB}::uuid)
      `;
      const visibleRequest = await sql<{ rendered_text: string }[]>`
        select rendered_text from private.read_mia_request(${ownerB}::uuid, ${evidenceB}::uuid, ${requestB}::uuid)
      `;
      assert.equal(hiddenContext.length, 0);
      assert.equal(hiddenRequest.length, 0);
      assert.equal(visibleContext[0]?.latest_answer, "Owner B answer");
      assert.equal(visibleRequest[0]?.rendered_text, "Clicks for the file was 300.");
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});

type Sql = ReturnType<typeof postgres>;

async function seed(sql: Sql, requestId: string, state: string) {
  await sql.unsafe(`
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, question_text
    ) values (
      '${requestId}', '${ownerA}', '${evidenceA}', 'evidence_question', '${state}',
      'What is the total spend across all campaigns?'
    )
  `);
  await sql.unsafe(`
    insert into private.mia_usage (
      accounting_ref, owner_id, attempt_number, provider, model, outcome, billing_status
    ) values (
      '${requestId}', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'processing', 'unknown'
    )
  `);
}

async function record(sql: Sql, ownerId: string, requestId: string, input: {
  outcome: string;
  billing: string;
  input: number | null;
  cached: number | null;
  output: number | null;
  other: number | null;
  latency: number | null;
  rendered: string | null;
  references: unknown[] | null;
  failure: string | null;
  question: string | null;
  answer: string | null;
  transport: string | null;
  received: boolean | null;
  status: number | null;
  requestId: string | null;
  validated: boolean | null;
}) {
  const references = input.references === null ? null : JSON.stringify(input.references);
  const [row] = await sql.unsafe<{ usage_updated: boolean; request_state: string | null }[]>(`
    select usage_updated, request_state
    from private.record_mia_attempt_outcome(
      $1::uuid,
      $2::uuid,
      1,
      $3,
      $4,
      $5,
      $6,
      $7,
      null,
      null,
      $8,
      $9,
      case when $10::text is null then null else ($10::text)::jsonb end,
      $11,
      $12,
      $13,
      $14,
      $15,
      $16,
      $17,
      $18,
      $19
    )
  `, [
    ownerId,
    requestId,
    input.outcome,
    input.billing,
    input.input,
    input.output,
    input.other,
    input.latency,
    input.rendered,
    references,
    input.failure,
    input.question,
    input.answer,
    input.cached,
    input.transport,
    input.received,
    input.status,
    input.requestId,
    input.validated,
  ]);
  return row;
}

async function fails(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "";
  } catch (error) {
    return typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  }
}
