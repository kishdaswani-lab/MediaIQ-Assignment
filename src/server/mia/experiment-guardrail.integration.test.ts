import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";
import postgres from "postgres";

const disposableContainer = "mediaiq-experiment-guardrail-pg";

const liveUrl = process.env.MEDIAIQ_EXPERIMENT_GUARDRAIL_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const evidenceA = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const evidenceB = "dddddddd-dddd-4ddd-8ddd-ddddddddddd4";
const historicalUsage = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5";

const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql", import.meta.url),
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

type Decision = {
  authorized: boolean;
  provider: string | null;
  model: string | null;
  result_code: string;
};

type Sql = postgres.Sql;

describe("experiment dispatch guardrails on disposable PostgreSQL 17", () => {
  let sql: Sql;
  let closed = false;

  before(async () => {
    if (liveUrl === undefined) {
      return;
    }
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.ok(url.hostname === "127.0.0.1" || url.hostname === "localhost");
    assert.equal(blockedPorts.has(port), false);
    sql = postgres(liveUrl, { max: 4, onnotice: () => undefined });
    await installSchema(sql);
    const dumped = spawnSync("docker", [
      "exec",
      disposableContainer,
      "pg_dump",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "--schema=private",
      "--schema=auth",
      "-Fc",
      "-f",
      "/tmp/pre-experiment.dump",
    ], { encoding: "utf8" });
    assert.equal(dumped.status, 0, dumped.stderr);
    try {
      await sql.begin(async (tx) => {
        await tx.unsafe(migration);
        const [present] = await tx<{ name: string | null }[]>`
          select to_regclass('private.mia_experiment')::text as name
        `;
        assert.equal(present?.name, "private.mia_experiment");
        throw new Error("rollback-experiment-migration");
      });
    } catch (error) {
      assert.equal(error instanceof Error ? error.message : "", "rollback-experiment-migration");
    }
    const [removed] = await sql<{ name: string | null }[]>`
      select to_regclass('private.mia_experiment')::text as name
    `;
    assert.equal(removed?.name, null);
    await sql.unsafe(migration);
  });

  after(async () => {
    if (!closed) {
      await sql?.end({ timeout: 1 }).catch(() => undefined);
    }
  });

  it("rejects a fourth dispatch and keeps consumed slots", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111111", "approved", "0.01", 3);
    const requests = [
      "22222222-2222-4222-8222-222222222201",
      "22222222-2222-4222-8222-222222222202",
      "22222222-2222-4222-8222-222222222203",
      "22222222-2222-4222-8222-222222222204",
    ];
    for (const requestId of requests) {
      await addRequest(sql, requestId, evidenceA, ownerA, "validating");
    }

    const first = await authorize(sql, requests[0]);
    assert.equal(first.authorized, true);
    assert.equal(first.provider, "openai");
    assert.equal(first.model, "gpt-6-luna");
    assert.equal(first.result_code, "authorized");
    assert.equal(await countOf(sql), 1);
    assert.equal(await reservedMatchesPlanner(sql, requests[0]), true);

    const same = await authorize(sql, requests[0]);
    assert.equal(same.authorized, false);
    assert.equal(same.result_code, "already_dispatched");
    assert.equal(await countOf(sql), 1);

    const whileOpen = await authorize(sql, requests[1]);
    assert.equal(whileOpen.authorized, false);
    assert.equal(whileOpen.result_code, "reservation_already_open");
    assert.equal(await countOf(sql), 1);

    await settle(sql, requests[0], "0.00040", "completed", "reported");
    assert.equal(await countOf(sql), 1);
    assert.equal(await statusOf(sql), "active");

    const second = await authorize(sql, requests[1]);
    assert.equal(second.result_code, "authorized");
    await settle(sql, requests[1], "0.00055", "completed", "reported");
    const third = await authorize(sql, requests[2]);
    assert.equal(third.result_code, "authorized");
    assert.equal(await countOf(sql), 3);

    const fourthWhileThirdOpen = await authorize(sql, requests[3]);
    assert.equal(fourthWhileThirdOpen.authorized, false);
    assert.equal(fourthWhileThirdOpen.result_code, "dispatch_limit_reached");
    assert.equal(await countOf(sql), 3);

    await settle(sql, requests[2], "0.00055", "completed", "reported");
    assert.equal(await statusOf(sql), "completed");
    const restarted = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await restarted.unsafe(`select set_config('request.jwt.claim.sub', '${ownerA}', false)`);
      const fourth = await authorize(restarted, requests[3]);
      assert.equal(fourth.authorized, false);
      assert.equal(fourth.result_code, "experiment_stopped");
    } finally {
      await restarted.end({ timeout: 1 });
    }
    assert.equal(await countOf(sql), 3);
    const [usageRows] = await sql<{ count: string }[]>`
      select count(*)::text as count from private.mia_usage
      where accounting_ref in (
        ${requests[0]}::uuid, ${requests[1]}::uuid, ${requests[2]}::uuid, ${requests[3]}::uuid
      )
    `;
    assert.equal(usageRows?.count, "3");
  });

  it("keeps an unknown or failed dispatch consumed and stopped", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    const experimentId = "11111111-1111-4111-8111-111111111112";
    await seed(sql, evidenceA, experimentId, "approved", "0.01", 3);
    const failed = "22222222-2222-4222-8222-222222222211";
    const next = "22222222-2222-4222-8222-222222222212";
    await addRequest(sql, failed, evidenceA, ownerA, "validating");
    await addRequest(sql, next, evidenceA, ownerA, "validating");
    assert.equal((await authorize(sql, failed)).result_code, "authorized");
    await settle(sql, failed, null, "failed", "unknown");
    assert.equal(await statusOf(sql), "locked");
    assert.equal(await countOf(sql), 1);
    const [hold] = await sql<{ usd_reserved: string; actual_cost: string | null }[]>`
      select budget.usd_reserved::text, usage.actual_cost::text as actual_cost
      from private.mia_test_budget as budget
      cross join private.mia_usage as usage
      where usage.accounting_ref = ${failed}::uuid
    `;
    assert.notEqual(hold?.usd_reserved, "0");
    assert.equal(hold?.actual_cost, null);
    const retry = await authorize(sql, failed);
    assert.equal(retry.result_code, "already_dispatched");
    const later = await authorize(sql, next);
    assert.equal(later.result_code, "unknown_usage_reconciliation_required");
    assert.equal(await countOf(sql), 1);

    await sql.unsafe(`
      update private.mia_test_budget
      set php_reserved = 0, php_hold = 0, usd_reserved = 0, usd_hold = 0
      where singleton
    `);
    const afterRelease = await authorize(sql, next);
    assert.equal(afterRelease.result_code, "unknown_usage_reconciliation_required");
    assert.equal(await countOf(sql), 1);

    await addRequest(sql, "22222222-2222-4222-8222-222222222213", evidenceB, ownerA, "validating");
    await seed(sql, evidenceB, "11111111-1111-4111-8111-111111111113", "approved", "0.01", 3);
    const fresh = await authorize(sql, "22222222-2222-4222-8222-222222222213");
    assert.equal(fresh.result_code, "authorized");
    assert.equal(await countOf(sql, experimentId), 1);
  });

  it("stops when actual usage exceeds the reservation and does not clamp it", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111114", "approved", "0.01", 3);
    const requestId = "22222222-2222-4222-8222-222222222221";
    await addRequest(sql, requestId, evidenceA, ownerA, "validating");
    assert.equal((await authorize(sql, requestId)).result_code, "authorized");
    await settle(sql, requestId, "0.00090", "completed", "reported");
    const [saved] = await sql<{ exact: boolean }[]>`
      select actual_cost = 0.00090 as exact
      from private.mia_usage
      where accounting_ref = ${requestId}::uuid
    `;
    assert.equal(saved?.exact, true);
    assert.equal(await statusOf(sql), "stopped");
    assert.equal((await statusReason(sql)), "spend_above_reservation");
    assert.equal(await countOf(sql), 1);
  });

  it("enforces the USD cap from experiment spend and open reservations only", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    await sql.unsafe(`
      insert into private.mia_usage (
        accounting_ref, owner_id, attempt_number, provider, model,
        outcome, billing_status, actual_cost
      ) values (
        '${historicalUsage}', '${ownerA}', 1, 'openai', 'gpt-6-luna',
        'failed', 'unknown', null
      )
    `);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111115", "approved", "0.00055", 3);
    const requestId = "22222222-2222-4222-8222-222222222231";
    await addRequest(sql, requestId, evidenceA, ownerA, "validating");
    const atCap = await authorize(sql, requestId);
    assert.equal(atCap.result_code, "authorized");
    assert.equal(await countOf(sql), 1);

    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111116", "approved", "0.00054", 3);
    const overId = "22222222-2222-4222-8222-222222222232";
    await addRequest(sql, overId, evidenceA, ownerA, "validating");
    const over = await authorize(sql, overId);
    assert.equal(over.authorized, false);
    assert.equal(over.result_code, "spend_limit_reached");
    assert.equal(await countOf(sql), 0);
    assert.equal(await statusOf(sql), "stopped");
    const [usage] = await sql<{ count: string }[]>`
      select count(*)::text as count from private.mia_usage where accounting_ref = ${overId}::uuid
    `;
    assert.equal(usage?.count, "0");
  });

  it("rejects unapproved, expired, proposed, and pre-dispatch requests without a slot", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    const requestId = "22222222-2222-4222-8222-222222222241";
    await addRequest(sql, requestId, evidenceA, ownerA, "validating");
    assert.equal((await authorize(sql, requestId)).result_code, "experiment_not_approved");

    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111117", "proposed", "0.01", 3);
    assert.equal((await authorize(sql, requestId)).result_code, "experiment_not_approved");
    await sql.unsafe(`delete from private.mia_experiment`);

    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111118", "expired", "0.01", 3);
    assert.equal((await authorize(sql, requestId)).result_code, "invalid_experiment");
    await sql.unsafe(`delete from private.mia_experiment`);

    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111119", "approved", "0.01", 3);
    await sql.unsafe(`update private.mia_request set state = 'refused' where id = '${requestId}'`);
    assert.equal((await authorize(sql, requestId)).result_code, "invalid_experiment");
    assert.equal(await countOf(sql), 0);
    const [evidence] = await sql<{ latest_answer: string | null }[]>`
      select latest_answer from private.campaign_evidence where id = ${evidenceA}::uuid
    `;
    assert.equal(evidence?.latest_answer, null);
  });

  it("isolates owners and does not let one experiment spend another's slots", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    const experimentA = "11111111-1111-4111-8111-111111111121";
    const experimentB = "11111111-1111-4111-8111-111111111122";
    await seed(sql, evidenceA, experimentA, "approved", "0.01", 3, ownerA);
    await seed(sql, evidenceB, experimentB, "approved", "0.01", 3, ownerB);
    const requestA = "22222222-2222-4222-8222-222222222251";
    const requestB = "22222222-2222-4222-8222-222222222252";
    await addRequest(sql, requestA, evidenceA, ownerA, "validating");
    await addRequest(sql, requestB, evidenceB, ownerB, "validating");
    await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerB}', false)`);
    const foreign = await authorize(sql, requestA);
    assert.equal(foreign.result_code, "owner_mismatch");
    assert.equal(await countOf(sql, experimentA), 0);

    await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerA}', false)`);
    assert.equal((await authorize(sql, requestA)).result_code, "authorized");
    await settle(sql, requestA, "0.00010", "completed", "reported");
    await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerB}', false)`);
    assert.equal((await authorize(sql, requestB)).result_code, "authorized");
    assert.equal(await countOf(sql, experimentA), 1);
    assert.equal(await countOf(sql, experimentB), 1);

    await sql.unsafe("select set_config('request.jwt.claim.sub', '', false)");
    await assert.rejects(
      () => authorize(sql, requestB),
      (error: unknown) => (error as { code?: string }).code === "28000",
    );
    await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerA}', false)`);
    await assert.rejects(
      () => sql.unsafe("set role authenticated; select * from private.mia_experiment"),
      (error: unknown) => (error as { code?: string }).code === "42501",
    );
    await sql.unsafe("reset role");
    const [writer] = await sql<{ allowed: boolean }[]>`
      select has_function_privilege(
        'mediaiq_evidence_writer',
        'private.authorize_experiment_dispatch(uuid, uuid)',
        'execute'
      ) as allowed
    `;
    const [authenticated] = await sql<{ allowed: boolean }[]>`
      select has_function_privilege(
        'authenticated',
        'public.authorize_experiment_dispatch(uuid)',
        'execute'
      ) as allowed
    `;
    assert.equal(writer?.allowed, false);
    assert.equal(authenticated?.allowed, true);
    const [definition] = await sql<{ prosecdef: boolean; proconfig: string[] | null; owner: string }[]>`
      select prosecdef, proconfig, pg_catalog.pg_get_userbyid(proowner) as owner
      from pg_proc
      join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
      where nspname = 'private' and proname = 'authorize_experiment_dispatch'
    `;
    assert.equal(definition?.prosecdef, true);
    assert.equal(definition?.owner, "mediaiq_evidence_owner");
    assert.match((definition?.proconfig ?? []).join(","), /search_path=/);
  });

  it("does not allocate the same remaining slots twice", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111131", "approved", "0.01", 2);
    const first = "22222222-2222-4222-8222-222222222261";
    const second = "22222222-2222-4222-8222-222222222262";
    await addRequest(sql, first, evidenceA, ownerA, "validating");
    await addRequest(sql, second, evidenceA, ownerA, "validating");
    const left = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    const right = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const [one, two] = await Promise.all([
        left.begin((tx) => authorizeIn(tx, ownerA, first)),
        right.begin((tx) => authorizeIn(tx, ownerA, second)),
      ]);
      const codes = [one.result_code, two.result_code].sort();
      assert.deepEqual(codes, ["authorized", "reservation_already_open"]);
      assert.equal(await countOf(sql), 1);
    } finally {
      await left.end({ timeout: 1 });
      await right.end({ timeout: 1 });
    }

    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111132", "approved", "0.01", 1);
    const only = "22222222-2222-4222-8222-222222222263";
    const extra = "22222222-2222-4222-8222-222222222264";
    await addRequest(sql, only, evidenceA, ownerA, "validating");
    await addRequest(sql, extra, evidenceA, ownerA, "validating");
    const againLeft = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    const againRight = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const [one, two] = await Promise.all([
        againLeft.begin((tx) => authorizeIn(tx, ownerA, only)),
        againRight.begin((tx) => authorizeIn(tx, ownerA, extra)),
      ]);
      const codes = [one.result_code, two.result_code].sort();
      assert.deepEqual(codes, ["authorized", "dispatch_limit_reached"]);
      assert.equal(await countOf(sql), 1);
    } finally {
      await againLeft.end({ timeout: 1 });
      await againRight.end({ timeout: 1 });
    }

    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111133", "approved", "0.01", 3);
    await sql.unsafe(`
      update private.mia_experiment set dispatch_count = 3, status = 'active'
      where evidence_id = '${evidenceA}'
    `);
    const fullA = "22222222-2222-4222-8222-222222222265";
    const fullB = "22222222-2222-4222-8222-222222222266";
    await addRequest(sql, fullA, evidenceA, ownerA, "validating");
    await addRequest(sql, fullB, evidenceA, ownerA, "validating");
    const noneLeft = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    const noneRight = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const [one, two] = await Promise.all([
        noneLeft.begin((tx) => authorizeIn(tx, ownerA, fullA)),
        noneRight.begin((tx) => authorizeIn(tx, ownerA, fullB)),
      ]);
      assert.equal(one.result_code, "dispatch_limit_reached");
      assert.equal(two.result_code, "dispatch_limit_reached");
      assert.equal(await countOf(sql), 3);
    } finally {
      await noneLeft.end({ timeout: 1 });
      await noneRight.end({ timeout: 1 });
    }

    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111134", "approved", "0.01", 3);
    const duplicate = "22222222-2222-4222-8222-222222222267";
    await addRequest(sql, duplicate, evidenceA, ownerA, "validating");
    const dupLeft = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    const dupRight = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const [one, two] = await Promise.all([
        dupLeft.begin((tx) => authorizeIn(tx, ownerA, duplicate)),
        dupRight.begin((tx) => authorizeIn(tx, ownerA, duplicate)),
      ]);
      const codes = [one.result_code, two.result_code].sort();
      assert.deepEqual(codes, ["already_dispatched", "authorized"]);
      assert.equal(await countOf(sql), 1);
      const [usages] = await sql<{ count: string }[]>`
        select count(*)::text as count from private.mia_usage where accounting_ref = ${duplicate}::uuid
      `;
      assert.equal(usages?.count, "1");
    } finally {
      await dupLeft.end({ timeout: 1 });
      await dupRight.end({ timeout: 1 });
    }
  });

  it("keeps an equal reservation active and rejects a repeated question identity", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await reset(sql);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111141", "expired", "0.01", 3);
    await seed(sql, evidenceA, "11111111-1111-4111-8111-111111111142", "approved", "0.01", 3);
    const first = "22222222-2222-4222-8222-222222222271";
    const sameQuestion = "22222222-2222-4222-8222-222222222272";
    const different = "22222222-2222-4222-8222-222222222273";
    await addRequest(sql, first, evidenceA, ownerA, "validating", "What is the total spend?");
    await addRequest(sql, sameQuestion, evidenceA, ownerA, "validating", "What is the total spend?");
    await addRequest(sql, different, evidenceA, ownerA, "validating", "What is the clicks for the file?");
    assert.equal((await authorize(sql, first)).result_code, "authorized");
    await settle(sql, first, "0.00055", "completed", "reported");
    assert.equal(await statusOf(sql, "11111111-1111-4111-8111-111111111142"), "active");
    const repeated = await authorize(sql, sameQuestion);
    assert.equal(repeated.result_code, "already_dispatched");
    assert.equal(await countOf(sql, "11111111-1111-4111-8111-111111111142"), 1);
    assert.equal((await authorize(sql, different)).result_code, "authorized");
    await assert.rejects(
      () => sql.unsafe(`
        insert into private.mia_usage (
          accounting_ref, owner_id, attempt_number, provider, model, outcome, billing_status
        ) values (
          '${first}', '${ownerA}', 1, 'openai', 'gpt-6-luna', 'processing', 'unknown'
        )
      `),
      (error: unknown) => (error as { code?: string }).code === "23505",
    );
    const [claim] = await sql<{ allowed: boolean }[]>`
      select has_function_privilege('authenticated', 'public.claim_mia_dispatch(uuid)', 'execute') as allowed
    `;
    assert.equal(claim?.allowed, false);
    const [argumentsText] = await sql<{ identity: string }[]>`
      select pg_get_function_identity_arguments(pg_proc.oid) as identity
      from pg_proc
      join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
      where nspname = 'public' and proname = 'authorize_experiment_dispatch'
    `;
    assert.equal(argumentsText?.identity, "p_request_id uuid");
    await assert.rejects(
      () => sql.begin(async (tx) => {
        await tx.unsafe("set local role authenticated");
        await tx.unsafe(`select * from public.claim_mia_dispatch('${different}'::uuid)`);
      }),
      (error: unknown) => (error as { code?: string }).code === "42501",
    );
  });

  it("restores the pre-migration backup and reapplies the same migration file", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:experiment-guardrail. This skip is not a pass.");
      return;
    }
    await sql.end({ timeout: 1 });
    closed = true;
    const cleared = spawnSync("docker", [
      "exec",
      disposableContainer,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      "drop function if exists public.authorize_experiment_dispatch(uuid); drop schema if exists private cascade; drop schema if exists auth cascade;",
    ], { encoding: "utf8" });
    assert.equal(cleared.status, 0, cleared.stderr);
    const restored = spawnSync("docker", [
      "exec",
      disposableContainer,
      "pg_restore",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "--no-owner",
      "/tmp/pre-experiment.dump",
    ], { encoding: "utf8" });
    assert.equal(restored.status, 0, restored.stderr);
    const check = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const [gone] = await check<{ name: string | null }[]>`
        select to_regclass('private.mia_experiment')::text as name
      `;
      assert.equal(gone?.name, null);
      const [claim] = await check<{ name: string | null }[]>`
        select to_regprocedure('private.claim_mia_dispatch(uuid,uuid)')::text as name
      `;
      assert.equal(claim?.name, "private.claim_mia_dispatch(uuid,uuid)");
      await check.unsafe(migration);
      const [present] = await check<{ name: string | null }[]>`
        select to_regclass('private.mia_experiment')::text as name
      `;
      assert.equal(present?.name, "private.mia_experiment");
      const [allowed] = await check<{ allowed: boolean }[]>`
        select has_function_privilege('authenticated', 'public.claim_mia_dispatch(uuid)', 'execute') as allowed
      `;
      assert.equal(allowed?.allowed, false);
    } finally {
      await check.end({ timeout: 1 });
    }
  });
});

async function installSchema(sql: Sql): Promise<void> {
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
      true, 500, 0, 0.00368192, 0,
      8, 0, 0.0000523, 0,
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

async function reset(sql: Sql): Promise<void> {
  await sql.unsafe(`
    delete from private.mia_experiment_dispatch;
    delete from private.mia_usage;
    delete from private.mia_request;
    delete from private.mia_experiment;
    delete from private.campaign_evidence;
    update private.mia_test_budget
    set php_reserved = 0, php_hold = 0, php_spent = 0.00368192,
        usd_reserved = 0, usd_hold = 0, usd_spent = 0.0000523
    where singleton;
    select set_config('request.jwt.claim.sub', '${ownerA}', false);
  `);
}

async function seed(
  sql: Sql,
  evidenceId: string,
  experimentId: string,
  status: string,
  maxUsd: string,
  maxDispatches: number,
  ownerId = ownerA,
): Promise<void> {
  await sql.unsafe(`
    insert into private.campaign_evidence (id, owner_id)
    values ('${evidenceId}', '${ownerId}')
    on conflict (id) do nothing;
    insert into private.mia_experiment (
      id, owner_id, evidence_id, status, max_dispatches, max_usd, provider, model, endpoint
    ) values (
      '${experimentId}', '${ownerId}', '${evidenceId}', '${status}', ${maxDispatches}, ${maxUsd},
      'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'
    );
  `);
}

async function addRequest(
  sql: Sql,
  requestId: string,
  evidenceId: string,
  ownerId: string,
  state: string,
  question = requestId,
): Promise<void> {
  await sql.unsafe(`
    insert into private.campaign_evidence (id, owner_id)
    values ('${evidenceId}', '${ownerId}')
    on conflict (id) do nothing;
    insert into private.mia_request (id, owner_id, evidence_id, request_type, state, question_text)
    values ('${requestId}', '${ownerId}', '${evidenceId}', 'evidence_question', '${state}', '${question}');
  `);
}

async function authorize(sql: Sql, requestId: string): Promise<Decision> {
  const [row] = await sql.unsafe<Decision[]>(`
    select authorized, provider, model, result_code
    from public.authorize_experiment_dispatch('${requestId}'::uuid)
  `);
  assert.ok(row);
  return row;
}

async function authorizeIn(sql: postgres.TransactionSql, ownerId: string, requestId: string): Promise<Decision> {
  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerId}', true)`);
  const [row] = await sql.unsafe<Decision[]>(`
    select authorized, provider, model, result_code
    from public.authorize_experiment_dispatch('${requestId}'::uuid)
  `);
  assert.ok(row);
  return row;
}

async function settle(
  sql: Sql,
  requestId: string,
  actual: string | null,
  outcome: string,
  billing: string,
): Promise<void> {
  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerA}', false)`);
  const actualSql = actual === null ? "null" : actual;
  await sql.unsafe(`
    update private.mia_usage
    set outcome = '${outcome}',
        billing_status = '${billing}',
        actual_cost = ${actualSql},
        input_tokens = 10,
        cached_input_tokens = 0,
        output_tokens = 2
    where accounting_ref = '${requestId}'
  `);
  if (billing === "reported" || billing === "non_billable") {
    await sql.unsafe(`
      update private.mia_test_budget
      set php_reserved = 0, php_hold = 0, usd_reserved = 0, usd_hold = 0,
          usd_spent = usd_spent + coalesce(${actualSql}, 0)
      where singleton
    `);
  }
}

async function countOf(sql: Sql, experimentId?: string): Promise<number> {
  const filter = experimentId ? `where id = '${experimentId}'` : "";
  const [row] = await sql.unsafe<{ dispatch_count: number }[]>(`
    select coalesce(sum(dispatch_count), 0)::integer as dispatch_count
    from private.mia_experiment
    ${filter}
  `);
  return row?.dispatch_count ?? 0;
}

async function statusOf(sql: Sql, experimentId?: string): Promise<string> {
  const [row] = experimentId
    ? await sql<{ status: string }[]>`
      select status from private.mia_experiment where id = ${experimentId}::uuid
    `
    : await sql<{ status: string }[]>`
      select status from private.mia_experiment
      where evidence_id = ${evidenceA}::uuid
        and status in ('approved', 'active', 'stopped', 'locked', 'completed')
      order by created_at desc
      limit 1
    `;
  return row?.status ?? "";
}

async function statusReason(sql: Sql): Promise<string | null> {
  const [row] = await sql<{ stop_reason: string | null }[]>`
    select stop_reason from private.mia_experiment where evidence_id = ${evidenceA}::uuid
  `;
  return row?.stop_reason ?? null;
}

async function reservedMatchesPlanner(sql: Sql, requestId: string): Promise<boolean> {
  const [row] = await sql<{ exact: boolean }[]>`
    select reserved_usd = (
      (3000 * 0.10) + (500 * 0.50)
    ) / 1000000 as exact
    from private.mia_experiment_dispatch
    where request_id = ${requestId}::uuid
  `;
  return row?.exact === true;
}
