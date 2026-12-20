import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_RETIRE_QUESTION_TEST_URL;
const ownerA = "831a1842-7d9a-4a84-adcf-4768a1c54bfc";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const evidenceId = "d6ad7434-141f-44ca-824c-7869c8a57de4";
const requestId = "997baa73-3444-4af6-ac5d-2bf61c4da4b8";
const pendingRequestId = "7bfc4afd-8fbc-4986-a928-86a461864f93";
const experimentId = "2a69e7fc-3346-4292-811a-f31c5852cfbe";
const summaryExperimentId = "54a9425d-a4c2-4707-bb33-bac59b61d259";
const orphanEvidenceId = "11111111-1111-4111-8111-111111111111";
const orphanExperimentId = "22222222-2222-4222-8222-222222222222";
const question = "which channel has delivered most clicks?";
const fingerprint = "ab".repeat(32);
const pendingFingerprint = "cd".repeat(32);
const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261219172932_retire_stale_refused_question_experiment.sql", import.meta.url),
  "utf8",
);

type Snapshot = {
  request: string;
  pending_request: string;
  usage: string;
  dispatch: string;
  budget: string;
  provider: string;
  summary_experiment: string;
  orphan_experiment: string;
};

type MembershipSnapshot = {
  role_name: string;
  member_name: string;
  grantor_name: string;
  admin_option: boolean;
  inherit_option: boolean;
  set_option: boolean;
}[];

type Baseline = {
  evidence_count: string;
  orphan_evidence_count: string;
  request_count: string;
  pending_request_count: string;
  question_experiment_count: string;
  summary_experiment_count: string;
  orphan_experiment_count: string;
  user_count: string;
  dispatch_count: string;
  usage_count: string;
  processing_count: string;
};

describe("stale refused question experiment retirement on an isolated stack", () => {
  it("keeps owner RLS, retires only the approved question experiment, and rolls back", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Set MEDIAIQ_RETIRE_QUESTION_TEST_URL to the isolated stack. This skip is not a pass.");
      return;
    }
    assertIsolatedTestUrl(liveUrl);
    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await assertConnectedIsolatedDatabase(sql);
      const baselineBefore = await baselineSnapshot(sql);
      assertEmptyBaseline(baselineBefore);
      const membershipBefore = await membershipSnapshot(sql);
      try {
        try {
          await sql.begin(async (tx) => {
            await seed(tx);
            await assertOwnerVisibility(tx);
            await assertOpenQuestionScope(tx);
            const before = await snapshot(tx);
            const beforeRetirement = await experimentJson(tx, experimentId);
            const orphanBefore = await experimentJson(tx, orphanExperimentId);
            await tx.unsafe(migration);
            assertMembershipAfterMigration(await membershipSnapshot(tx), membershipBefore);
            await assertRetired(tx, beforeRetirement);
            await assertOrphanUntouched(tx, orphanBefore);
            await assertPendingRequestUntouched(tx);
            await assertSummaryExperimentUntouched(tx);
            await assertSessionCleared(tx);
            const afterFirst = await experimentJson(tx, experimentId);
            await tx.unsafe(migration);
            assertMembershipAfterMigration(await membershipSnapshot(tx), membershipBefore);
            const afterSecond = await experimentJson(tx, experimentId);
            assert.equal(afterSecond, afterFirst);
            await assertOrphanUntouched(tx, orphanBefore);
            await assertPendingRequestUntouched(tx);
            await assertSummaryExperimentUntouched(tx);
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
          const failed = await experimentJson(tx, experimentId);
          const orphanBefore = await experimentJson(tx, orphanExperimentId);
          await assert.rejects(tx.unsafe(migration), /USD allowance is not 0\.00055/);
          await tx.unsafe("rollback to savepoint before_failed_retirement");
          await tx.unsafe("reset role");
          assert.equal(await experimentJson(tx, experimentId), failed);
          const failedRow = JSON.parse(failed) as { status: string; stop_reason: string | null };
          assert.equal(failedRow.status, "approved");
          assert.equal(failedRow.stop_reason, null);
          await assertOrphanUntouched(tx, orphanBefore);
          await assertPendingRequestUntouched(tx);
          await assertSummaryExperimentUntouched(tx);
          assert.deepEqual(await snapshot(tx), before);
          throw new Error("retire-question-precondition-clean-rollback");
        }).catch((error: unknown) => {
          assert.match(String(error), /retire-question-precondition-clean-rollback/);
        });
      } finally {
        await assertNoLeftovers(sql);
        assert.deepEqual(await baselineSnapshot(sql), baselineBefore);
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
  assert.equal(url.pathname, "/postgres");
  assert.equal(url.username, "supabase_admin");
}

async function assertConnectedIsolatedDatabase(sql: postgres.Sql): Promise<void> {
  const [row] = await sql<{ database_name: string; user_name: string }[]>`
    select current_database() as database_name, current_user as user_name
  `;
  assert.equal(row?.database_name, "postgres");
  assert.equal(row?.user_name, "supabase_admin");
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

async function baselineSnapshot(sql: postgres.Sql): Promise<Baseline> {
  const [row] = await sql<Baseline[]>`
    select
      (select count(*)::text from private.campaign_evidence where id = ${evidenceId}::uuid) as evidence_count,
      (select count(*)::text from private.campaign_evidence where id = ${orphanEvidenceId}::uuid) as orphan_evidence_count,
      (select count(*)::text from private.mia_request where id = ${requestId}::uuid) as request_count,
      (select count(*)::text from private.mia_request where id = ${pendingRequestId}::uuid) as pending_request_count,
      (select count(*)::text from private.mia_experiment where id = ${experimentId}::uuid) as question_experiment_count,
      (select count(*)::text from private.mia_experiment where id = ${summaryExperimentId}::uuid) as summary_experiment_count,
      (select count(*)::text from private.mia_experiment where id = ${orphanExperimentId}::uuid) as orphan_experiment_count,
      (select count(*)::text from auth.users where id in (${ownerA}::uuid, ${ownerB}::uuid)) as user_count,
      (select count(*)::text from private.mia_experiment_dispatch
        where experiment_id in (${experimentId}::uuid, ${summaryExperimentId}::uuid, ${orphanExperimentId}::uuid)
           or request_id in (${requestId}::uuid, ${pendingRequestId}::uuid)) as dispatch_count,
      (select count(*)::text from private.mia_usage
        where accounting_ref in (${requestId}::uuid, ${pendingRequestId}::uuid)) as usage_count,
      (select count(*)::text from private.mia_usage
        where accounting_ref in (${requestId}::uuid, ${pendingRequestId}::uuid)
          and outcome = 'processing') as processing_count
  `;
  assert.ok(row);
  return row;
}

function assertEmptyBaseline(baseline: Baseline): void {
  assert.equal(baseline.evidence_count, "0");
  assert.equal(baseline.orphan_evidence_count, "0");
  assert.equal(baseline.request_count, "0");
  assert.equal(baseline.pending_request_count, "0");
  assert.equal(baseline.question_experiment_count, "0");
  assert.equal(baseline.summary_experiment_count, "0");
  assert.equal(baseline.orphan_experiment_count, "0");
  assert.equal(baseline.user_count, "0");
  assert.equal(baseline.dispatch_count, "0");
  assert.equal(baseline.usage_count, "0");
  assert.equal(baseline.processing_count, "0");
}

async function assertNoLeftovers(sql: postgres.Sql): Promise<void> {
  assertEmptyBaseline(await baselineSnapshot(sql));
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
    ) values
      (
        '${evidenceId}',
        '${ownerA}',
        'date,campaign,channel,spend,impressions,clicks',
        '{"parserVersion":"monday-csv-1","calculationVersion":"campaign-descriptive-1"}'::jsonb,
        'monday-csv-1',
        'campaign-descriptive-1'
      ),
      (
        '${orphanEvidenceId}',
        '${ownerA}',
        'date,campaign,channel,spend,impressions,clicks',
        '{"parserVersion":"monday-csv-1","calculationVersion":"campaign-descriptive-1"}'::jsonb,
        'monday-csv-1',
        'campaign-descriptive-1'
      );
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text
    ) values
      (
        '${requestId}',
        '${ownerA}',
        '${evidenceId}',
        'evidence_question',
        'refused',
        'retire-stale-question',
        '${fingerprint}',
        '${question}'
      ),
      (
        '${pendingRequestId}',
        '${ownerA}',
        '${evidenceId}',
        'evidence_question',
        'validating',
        'retire-pending-question',
        '${pendingFingerprint}',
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
        'approved',
        0,
        1,
        0.00055,
        'openai',
        'gpt-6-luna',
        'https://api.openai.com/v1/responses',
        null,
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
      ),
      (
        '${orphanExperimentId}',
        '${ownerA}',
        '${orphanEvidenceId}',
        'question',
        'approved',
        0,
        1,
        0.00055,
        'openai',
        'gpt-6-luna',
        'https://api.openai.com/v1/responses',
        null,
        null,
        null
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
      (select coalesce(jsonb_agg(to_jsonb(pending_row) order by pending_row.id), '[]'::jsonb)::text
        from private.mia_request as pending_row
        where pending_row.id = ${pendingRequestId}::uuid) as pending_request,
      (select coalesce(jsonb_agg(to_jsonb(usage_row) order by usage_row.accounting_ref), '[]'::jsonb)::text
        from private.mia_usage as usage_row
        where usage_row.accounting_ref in (${requestId}::uuid, ${pendingRequestId}::uuid)) as usage,
      (select coalesce(jsonb_agg(to_jsonb(dispatch_row) order by dispatch_row.request_id), '[]'::jsonb)::text
        from private.mia_experiment_dispatch as dispatch_row
        where dispatch_row.experiment_id in (${experimentId}::uuid, ${summaryExperimentId}::uuid, ${orphanExperimentId}::uuid)
           or dispatch_row.request_id in (${requestId}::uuid, ${pendingRequestId}::uuid)) as dispatch,
      (select to_jsonb(budget_row)::text from private.mia_test_budget as budget_row) as budget,
      (select coalesce(jsonb_agg(to_jsonb(provider_row)), '[]'::jsonb)::text
        from private.mia_approved_provider as provider_row) as provider,
      (select to_jsonb(experiment_row)::text
        from private.mia_experiment as experiment_row
        where experiment_row.id = ${summaryExperimentId}::uuid) as summary_experiment,
      (select to_jsonb(experiment_row)::text
        from private.mia_experiment as experiment_row
        where experiment_row.id = ${orphanExperimentId}::uuid) as orphan_experiment
  `;
  assert.ok(row);
  return row;
}

async function experimentJson(sql: postgres.TransactionSql, id: string): Promise<string> {
  const [row] = await sql<{ row: string }[]>`
    select to_jsonb(experiment_row)::text as row
    from private.mia_experiment as experiment_row
    where experiment_row.id = ${id}::uuid
  `;
  assert.ok(row?.row);
  return row.row;
}

async function assertOpenQuestionScope(sql: postgres.TransactionSql): Promise<void> {
  const [row] = await sql<{
    target_open_questions: string;
    orphan_status: string;
    orphan_purpose: string;
    orphan_evidence: string;
  }[]>`
    select
      (select count(*)::text
        from private.mia_experiment as experiment_row
        where experiment_row.owner_id = ${ownerA}::uuid
          and experiment_row.evidence_id = ${evidenceId}::uuid
          and experiment_row.purpose = 'question'
          and experiment_row.status in ('approved', 'active')) as target_open_questions,
      (select status from private.mia_experiment where id = ${orphanExperimentId}::uuid) as orphan_status,
      (select purpose from private.mia_experiment where id = ${orphanExperimentId}::uuid) as orphan_purpose,
      (select evidence_id::text from private.mia_experiment where id = ${orphanExperimentId}::uuid) as orphan_evidence
  `;
  assert.equal(row?.target_open_questions, "1");
  assert.equal(row?.orphan_status, "approved");
  assert.equal(row?.orphan_purpose, "question");
  assert.equal(row?.orphan_evidence, orphanEvidenceId);
}

async function assertRetired(sql: postgres.TransactionSql, beforeRetirement: string): Promise<void> {
  const afterRetirement = await experimentJson(sql, experimentId);
  const before = JSON.parse(beforeRetirement) as Record<string, unknown>;
  const after = JSON.parse(afterRetirement) as Record<string, unknown>;
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
  const changed = Object.keys(before).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  assert.deepEqual(changed.sort(), ["status", "stop_reason"]);
  assert.equal(after.status, "stopped");
  assert.equal(after.stop_reason, "manual_stop");
  assert.equal(before.status, "approved");
  assert.equal(before.stop_reason, null);
}

async function assertOrphanUntouched(sql: postgres.TransactionSql, orphanBefore: string): Promise<void> {
  assert.equal(await experimentJson(sql, orphanExperimentId), orphanBefore);
  const orphan = JSON.parse(orphanBefore) as {
    owner_id: string;
    evidence_id: string;
    purpose: string;
    status: string;
    dispatch_count: number;
  };
  assert.equal(orphan.owner_id, ownerA);
  assert.equal(orphan.evidence_id, orphanEvidenceId);
  assert.equal(orphan.purpose, "question");
  assert.equal(orphan.status, "approved");
  assert.equal(orphan.dispatch_count, 0);
}

async function assertPendingRequestUntouched(sql: postgres.TransactionSql): Promise<void> {
  const [row] = await sql<{
    state: string;
    attempt_open: boolean;
    question_text: string;
  }[]>`
    select state, attempt_open, question_text
    from private.mia_request
    where id = ${pendingRequestId}::uuid
  `;
  assert.equal(row?.state, "validating");
  assert.equal(row?.attempt_open, false);
  assert.equal(row?.question_text, question);
  const [bound] = await sql<{ experiment_count: string }[]>`
    select count(*)::text as experiment_count
    from private.mia_experiment
    where approved_request_id = ${pendingRequestId}::uuid
  `;
  assert.equal(bound?.experiment_count, "0");
}

async function assertSummaryExperimentUntouched(sql: postgres.TransactionSql): Promise<void> {
  const [row] = await sql<{
    purpose: string;
    status: string;
    dispatch_count: number;
    stop_reason: string | null;
  }[]>`
    select purpose, status, dispatch_count, stop_reason
    from private.mia_experiment
    where id = ${summaryExperimentId}::uuid
  `;
  assert.equal(row?.purpose, "summary");
  assert.equal(row?.status, "approved");
  assert.equal(row?.dispatch_count, 0);
  assert.equal(row?.stop_reason, null);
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
