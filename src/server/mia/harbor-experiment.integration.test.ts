import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";
import {
  HARBOR_EXPERIMENT_EVIDENCE_ID,
  HARBOR_EXPERIMENT_ID,
  HARBOR_EXPERIMENT_OWNER_ID,
} from "./harbor-experiment";

const liveUrl = process.env.MEDIAIQ_HARBOR_EXPERIMENT_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const foreignOwner = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const requestId = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const experimentMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql", import.meta.url),
  "utf8",
);
const approvalMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261209211500_approve_harbor_experiment.sql", import.meta.url),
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

describe("Harbor experiment approval on disposable PostgreSQL 17", () => {
  it("creates the approved experiment through the session function and authorizes one slot", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:harbor-experiment. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.ok(url.hostname === "127.0.0.1" || url.hostname === "localhost");
    assert.equal(blockedPorts.has(port), false);
    assert.equal(port, 55437);
    assert.equal(approvalMigration.includes("fetch("), false);

    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await installSchema(sql);
      await sql.unsafe(experimentMigration);
      await sql.unsafe(`
        grant usage, create on schema public to mediaiq_evidence_owner;
        grant usage, create on schema private to mediaiq_evidence_owner;
      `);
      await sql.begin(async (tx) => {
        await tx.unsafe("set local role mediaiq_evidence_owner");
        await tx.unsafe(approvalMigration);
      });
      await sql.unsafe(`
        revoke create on schema public from mediaiq_evidence_owner;
        revoke create on schema private from mediaiq_evidence_owner;
      `);
      const [createPublic] = await sql<{ allowed: boolean }[]>`
        select has_schema_privilege('mediaiq_evidence_owner', 'public', 'create') as allowed
      `;
      const [createPrivate] = await sql<{ allowed: boolean }[]>`
        select has_schema_privilege('mediaiq_evidence_owner', 'private', 'create') as allowed
      `;
      const [insertAllowed] = await sql<{ allowed: boolean }[]>`
        select has_table_privilege('authenticated', 'private.mia_experiment', 'insert') as allowed
      `;
      const [ownerExecute] = await sql<{ allowed: boolean }[]>`
        select has_function_privilege('authenticated', 'public.approve_harbor_experiment()', 'execute') as allowed
      `;
      const [anonExecute] = await sql<{ allowed: boolean }[]>`
        select has_function_privilege('anon', 'public.approve_harbor_experiment()', 'execute') as allowed
      `;
      const [writerExecute] = await sql<{ allowed: boolean }[]>`
        select has_function_privilege('mediaiq_evidence_writer', 'public.approve_harbor_experiment()', 'execute') as allowed
      `;
      const [privateExecute] = await sql<{ allowed: boolean }[]>`
        select has_function_privilege('authenticated', 'private.approve_harbor_experiment()', 'execute') as allowed
      `;
      assert.equal(createPublic?.allowed, false);
      assert.equal(createPrivate?.allowed, false);
      assert.equal(insertAllowed?.allowed, false);
      assert.equal(ownerExecute?.allowed, true);
      assert.equal(anonExecute?.allowed, false);
      assert.equal(writerExecute?.allowed, false);
      assert.equal(privateExecute?.allowed, false);

      await sql.unsafe(`
        alter table private.campaign_evidence enable row level security;
        alter table private.campaign_evidence force row level security;
        create policy campaign_evidence_owner_select
          on private.campaign_evidence
          for select
          to mediaiq_evidence_owner
          using (owner_id = (select private.current_session_owner()));
        create policy campaign_evidence_owner_update
          on private.campaign_evidence
          for update
          to mediaiq_evidence_owner
          using (owner_id = (select private.current_session_owner()))
          with check (owner_id = (select private.current_session_owner()));
      `);

      const missing = await approve(sql, HARBOR_EXPERIMENT_OWNER_ID);
      assert.equal(missing.result_code, "evidence_not_found");
      assert.equal(await experimentCount(sql), 0);

      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id)
        values ('${HARBOR_EXPERIMENT_EVIDENCE_ID}', '${HARBOR_EXPERIMENT_OWNER_ID}');
      `);
      const created = await approve(sql, HARBOR_EXPERIMENT_OWNER_ID);
      assert.equal(created.result_code, "approved");
      assert.equal(created.experiment_id, HARBOR_EXPERIMENT_ID);
      assert.equal(created.status, "approved");
      assert.equal(created.dispatch_count, 0);
      const [row] = await sql<{
        owner_id: string;
        evidence_id: string;
        max_dispatches: number;
        max_usd: string;
        provider: string;
        model: string;
        endpoint: string;
      }[]>`
        select owner_id::text, evidence_id::text, max_dispatches, max_usd::text,
          provider, model, endpoint
        from private.mia_experiment
        where id = ${HARBOR_EXPERIMENT_ID}::uuid
      `;
      assert.equal(row?.owner_id, HARBOR_EXPERIMENT_OWNER_ID);
      assert.equal(row?.evidence_id, HARBOR_EXPERIMENT_EVIDENCE_ID);
      assert.equal(row?.max_dispatches, 3);
      assert.equal(row?.max_usd, "0.01");
      assert.equal(row?.provider, "openai");
      assert.equal(row?.model, "gpt-6-luna");
      assert.equal(row?.endpoint, "https://api.openai.com/v1/responses");

      const duplicate = await approve(sql, HARBOR_EXPERIMENT_OWNER_ID);
      assert.equal(duplicate.result_code, "already_approved");
      assert.equal(duplicate.experiment_id, HARBOR_EXPERIMENT_ID);
      assert.equal(await experimentCount(sql), 1);

      const foreign = await approve(sql, foreignOwner);
      assert.equal(foreign.result_code, "owner_mismatch");
      assert.equal(foreign.experiment_id, null);
      assert.equal(await experimentCount(sql), 1);

      await assert.rejects(
        () => approve(sql, ""),
        /authenticated session is required/,
      );
      assert.equal(await experimentCount(sql), 1);

      await assert.rejects(
        () => sql.unsafe(`
          set role authenticated;
          insert into private.mia_experiment (
            id, owner_id, evidence_id, status, max_dispatches, max_usd, provider, model, endpoint
          ) values (
            'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',
            '${HARBOR_EXPERIMENT_OWNER_ID}',
            '${HARBOR_EXPERIMENT_EVIDENCE_ID}',
            'approved', 3, 0.01, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'
          );
        `),
      );
      await sql.unsafe("reset role");
      assert.equal(await experimentCount(sql), 1);

      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, question_text
        ) values (
          '${requestId}',
          '${HARBOR_EXPERIMENT_OWNER_ID}',
          '${HARBOR_EXPERIMENT_EVIDENCE_ID}',
          'evidence_question',
          'validating',
          'What is the spend for Harbor?'
        );
      `);
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${HARBOR_EXPERIMENT_OWNER_ID}', false)`);
      const [authorized] = await sql<{ authorized: boolean; result_code: string }[]>`
        select authorized, result_code
        from public.authorize_experiment_dispatch(${requestId}::uuid)
      `;
      assert.equal(authorized?.result_code, "authorized");
      assert.equal(authorized?.authorized, true);
      const [after] = await sql<{ status: string; dispatch_count: number; exact_reservation: boolean }[]>`
        select experiment.status, experiment.dispatch_count, dispatch.reserved_usd = 0.00055 as exact_reservation
        from private.mia_experiment as experiment
        join private.mia_experiment_dispatch as dispatch
          on dispatch.experiment_id = experiment.id
        where experiment.id = ${HARBOR_EXPERIMENT_ID}::uuid
      `;
      assert.equal(after?.status, "active");
      assert.equal(after?.dispatch_count, 1);
      assert.equal(after?.exact_reservation, true);
      assert.equal(await experimentCount(sql), 1);
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});

async function approve(
  sql: postgres.Sql,
  ownerId: string,
): Promise<{ result_code: string; experiment_id: string | null; status: string | null; dispatch_count: number | null }> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', true)`);
    const [row] = await tx.unsafe<{
      result_code: string;
      experiment_id: string | null;
      status: string | null;
      dispatch_count: number | null;
    }[]>(`select result_code, experiment_id::text, status, dispatch_count from public.approve_harbor_experiment()`);
    assert.ok(row);
    return row;
  });
}

async function experimentCount(sql: postgres.Sql): Promise<number> {
  const [row] = await sql<{ count: number }[]>`select count(*)::integer as count from private.mia_experiment`;
  return row?.count ?? 0;
}

async function installSchema(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    do $$
    begin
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
    end
    $$;
    create schema if not exists auth;
    create schema if not exists private;
    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), ''::text)::uuid
    $$;
    create or replace function private.current_session_owner()
    returns uuid
    language sql
    stable
    security definer
    set search_path = ''
    as $$
      select auth.uid()
    $$;
    grant usage on schema private to mediaiq_evidence_owner;
    grant execute on function private.current_session_owner() to mediaiq_evidence_owner;
    create table private.campaign_evidence (
      id uuid primary key,
      owner_id uuid not null,
      latest_question text,
      latest_answer text,
      latest_exchange_at timestamptz
    );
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
      completed_at timestamptz
    );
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
      primary key (accounting_ref, attempt_number)
    );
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
    );
    create table private.mia_approved_provider (
      singleton boolean primary key default true,
      provider text not null,
      model text not null,
      constraint mia_approved_provider_singleton_check check (singleton = true)
    );
    insert into private.mia_test_budget (
      singleton, php_ceiling, php_reserved, php_spent, php_hold,
      usd_ceiling, usd_reserved, usd_spent, usd_hold,
      max_input_tokens, max_output_tokens,
      php_per_million_uncached_input, php_per_million_cached_input, php_per_million_output,
      usd_per_million_uncached_input, usd_per_million_cached_input, usd_per_million_output
    ) values (
      true, 500, 0, 0, 0,
      8, 0, 0, 0,
      3000, 500,
      28, 2.8, 140,
      0.10, 0.01, 0.50
    );
    insert into private.mia_approved_provider (singleton, provider, model)
    values (true, 'openai', 'gpt-6-luna');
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
    language sql
    security definer
    set search_path = ''
    as $$
      select claimed.authorized, claimed.provider, claimed.model
      from private.claim_mia_dispatch(
        (select private.current_session_owner()),
        p_request_id
      ) as claimed
    $$;
    grant execute on function public.claim_mia_dispatch(uuid) to authenticated;
  `);
}
