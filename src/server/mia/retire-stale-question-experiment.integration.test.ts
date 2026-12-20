import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_RETIRE_QUESTION_TEST_URL;
const ownerA = "831a1842-7d9a-4a84-adcf-4768a1c54bfc";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const evidenceId = "501ee0b6-ce73-44ef-938b-7e1c30581e74";
const requestId = "34a0da51-bb6f-4a9a-91e6-93033b6d5592";
const experimentId = "0dffe0ab-4b9e-4048-98fb-a1c5878c2d8c";
const summaryExperimentId = "6d0d2f90-fe81-4f29-99d0-b26c20eda153";
const question = "which channel delivered more conversions?";
const fingerprint = "ab".repeat(32);
const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261219172932_retire_stale_refused_question_experiment.sql", import.meta.url),
  "utf8",
);

type Snapshot = {
  request: string;
  usage: string;
  dispatch: string;
  budget: string;
  provider: string;
  summary_experiment: string;
};

type MembershipSnapshot = {
  role_name: string;
  member_name: string;
  grantor_name: string;
  admin_option: boolean;
  inherit_option: boolean;
  set_option: boolean;
}[];

describe("stale refused question experiment retirement on an isolated stack", () => {
  it("keeps owner RLS, retires only the approved question experiment, and rolls back", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Set MEDIAIQ_RETIRE_QUESTION_TEST_URL to the isolated stack. This skip is not a pass.");
      return;
    }
    assertIsolatedTestUrl(liveUrl);
    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const membershipBefore = await membershipSnapshot(sql);
      try {
        try {
          await sql.begin(async (tx) => {
            await seed(tx);
            await assertOwnerVisibility(tx);
            const before = await snapshot(tx);
            await tx.unsafe(migration);
            assertMembershipAfterMigration(await membershipSnapshot(tx), membershipBefore);
            await assertRetired(tx);
            await assertSessionCleared(tx);
            const afterFirst = await experimentRow(tx);
            await tx.unsafe(migration);
            assertMembershipAfterMigration(await membershipSnapshot(tx), membershipBefore);
            const afterSecond = await experimentRow(tx);
            assert.deepEqual(afterSecond, afterFirst);
            await assertSessionCleared(tx);
            assert.deepEqual(await snapshot(tx), before);
            throw new Error("retire-question-success-rollback");
          });
        } catch (error) {
          assert.match(String(error), /retire-question-success-rollback/);
        }

        await sql.begin(async (tx) => {
          await seed(tx);
          await tx.unsafe(`
            update private.mia_experiment
            set max_usd = 0.00056
            where id = '${experimentId}'::uuid
          `);
          await tx.unsafe("savepoint before_failed_retirement");
          const before = await snapshot(tx);
          const failed = await experimentRow(tx);
          await assert.rejects(tx.unsafe(migration), /USD allowance is not 0\.00055/);
          await tx.unsafe("rollback to savepoint before_failed_retirement");
          await tx.unsafe("reset role");
          assert.deepEqual(await experimentRow(tx), failed);
          assert.equal(failed.status, "approved");
          assert.equal(failed.stop_reason, null);
          assert.deepEqual(await snapshot(tx), before);
          throw new Error("retire-question-precondition-clean-rollback");
        }).catch((error: unknown) => {
          assert.match(String(error), /retire-question-precondition-clean-rollback/);
        });
      } finally {
        await assertNoLeftovers(sql);
        assert.deepEqual(await membershipSnapshot(sql), membershipBefore);
      }
    } finally {
      await sql.end();
    }
  });
});

function assertIsolatedTestUrl(liveUrl: string): void {
  const url = new URL(liveUrl);
  assert.equal(url.protocol === "postgres:" || url.protocol === "postgresql:", true);
  assert.equal(url.hostname === "127.0.0.1" || url.hostname === "localhost", true);
  assert.equal(url.port, "55422");
}

function assertMembershipAfterMigration(
  after: MembershipSnapshot,
  before: MembershipSnapshot,
): void {
  assert.ok(after.length >= 1);
  for (const row of after) {
    assert.equal(row.role_name, "mediaiq_evidence_owner");
    assert.equal(row.set_option, false);
    assert.equal(row.inherit_option, false);
  }
  if (before.length === 0) {
    for (const row of after) {
      assert.equal(row.admin_option, false);
    }
    return;
  }
  assert.equal(after.length, before.length);
  for (const [index, previous] of before.entries()) {
    const current = after[index];
    assert.ok(current);
    assert.equal(current.member_name, previous.member_name);
    assert.equal(current.grantor_name, previous.grantor_name);
    assert.equal(current.admin_option, previous.admin_option);
  }
}

async function membershipSnapshot(sql: postgres.Sql | postgres.TransactionSql): Promise<MembershipSnapshot> {
  return sql<MembershipSnapshot>`
    select
      role_row.rolname as role_name,
      member_row.rolname as member_name,
      grantor_row.rolname as grantor_name,
      membership.admin_option,
      membership.inherit_option,
      membership.set_option
    from pg_catalog.pg_auth_members as membership
    join pg_catalog.pg_roles as role_row on role_row.oid = membership.roleid
    join pg_catalog.pg_roles as member_row on member_row.oid = membership.member
    join pg_catalog.pg_roles as grantor_row on grantor_row.oid = membership.grantor
    where role_row.rolname = 'mediaiq_evidence_owner'
      and member_row.rolname = current_user
    order by grantor_row.rolname, membership.admin_option, membership.inherit_option, membership.set_option
  `;
}

async function assertNoLeftovers(sql: postgres.Sql): Promise<void> {
  const leftover = await sql<{
    evidence_count: string;
    request_count: string;
    question_experiment_count: string;
    summary_experiment_count: string;
    user_count: string;
    dispatch_count: string;
    usage_count: string;
  }[]>`
    select
      (select count(*)::text from private.campaign_evidence where id = ${evidenceId}::uuid) as evidence_count,
      (select count(*)::text from private.mia_request where id = ${requestId}::uuid) as request_count,
      (select count(*)::text from private.mia_experiment where id = ${experimentId}::uuid) as question_experiment_count,
      (select count(*)::text from private.mia_experiment where id = ${summaryExperimentId}::uuid) as summary_experiment_count,
      (select count(*)::text from auth.users where id in (${ownerA}::uuid, ${ownerB}::uuid)) as user_count,
      (select count(*)::text from private.mia_experiment_dispatch
        where experiment_id in (${experimentId}::uuid, ${summaryExperimentId}::uuid)
           or request_id = ${requestId}::uuid) as dispatch_count,
      (select count(*)::text from private.mia_usage where accounting_ref = ${requestId}::uuid) as usage_count
  `;
  assert.equal(leftover[0]?.evidence_count, "0");
  assert.equal(leftover[0]?.request_count, "0");
  assert.equal(leftover[0]?.question_experiment_count, "0");
  assert.equal(leftover[0]?.summary_experiment_count, "0");
  assert.equal(leftover[0]?.user_count, "0");
  assert.equal(leftover[0]?.dispatch_count, "0");
  assert.equal(leftover[0]?.usage_count, "0");
}

async function seed(sql: postgres.TransactionSql): Promise<void> {
  await sql.unsafe(`
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values
      (
        '00000000-0000-0000-0000-000000000000',
        '${ownerA}',
        'authenticated',
        'authenticated',
        'retire-owner-a@retire-question-test.mediaiq.invalid',
        '',
        pg_catalog.now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{}'::jsonb,
        pg_catalog.now(),
        pg_catalog.now(),
        '',
        '',
        '',
        ''
      ),
      (
        '00000000-0000-0000-0000-000000000000',
        '${ownerB}',
        'authenticated',
        'authenticated',
        'retire-owner-b@retire-question-test.mediaiq.invalid',
        '',
        pg_catalog.now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        '{}'::jsonb,
        pg_catalog.now(),
        pg_catalog.now(),
        '',
        '',
        '',
        ''
      );
    insert into private.campaign_evidence (
      id, owner_id, source_text, summary, parser_version, calculation_version
    ) values (
      '${evidenceId}',
      '${ownerA}',
      'date,campaign,channel,spend,impressions,clicks',
      '{"parserVersion":"monday-csv-1","calculationVersion":"campaign-descriptive-1"}'::jsonb,
      'monday-csv-1',
      'campaign-descriptive-1'
    );
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text
    ) values (
      '${requestId}',
      '${ownerA}',
      '${evidenceId}',
      'evidence_question',
      'refused',
      'retire-stale-question',
      '${fingerprint}',
      '${question}'
    );
    insert into private.mia_experiment (
      id, owner_id, evidence_id, purpose, status, dispatch_count, max_dispatches, max_usd,
      provider, model, endpoint, stop_reason, permitted_question, approved_request_id
    ) values
      (
        '${summaryExperimentId}',
        '${ownerA}',
        '${evidenceId}',
        'summary',
        'stopped',
        1,
        1,
        0.00055,
        'openai',
        'gpt-6-luna',
        'https://api.openai.com/v1/responses',
        'request_failed',
        null,
        null
      ),
      (
        '${experimentId}',
        '${ownerA}',
        '${evidenceId}',
        'question',
        'approved',
        0,
        1,
        0.00055,
        'openai',
        'gpt-6-luna',
        'https://api.openai.com/v1/responses',
        null,
        '${question}',
        '${requestId}'
      );
  `);
}

async function assertOwnerVisibility(sql: postgres.TransactionSql): Promise<void> {
  await sql.unsafe("grant mediaiq_evidence_owner to current_user with set true, inherit false");
  await sql.unsafe("set role mediaiq_evidence_owner");
  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerA}', true)`);
  await sql.unsafe(`select set_config('mediaiq.evidence_owner_id', '${ownerA}', true)`);
  const visible = await sql<{ evidence_count: string; request_count: string; experiment_count: string }[]>`
    select
      (select count(*)::text from private.campaign_evidence where id = ${evidenceId}::uuid) as evidence_count,
      (select count(*)::text from private.mia_request where id = ${requestId}::uuid) as request_count,
      (select count(*)::text from private.mia_experiment where id = ${experimentId}::uuid) as experiment_count
  `;
  assert.equal(visible[0]?.evidence_count, "1");
  assert.equal(visible[0]?.request_count, "1");
  assert.equal(visible[0]?.experiment_count, "1");

  await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerB}', true)`);
  await sql.unsafe(`select set_config('mediaiq.evidence_owner_id', '${ownerB}', true)`);
  const hidden = await sql<{ evidence_count: string; request_count: string; experiment_count: string }[]>`
    select
      (select count(*)::text from private.campaign_evidence where id = ${evidenceId}::uuid) as evidence_count,
      (select count(*)::text from private.mia_request where id = ${requestId}::uuid) as request_count,
      (select count(*)::text from private.mia_experiment where id = ${experimentId}::uuid) as experiment_count
  `;
  assert.equal(hidden[0]?.evidence_count, "0");
  assert.equal(hidden[0]?.request_count, "0");
  assert.equal(hidden[0]?.experiment_count, "0");
  await sql.unsafe("reset role");
  await sql.unsafe("select set_config('request.jwt.claim.sub', '', true)");
  await sql.unsafe("select set_config('mediaiq.evidence_owner_id', '', true)");
}

async function snapshot(sql: postgres.TransactionSql): Promise<Snapshot> {
  const [row] = await sql<Snapshot[]>`
    select
      (select coalesce(jsonb_agg(to_jsonb(request_row) order by request_row.id), '[]'::jsonb)::text
        from private.mia_request as request_row
        where request_row.id = ${requestId}::uuid) as request,
      (select coalesce(jsonb_agg(to_jsonb(usage_row) order by usage_row.accounting_ref), '[]'::jsonb)::text
        from private.mia_usage as usage_row
        where usage_row.accounting_ref = ${requestId}::uuid) as usage,
      (select coalesce(jsonb_agg(to_jsonb(dispatch_row) order by dispatch_row.request_id), '[]'::jsonb)::text
        from private.mia_experiment_dispatch as dispatch_row
        where dispatch_row.experiment_id in (${experimentId}::uuid, ${summaryExperimentId}::uuid)
           or dispatch_row.request_id = ${requestId}::uuid) as dispatch,
      (select to_jsonb(budget_row)::text from private.mia_test_budget as budget_row) as budget,
      (select coalesce(jsonb_agg(to_jsonb(provider_row)), '[]'::jsonb)::text
        from private.mia_approved_provider as provider_row) as provider,
      (select to_jsonb(experiment_row)::text
        from private.mia_experiment as experiment_row
        where experiment_row.id = ${summaryExperimentId}::uuid) as summary_experiment
  `;
  assert.ok(row);
  return row;
}

async function experimentRow(sql: postgres.TransactionSql): Promise<{
  status: string;
  stop_reason: string | null;
  dispatch_count: number;
  max_usd: string;
  row: string;
}> {
  const [row] = await sql<{
    status: string;
    stop_reason: string | null;
    dispatch_count: number;
    max_usd: string;
    row: string;
  }[]>`
    select status, stop_reason, dispatch_count, max_usd::text, to_jsonb(experiment_row)::text as row
    from private.mia_experiment as experiment_row
    where id = ${experimentId}::uuid
  `;
  assert.ok(row);
  return row;
}

async function assertRetired(sql: postgres.TransactionSql): Promise<void> {
  const row = await experimentRow(sql);
  assert.equal(row.status, "stopped");
  assert.equal(row.stop_reason, "manual_stop");
  assert.equal(row.dispatch_count, 0);
  assert.equal(row.max_usd, "0.00055");
}

async function assertSessionCleared(sql: postgres.TransactionSql): Promise<void> {
  const [row] = await sql<{ jwt_sub: string | null; evidence_owner: string | null }[]>`
    select
      nullif(current_setting('request.jwt.claim.sub', true), '') as jwt_sub,
      nullif(current_setting('mediaiq.evidence_owner_id', true), '') as evidence_owner
  `;
  assert.equal(row?.jwt_sub, null);
  assert.equal(row?.evidence_owner, null);
}
