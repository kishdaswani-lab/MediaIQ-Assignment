import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_SUMMARY_ATTEMPT_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const fingerprint = "ab".repeat(32);
const refusal = "That response could not be checked against the saved evidence.";
const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261213120000_summary_attempt_supersession.sql", import.meta.url),
  "utf8",
);

const evidence = {
  refused: "11111111-1111-4111-8111-111111111111",
  ambiguous: "22222222-2222-4222-8222-222222222222",
  unknown: "33333333-3333-4333-8333-333333333333",
  pending: "44444444-4444-4444-8444-444444444444",
  timeout: "55555555-5555-4555-8555-555555555555",
  reconciliation: "66666666-6666-4666-8666-666666666666",
  notSent: "77777777-7777-4777-8777-777777777777",
  completed: "88888888-8888-4888-8888-888888888888",
  exhausted: "99999999-9999-4999-8999-999999999999",
  concurrent: "12121212-1212-4121-8121-121212121212",
} as const;

describe("summary attempt supersession on disposable PostgreSQL 17", () => {
  it("keeps a refused summary and opens one replacement under the database constraint", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:summary-attempt. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    assert.equal(blockedPorts.has(Number(url.port)), false);
    assert.equal(Number(url.port), 55441);
    assert.equal(migration.includes("80567983-9cd9-4716-b4e1-454985f19d74"), false);
    assert.equal(migration.includes("94ee254e-6a6f-4744-bdbd-7edef500e984"), false);
    assert.equal(migration.includes("4852aa22-bfb4-49ed-8bbb-a487e6be8f66"), false);
    assert.equal(migration.includes("6766c87f-07ca-4b0b-8bcb-f5f4d65d5016"), false);
    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    const other = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await installSchema(sql);
      await seed(sql);
      const beforeRollback = await sql<{ summary_count: string; rendered_text: string }[]>`
        select count(*)::text as summary_count, max(rendered_text) as rendered_text
        from private.mia_request
        where request_type = 'performance_summary'
          and evidence_id = ${evidence.refused}::uuid
      `;
      await assert.rejects(
        sql.begin(async (tx) => {
          await tx.unsafe(migration);
          await tx.unsafe("do $$ begin raise exception 'forced migration rollback'; end $$");
        }),
        /forced migration rollback/,
      );
      const rolledBack = await sql<{
        summary_count: string;
        rendered_text: string;
        attempt_open_column: string | null;
        old_index: string | null;
        request_trigger: boolean;
        usage_trigger: boolean;
      }[]>`
        select
          (select count(*)::text from private.mia_request
            where request_type = 'performance_summary'
              and evidence_id = ${evidence.refused}::uuid) as summary_count,
          (select rendered_text from private.mia_request
            where id = 'abababab-abab-4aba-8aba-abababababab') as rendered_text,
          (select column_name from information_schema.columns
            where table_schema = 'private' and table_name = 'mia_request' and column_name = 'attempt_open') as attempt_open_column,
          to_regclass('private.mia_request_one_summary_per_evidence_idx')::text as old_index,
          has_table_privilege('mediaiq_evidence_owner', 'private.mia_request', 'trigger') as request_trigger,
          has_table_privilege('mediaiq_evidence_owner', 'private.mia_usage', 'trigger') as usage_trigger
      `;
      assert.equal(rolledBack[0]?.summary_count, beforeRollback[0]?.summary_count);
      assert.equal(rolledBack[0]?.rendered_text, refusal);
      assert.equal(rolledBack[0]?.attempt_open_column, null);
      assert.equal(rolledBack[0]?.old_index, 'private.mia_request_one_summary_per_evidence_idx');
      assert.equal(rolledBack[0]?.request_trigger, false);
      assert.equal(rolledBack[0]?.usage_trigger, false);

      await sql.unsafe(migration);
      await installPolicies(sql);
      const triggerState = await sql<{
        request_trigger: boolean;
        usage_trigger: boolean;
        function_owner: string;
        request_trigger_name: string | null;
        usage_trigger_name: string | null;
      }[]>`
        select
          has_table_privilege('mediaiq_evidence_owner', 'private.mia_request', 'trigger') as request_trigger,
          has_table_privilege('mediaiq_evidence_owner', 'private.mia_usage', 'trigger') as usage_trigger,
          (
            select pg_catalog.pg_get_userbyid(proowner)
            from pg_catalog.pg_proc
            join pg_catalog.pg_namespace on pg_namespace.oid = pg_proc.pronamespace
            where pg_namespace.nspname = 'private'
              and pg_proc.proname = 'assign_summary_attempt_open'
          ) as function_owner,
          (
            select tgname from pg_catalog.pg_trigger
            where tgname = 'mia_request_assign_attempt_open'
          ) as request_trigger_name,
          (
            select tgname from pg_catalog.pg_trigger
            where tgname = 'mia_usage_refresh_summary_attempt'
          ) as usage_trigger_name
      `;
      assert.equal(triggerState[0]?.request_trigger, false);
      assert.equal(triggerState[0]?.usage_trigger, false);
      assert.equal(triggerState[0]?.function_owner, 'mediaiq_evidence_owner');
      assert.equal(triggerState[0]?.request_trigger_name, 'mia_request_assign_attempt_open');
      assert.equal(triggerState[0]?.usage_trigger_name, 'mia_usage_refresh_summary_attempt');

      const original = await sql<{
        state: string;
        rendered_text: string;
        attempt_open: boolean;
        actual_cost: string;
        dispatch_count: number;
      }[]>`
        select request.state, request.rendered_text, request.attempt_open,
          usage.actual_cost::text, experiment.dispatch_count
        from private.mia_request as request
        join private.mia_usage as usage on usage.accounting_ref = request.id
        join private.mia_experiment as experiment
          on experiment.evidence_id = request.evidence_id
         and experiment.status = 'approved'
        where request.evidence_id = ${evidence.refused}::uuid
      `;
      assert.equal(original[0]?.state, "refused");
      assert.equal(original[0]?.rendered_text, refusal);
      assert.equal(original[0]?.attempt_open, false);
      assert.equal(original[0]?.actual_cost, "0.0001112");
      assert.equal(original[0]?.dispatch_count, 0);

      await session(sql, ownerA);
      const reread = await openSummary(sql, evidence.refused);
      assert.equal(reread.result_code, "closed");
      assert.equal(reread.request_id, "abababab-abab-4aba-8aba-abababababab");

      const replacement = await begin(sql, evidence.refused);
      assert.equal(replacement.result_code, "created");
      assert.notEqual(replacement.request_id, reread.request_id);
      const rows = await sql<{ id: string; state: string; rendered_text: string | null; attempt_open: boolean }[]>`
        select id::text, state, rendered_text, attempt_open
        from private.mia_request
        where evidence_id = ${evidence.refused}::uuid
        order by created_at
      `;
      assert.equal(rows.length, 2);
      assert.equal(rows[0]?.id, "abababab-abab-4aba-8aba-abababababab");
      assert.equal(rows[0]?.state, "refused");
      assert.equal(rows[0]?.rendered_text, refusal);
      assert.equal(rows[0]?.attempt_open, false);
      assert.equal(rows[1]?.id, replacement.request_id);
      assert.equal(rows[1]?.state, "validating");
      assert.equal(rows[1]?.attempt_open, true);
      const reloaded = await openSummary(sql, evidence.refused);
      assert.equal(reloaded.result_code, "unchanged");
      assert.equal(reloaded.request_id, replacement.request_id);
      assert.equal(reloaded.state, "validating");
      const replacementUsage = await sql<{ count: string }[]>`
        select count(*)::text as count from private.mia_usage where accounting_ref = ${replacement.request_id}::uuid
      `;
      assert.equal(replacementUsage[0]?.count, "0");
      const again = await begin(sql, evidence.refused);
      assert.equal(again.result_code, "attempt_open");
      assert.equal(again.request_id, replacement.request_id);
      const openCount = await sql<{ count: string }[]>`
        select count(*)::text as count
        from private.mia_request
        where evidence_id = ${evidence.refused}::uuid and attempt_open
      `;
      assert.equal(openCount[0]?.count, "1");

      await session(sql, ownerA);
      await session(other, ownerA);
      const [first, second] = await Promise.all([
        begin(sql, evidence.concurrent),
        begin(other, evidence.concurrent),
      ]);
      const codes = [first.result_code, second.result_code].sort();
      assert.deepEqual(codes, ["attempt_open", "created"]);
      assert.equal(first.request_id, second.request_id);
      const concurrentOpen = await sql<{ count: string }[]>`
        select count(*)::text as count
        from private.mia_request
        where evidence_id = ${evidence.concurrent}::uuid and attempt_open
      `;
      assert.equal(concurrentOpen[0]?.count, "1");

      assert.equal((await begin(sql, evidence.pending)).result_code, "attempt_open");
      assert.equal((await begin(sql, evidence.timeout)).result_code, "attempt_open");
      assert.equal((await begin(sql, evidence.reconciliation)).result_code, "attempt_open");
      assert.equal((await begin(sql, evidence.ambiguous)).result_code, "attempt_open");
      assert.equal((await begin(sql, evidence.unknown)).result_code, "attempt_open");
      assert.equal((await begin(sql, evidence.exhausted)).result_code, "not_eligible");
      const notSent = await begin(sql, evidence.notSent);
      assert.equal(notSent.result_code, "created");
      const completed = await begin(sql, evidence.completed);
      assert.equal(completed.result_code, "created");
      const preserved = await sql<{ state: string; rendered_text: string; actual_cost: string }[]>`
        select request.state, request.rendered_text, usage.actual_cost::text
        from private.mia_request as request
        join private.mia_usage as usage on usage.accounting_ref = request.id
        where request.evidence_id = ${evidence.completed}::uuid
          and request.state = 'completed'
      `;
      assert.equal(preserved[0]?.rendered_text, "Saved summary");
      assert.equal(preserved[0]?.actual_cost, "0.0000621");
      await sql.unsafe(`
        update private.mia_usage
        set billing_status = 'unknown'
        where accounting_ref = '03030303-0303-4030-8030-030303030303'
      `);
      const refreshed = await sql<{ attempt_open: boolean; state: string; rendered_text: string }[]>`
        select attempt_open, state, rendered_text
        from private.mia_request
        where id = '03030303-0303-4030-8030-030303030303'
      `;
      assert.equal(refreshed[0]?.state, "refused");
      assert.equal(refreshed[0]?.rendered_text, refusal);
      assert.equal(refreshed[0]?.attempt_open, true);
      const stillRevoked = await sql<{ request_trigger: boolean; usage_trigger: boolean }[]>`
        select has_table_privilege('mediaiq_evidence_owner', 'private.mia_request', 'trigger') as request_trigger,
          has_table_privilege('mediaiq_evidence_owner', 'private.mia_usage', 'trigger') as usage_trigger
      `;
      assert.equal(stillRevoked[0]?.request_trigger, false);
      assert.equal(stillRevoked[0]?.usage_trigger, false);

      await session(sql, ownerB);
      const foreign = await begin(sql, evidence.refused);
      assert.equal(foreign.result_code, "not_found");
      const still = await sql<{ count: string }[]>`
        select count(*)::text as count from private.mia_request where evidence_id = ${evidence.refused}::uuid
      `;
      assert.equal(still[0]?.count, "2");
      const spent = await sql<{ dispatch_count: number }[]>`
        select dispatch_count from private.mia_experiment
        where evidence_id = ${evidence.refused}::uuid and status = 'approved'
      `;
      assert.equal(spent[0]?.dispatch_count, 0);
    } finally {
      await sql.end();
      await other.end();
    }
  });
});

async function session(sql: postgres.Sql, ownerId: string): Promise<void> {
  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', false)`);
}

async function openSummary(sql: postgres.Sql, evidenceId: string): Promise<{ request_id: string; state: string; result_code: string }> {
  const [row] = await sql<{ request_id: string; state: string; result_code: string }[]>`
    select request_id::text, state, result_code
    from public.open_mia_request(${evidenceId}::uuid, 'performance_summary', ${crypto.randomUUID()}, ${fingerprint}, null)
  `;
  assert.ok(row);
  return row;
}

async function begin(sql: postgres.Sql, evidenceId: string): Promise<{ request_id: string | null; state: string | null; result_code: string }> {
  const [row] = await sql<{ request_id: string | null; state: string | null; result_code: string }[]>`
    select request_id::text, state, result_code
    from public.begin_summary_replacement(${evidenceId}::uuid, ${crypto.randomUUID()}, ${fingerprint})
  `;
  assert.ok(row);
  return row;
}

async function installSchema(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    create role mediaiq_evidence_owner nologin noinherit nobypassrls;
    create role mediaiq_evidence_writer nologin noinherit nobypassrls;
    create role authenticated nologin;
    create role anon nologin;
    create role service_role nologin;
    create schema private;
    grant usage on schema private, public to mediaiq_evidence_owner, authenticated;
    create function private.current_session_owner() returns uuid
    language sql stable set search_path = ''
    as $$ select nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table private.campaign_evidence (
      id uuid primary key,
      owner_id uuid not null
    );
    create table private.mia_experiment (
      id uuid primary key,
      owner_id uuid not null,
      evidence_id uuid not null,
      purpose text,
      status text not null,
      dispatch_count integer not null,
      max_dispatches integer not null,
      max_usd numeric not null,
      provider text not null,
      model text not null,
      endpoint text not null
    );
    create table private.mia_request (
      id uuid primary key default gen_random_uuid(),
      owner_id uuid not null,
      evidence_id uuid not null references private.campaign_evidence (id),
      request_type text not null,
      state text not null,
      idempotency_key text not null,
      payload_fingerprint text not null,
      question_text text,
      rendered_text text,
      validated_references jsonb,
      failure_category text,
      created_at timestamptz not null default pg_catalog.now(),
      completed_at timestamptz,
      unique (owner_id, request_type, idempotency_key)
    );
    create unique index mia_request_one_summary_per_evidence_idx
      on private.mia_request (evidence_id)
      where request_type = 'performance_summary';
    create table private.mia_usage (
      accounting_ref uuid not null,
      owner_id uuid not null,
      attempt_number integer not null,
      provider text not null,
      model text not null,
      outcome text not null,
      billing_status text not null,
      actual_cost numeric,
      input_tokens integer,
      output_tokens integer,
      delivery_state text,
      primary key (accounting_ref, attempt_number)
    );
    create function private.mia_request_transition_guard()
    returns trigger language plpgsql set search_path = ''
    as $$
    begin
      if new.state = old.state then
        return new;
      end if;
      if old.state = 'submitted' and new.state = 'validating' then
        return new;
      end if;
      raise exception 'illegal mia request transition' using errcode = '23514';
    end;
    $$;
    create trigger mia_request_transition_guard
      before update on private.mia_request
      for each row execute function private.mia_request_transition_guard();
    alter table private.campaign_evidence owner to mediaiq_evidence_owner;
    alter table private.mia_experiment owner to mediaiq_evidence_owner;
    alter table private.mia_request owner to mediaiq_evidence_owner;
    alter table private.mia_usage owner to mediaiq_evidence_owner;
    alter table private.campaign_evidence enable row level security;
    alter table private.campaign_evidence force row level security;
    alter table private.mia_request enable row level security;
    alter table private.mia_request force row level security;
    alter table private.mia_usage enable row level security;
    alter table private.mia_usage force row level security;
    create policy evidence_session_owner on private.campaign_evidence
      for select to mediaiq_evidence_owner
      using (owner_id = (select private.current_session_owner()));
    create policy mia_request_owner_select on private.mia_request
      for select to mediaiq_evidence_owner
      using (owner_id = (select private.current_session_owner()));
    create policy mia_request_owner_update on private.mia_request
      for update to mediaiq_evidence_owner
      using (owner_id = (select private.current_session_owner()))
      with check (owner_id = (select private.current_session_owner()));
    create policy mia_usage_owner_select on private.mia_usage
      for select to mediaiq_evidence_owner
      using (owner_id = (select private.current_session_owner()));
    revoke trigger on table private.mia_request from mediaiq_evidence_owner;
    revoke trigger on table private.mia_usage from mediaiq_evidence_owner;
  `);
}

async function installPolicies(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    grant select, insert, update, delete on private.campaign_evidence, private.mia_experiment, private.mia_request to mediaiq_evidence_owner;
    grant select, insert, update on private.mia_usage to mediaiq_evidence_owner;
    alter table private.campaign_evidence enable row level security;
    alter table private.campaign_evidence force row level security;
    alter table private.mia_experiment enable row level security;
    alter table private.mia_experiment force row level security;
    alter table private.mia_request enable row level security;
    alter table private.mia_request force row level security;
    alter table private.mia_usage enable row level security;
    alter table private.mia_usage force row level security;
    create policy evidence_owner on private.campaign_evidence for all to mediaiq_evidence_owner
      using (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid)
      with check (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid);
    create policy experiment_owner on private.mia_experiment for all to mediaiq_evidence_owner
      using (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid)
      with check (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid);
    create policy request_owner on private.mia_request for all to mediaiq_evidence_owner
      using (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid)
      with check (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid);
    create policy usage_owner on private.mia_usage for all to mediaiq_evidence_owner
      using (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid)
      with check (owner_id = nullif(current_setting('mediaiq.evidence_owner_id', true), '')::uuid);
    create function public.open_mia_request(
      p_evidence_id uuid,
      p_request_type text,
      p_idempotency_key text,
      p_payload_fingerprint text,
      p_question_text text
    ) returns table (request_id uuid, state text, result_code text)
    language plpgsql security definer set search_path = ''
    as $$
    declare
      session_owner uuid := (select private.current_session_owner());
    begin
      if session_owner is null then
        raise exception 'authenticated session is required' using errcode = '28000';
      end if;
      return query
      select opened.request_id, opened.state, opened.result_code
      from private.open_mia_request(
        session_owner, p_evidence_id, p_request_type, p_idempotency_key, p_payload_fingerprint, p_question_text
      ) as opened;
    end;
    $$;
    alter function public.open_mia_request(uuid, text, text, text, text) owner to mediaiq_evidence_owner;
    grant execute on function public.open_mia_request(uuid, text, text, text, text) to authenticated;
  `);
}

async function seed(sql: postgres.Sql): Promise<void> {
  const approved = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5";
  await sql.unsafe(`
    insert into private.campaign_evidence (id, owner_id) values
      ('${evidence.refused}', '${ownerA}'),
      ('${evidence.ambiguous}', '${ownerA}'),
      ('${evidence.unknown}', '${ownerA}'),
      ('${evidence.pending}', '${ownerA}'),
      ('${evidence.timeout}', '${ownerA}'),
      ('${evidence.reconciliation}', '${ownerA}'),
      ('${evidence.notSent}', '${ownerA}'),
      ('${evidence.completed}', '${ownerA}'),
      ('${evidence.exhausted}', '${ownerA}'),
      ('${evidence.concurrent}', '${ownerA}');
    insert into private.mia_experiment (
      id, owner_id, evidence_id, purpose, status, dispatch_count, max_dispatches, max_usd, provider, model, endpoint
    ) values
      ('${approved}', '${ownerA}', '${evidence.refused}', 'summary', 'stopped', 1, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('10101010-1010-4101-8101-101010101010', '${ownerA}', '${evidence.refused}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('20202020-2020-4202-8202-202020202020', '${ownerA}', '${evidence.notSent}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('30303030-3030-4303-8303-303030303030', '${ownerA}', '${evidence.completed}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('40404040-4040-4404-8404-404040404040', '${ownerA}', '${evidence.exhausted}', 'summary', 'approved', 1, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('50505050-5050-4505-8505-505050505050', '${ownerA}', '${evidence.concurrent}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('60606060-6060-4606-8606-606060606060', '${ownerA}', '${evidence.ambiguous}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('70707070-7070-4707-8707-707070707070', '${ownerA}', '${evidence.unknown}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'),
      ('80808080-8080-4808-8808-808080808080', '${ownerA}', '${evidence.pending}', 'summary', 'approved', 0, 1, 0.00055, 'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses');
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, rendered_text, created_at
    ) values
      ('abababab-abab-4aba-8aba-abababababab', '${ownerA}', '${evidence.refused}', 'performance_summary', 'refused', 'old-refused', '${fingerprint}', '${refusal}', '2026-12-13 13:35:00+00'),
      ('bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc', '${ownerA}', '${evidence.ambiguous}', 'performance_summary', 'failed', 'old-ambiguous', '${fingerprint}', null, '2026-12-13 13:36:00+00'),
      ('cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd', '${ownerA}', '${evidence.unknown}', 'performance_summary', 'refused', 'old-unknown', '${fingerprint}', '${refusal}', '2026-12-13 13:37:00+00'),
      ('dededede-dede-4ded-8ded-dededededede', '${ownerA}', '${evidence.pending}', 'performance_summary', 'validating', 'old-pending', '${fingerprint}', null, '2026-12-13 13:38:00+00'),
      ('efefefef-efef-4efe-8efe-efefefefefef', '${ownerA}', '${evidence.timeout}', 'performance_summary', 'timed_out', 'old-timeout', '${fingerprint}', null, '2026-12-13 13:39:00+00'),
      ('f0f0f0f0-f0f0-40f0-80f0-f0f0f0f0f0f0', '${ownerA}', '${evidence.reconciliation}', 'performance_summary', 'reconciliation_required', 'old-recon', '${fingerprint}', null, '2026-12-13 13:40:00+00'),
      ('01010101-0101-4010-8010-010101010101', '${ownerA}', '${evidence.notSent}', 'performance_summary', 'failed', 'old-not-sent', '${fingerprint}', null, '2026-12-13 13:41:00+00'),
      ('02020202-0202-4020-8020-020202020202', '${ownerA}', '${evidence.completed}', 'performance_summary', 'completed', 'old-completed', '${fingerprint}', 'Saved summary', '2026-12-13 13:42:00+00'),
      ('03030303-0303-4030-8030-030303030303', '${ownerA}', '${evidence.exhausted}', 'performance_summary', 'refused', 'old-exhausted', '${fingerprint}', '${refusal}', '2026-12-13 13:43:00+00'),
      ('04040404-0404-4040-8040-040404040404', '${ownerA}', '${evidence.concurrent}', 'performance_summary', 'refused', 'old-concurrent', '${fingerprint}', '${refusal}', '2026-12-13 13:44:00+00');
    insert into private.mia_usage (
      accounting_ref, owner_id, attempt_number, provider, model, outcome, billing_status, actual_cost, input_tokens, output_tokens, delivery_state
    ) values
      ('abababab-abab-4aba-8aba-abababababab', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'refused', 'reported', 0.0001112, 417, 139, null),
      ('bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'failed', 'reported', 0, 0, 0, 'possibly_sent'),
      ('cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'refused', 'unknown', null, null, null, null),
      ('01010101-0101-4010-8010-010101010101', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'failed', 'reported', 0, 0, 0, 'not_sent'),
      ('02020202-0202-4020-8020-020202020202', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'completed', 'reported', 0.0000621, 100, 20, null),
      ('03030303-0303-4030-8030-030303030303', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'refused', 'reported', 0.0001112, 417, 139, null),
      ('04040404-0404-4040-8040-040404040404', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'refused', 'reported', 0.0001112, 417, 139, null);
  `);
}
