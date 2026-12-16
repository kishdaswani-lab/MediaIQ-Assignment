import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_REFUSAL_EXCHANGE_TEST_URL;
const blockedPorts = new Set([
  54322, 54329, 54330, 54331, 54332, 54333, 54334, 55432, 55433, 55434,
]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const evidenceA = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const answeredId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd4";
const recommendationId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5";
const repeatId = "ffffffff-ffff-4fff-8fff-fffffffffff6";
const revenueId = "10101010-1010-4010-8010-101010101010";
const factualAnswer = "Spend for the file in USD was $20.00 USD.";
const factualQuestion = "What is the total spend across all campaigns?";
const recommendation = "MIA cannot recommend a campaign or budget change from this evidence.";
const migration = new URL(
  "../../../supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql",
  import.meta.url,
);
const selectionMigration = new URL(
  "../../../supabase/migrations/20261122213000_mia_selection_refusal.sql",
  import.meta.url,
);

describe("server refusal leaves a validated exchange in place", () => {
  it("keeps the factual exchange on an isolated PostgreSQL 17 database", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:refusal-exchange. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.equal(url.hostname === "127.0.0.1" || url.hostname === "localhost", true);
    assert.equal(url.pathname, "/postgres");
    assert.equal(blockedPorts.has(port), false);
    assert.equal(port, 55435);

    const migrationText = fs.readFileSync(migration, "utf8");
    assert.equal(migrationText.includes("latest_question = current_question"), false);
    assert.equal(migrationText.includes("for update"), true);

    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      const [identity] = await sql<{ db: string; version: string }[]>`
        select current_database() as db, current_setting('server_version') as version
      `;
      assert.equal(identity.db, "postgres");
      assert.equal(identity.version.startsWith("17."), true);
      const [existing] = await sql<{ rel: string | null }[]>`
        select to_regclass('private.campaign_evidence')::text as rel
      `;
      assert.equal(existing.rel, null);

      await sql.unsafe("create role mediaiq_evidence_owner");
      await sql.unsafe("create schema private");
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
          completed_at timestamptz
        )
      `);
      await sql.unsafe(`
        create table private.mia_usage (
          accounting_ref uuid not null,
          owner_id uuid not null
        )
      `);
      await sql.unsafe(`
        create table private.mia_test_budget (
          singleton boolean primary key,
          php_reserved numeric not null,
          usd_reserved numeric not null,
          php_spent numeric not null,
          usd_spent numeric not null,
          php_hold numeric not null,
          usd_hold numeric not null
        )
      `);
      await sql.unsafe(`
        insert into private.mia_test_budget (
          singleton, php_reserved, usd_reserved, php_spent, usd_spent, php_hold, usd_hold
        ) values (true, 1.5, 0.25, 0.5, 0.1, 0.25, 0.05)
      `);
      await sql.unsafe(`
        insert into private.campaign_evidence (
          id, owner_id, latest_question, latest_answer, latest_exchange_at
        ) values (
          '${evidenceA}', '${ownerA}',
          '${factualQuestion}',
          '${factualAnswer}',
          '2026-03-03T00:00:00Z'
        )
      `);
      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, question_text,
          rendered_text, validated_references
        ) values (
          '${answeredId}', '${ownerA}', '${evidenceA}', 'evidence_question', 'completed',
          '${factualQuestion}',
          '${factualAnswer}',
          '[{"metricId":"spend","evidenceId":"${evidenceA}"}]'::jsonb
        )
      `);
      await sql.unsafe(migrationText);
      await sql.unsafe(`
        grant usage on schema private to mediaiq_evidence_owner;
        grant select, update on private.campaign_evidence to mediaiq_evidence_owner;
        grant select, update on private.mia_request to mediaiq_evidence_owner;
        grant select on private.mia_usage to mediaiq_evidence_owner
      `);
      const [definition] = await sql<{ prosecdef: boolean; config: string[] | null; owner: string }[]>`
        select p.prosecdef, p.proconfig as config, r.rolname as owner
        from pg_proc as p
        join pg_namespace as n on n.oid = p.pronamespace
        join pg_roles as r on r.oid = p.proowner
        where n.nspname = 'private'
          and p.proname = 'refuse_validated_mia_question'
      `;
      assert.equal(definition.prosecdef, true);
      assert.equal(definition.owner, "mediaiq_evidence_owner");
      assert.equal(definition.config?.includes('search_path=""'), true);

      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, question_text
        ) values (
          '${recommendationId}', '${ownerA}', '${evidenceA}', 'evidence_question', 'validating',
          'Should we increase the budget?'
        )
      `);
      const [refused] = await sql<{
        state: string;
        result_code: string;
        rendered_text: string;
      }[]>`
        select state, result_code, rendered_text
        from private.refuse_validated_mia_question(
          ${ownerA}::uuid, ${evidenceA}::uuid, ${recommendationId}::uuid, 'recommendation'
        )
      `;
      assert.equal(refused.state, "refused");
      assert.equal(refused.result_code, "refused");
      assert.equal(refused.rendered_text, recommendation);

      const [again] = await sql<{ result_code: string; rendered_text: string }[]>`
        select result_code, rendered_text
        from private.refuse_validated_mia_question(
          ${ownerA}::uuid, ${evidenceA}::uuid, ${recommendationId}::uuid, 'prediction'
        )
      `;
      assert.equal(again.result_code, "unchanged");
      assert.equal(again.rendered_text, recommendation);

      const [foreign] = await sql<{ result_code: string }[]>`
        select result_code
        from private.refuse_validated_mia_question(
          ${ownerB}::uuid, ${evidenceA}::uuid, ${recommendationId}::uuid, 'recommendation'
        )
      `;
      assert.equal(foreign.result_code, "not_found");

      await sql.unsafe(selectionFunction());
      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, question_text
        ) values (
          '${revenueId}', '${ownerA}', '${evidenceA}', 'evidence_question', 'validating',
          'What is the revenue for the file?'
        )
      `);
      const [revenue] = await sql<{ state: string; rendered_text: string }[]>`
        select state, rendered_text
        from private.refuse_mia_selection(
          ${ownerA}::uuid, ${evidenceA}::uuid, ${revenueId}::uuid, 'missing_source'
        )
      `;
      assert.equal(revenue.state, "refused");
      assert.equal(revenue.rendered_text, "That metric was not included in the saved evidence.");

      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, question_text
        ) values (
          '${repeatId}', '${ownerA}', '${evidenceA}', 'evidence_question', 'validating',
          'Should we increase the budget?'
        )
      `);
      await sql`
        select state
        from private.refuse_validated_mia_question(
          ${ownerA}::uuid, ${evidenceA}::uuid, ${repeatId}::uuid, 'recommendation'
        )
      `;
      const [repeat] = await sql<{ result_code: string }[]>`
        select result_code
        from private.refuse_validated_mia_question(
          ${ownerA}::uuid, ${evidenceA}::uuid, ${repeatId}::uuid, 'recommendation'
        )
      `;
      assert.equal(repeat.result_code, "unchanged");

      const [exchange] = await sql<{
        latest_question: string;
        latest_answer: string;
      }[]>`
        select latest_question, latest_answer
        from private.campaign_evidence
        where id = ${evidenceA}::uuid
      `;
      assert.equal(exchange.latest_question, factualQuestion);
      assert.equal(exchange.latest_answer, factualAnswer);

      const emptyEvidence = "12121212-1212-4212-8212-121212121212";
      const firstRefusal = "13131313-1313-4313-8313-131313131313";
      await sql.unsafe(`
        insert into private.campaign_evidence (id, owner_id)
        values ('${emptyEvidence}', '${ownerA}')
      `);
      await sql.unsafe(`
        insert into private.mia_request (
          id, owner_id, evidence_id, request_type, state, question_text
        ) values (
          '${firstRefusal}', '${ownerA}', '${emptyEvidence}', 'evidence_question', 'validating',
          'Should we increase the budget?'
        )
      `);
      await sql`
        select state
        from private.refuse_validated_mia_question(
          ${ownerA}::uuid, ${emptyEvidence}::uuid, ${firstRefusal}::uuid, 'recommendation'
        )
      `;
      const [emptyExchange] = await sql<{
        latest_question: string | null;
        latest_answer: string | null;
      }[]>`
        select latest_question, latest_answer
        from private.campaign_evidence
        where id = ${emptyEvidence}::uuid
      `;
      assert.equal(emptyExchange.latest_question, null);
      assert.equal(emptyExchange.latest_answer, null);

      const [answered] = await sql<{
        state: string;
        rendered_text: string;
        references: string;
      }[]>`
        select state, rendered_text, validated_references::text as references
        from private.mia_request
        where id = ${answeredId}::uuid
      `;
      assert.equal(answered.state, "completed");
      assert.equal(answered.rendered_text, factualAnswer);
      assert.equal(answered.references.includes("spend"), true);
      assert.equal(answered.references.includes("server_refusal"), false);

      const [storedRefusal] = await sql<{ references: string }[]>`
        select validated_references::text as references
        from private.mia_request
        where id = ${recommendationId}::uuid
      `;
      assert.equal(storedRefusal.references.includes("server_refusal"), true);
      assert.equal(storedRefusal.references.includes("spend"), false);

      const [usage] = await sql<{ count: string }[]>`
        select count(*)::text as count from private.mia_usage
      `;
      assert.equal(usage.count, "0");
      const [budget] = await sql<{
        php_reserved: string;
        usd_reserved: string;
        php_spent: string;
        usd_spent: string;
        php_hold: string;
        usd_hold: string;
      }[]>`
        select php_reserved::text, usd_reserved::text, php_spent::text, usd_spent::text,
          php_hold::text, usd_hold::text
        from private.mia_test_budget
      `;
      assert.equal(Number(budget.php_reserved), 1.5);
      assert.equal(Number(budget.usd_reserved), 0.25);
      assert.equal(Number(budget.php_spent), 0.5);
      assert.equal(Number(budget.usd_spent), 0.1);
      assert.equal(Number(budget.php_hold), 0.25);
      assert.equal(Number(budget.usd_hold), 0.05);
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});

function selectionFunction(): string {
  const text = fs.readFileSync(selectionMigration, "utf8");
  const start = text.indexOf("create function private.refuse_mia_selection(");
  const end = text.indexOf("$$;", start);
  assert.ok(start > 0 && end > start);
  return text.slice(start, end + 3);
}
