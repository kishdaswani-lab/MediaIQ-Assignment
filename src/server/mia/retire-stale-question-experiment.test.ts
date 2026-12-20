import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261219172932_retire_stale_refused_question_experiment.sql", import.meta.url),
  "utf8",
);

const experimentId = "2a69e7fc-3346-4292-811a-f31c5852cfbe";
const evidenceId = "d6ad7434-141f-44ca-824c-7869c8a57de4";
const ownerId = "831a1842-7d9a-4a84-adcf-4768a1c54bfc";
const requestId = "997baa73-3444-4af6-ac5d-2bf61c4da4b8";
const pendingRequestId = "7bfc4afd-8fbc-4986-a928-86a461864f93";
const summaryExperimentId = "54a9425d-a4c2-4707-bb33-bac59b61d259";
const refusedQuestion = "which channel has delivered most clicks?";

describe("stale refused question experiment retirement", () => {
  it("retires only the named approved question experiment after the recorded checks", () => {
    assert.match(migration, new RegExp(experimentId));
    assert.match(migration, new RegExp(evidenceId));
    assert.match(migration, new RegExp(ownerId));
    assert.match(migration, new RegExp(requestId));
    assert.match(migration, /which channel has delivered most clicks\?/);
    assert.equal(migration.includes(refusedQuestion), true);
    assert.equal(migration.includes("0dffe0ab-4b9e-4048-98fb-a1c5878c2d8c"), false);
    assert.equal(migration.includes("501ee0b6-ce73-44ef-938b-7e1c30581e74"), false);
    assert.equal(migration.includes("34a0da51-bb6f-4a9a-91e6-93033b6d5592"), false);
    assert.equal(migration.includes("which channel delivered more conversions?"), false);
    assert.equal(migration.includes(pendingRequestId), false);
    assert.equal(migration.includes(summaryExperimentId), false);
    assert.match(migration, /v_experiment_id constant uuid := '2a69e7fc-3346-4292-811a-f31c5852cfbe'/);
    assert.match(migration, /v_evidence_id constant uuid := 'd6ad7434-141f-44ca-824c-7869c8a57de4'/);
    assert.match(migration, /v_expected_owner_id constant uuid := '831a1842-7d9a-4a84-adcf-4768a1c54bfc'/);
    assert.match(migration, /v_request_id constant uuid := '997baa73-3444-4af6-ac5d-2bf61c4da4b8'/);
    assert.match(migration, /v_expected_question constant text := 'which channel has delivered most clicks\?'/);
    assert.match(migration, /v_experiment\.purpose is distinct from 'question'/);
    assert.match(migration, /v_experiment\.status is distinct from 'approved'/);
    assert.match(migration, /v_experiment\.dispatch_count is distinct from 0/);
    assert.match(migration, /v_experiment\.max_dispatches is distinct from 1/);
    assert.match(migration, /v_experiment\.max_usd is distinct from 0\.00055/);
    assert.match(migration, /v_experiment\.provider is distinct from 'openai'/);
    assert.match(migration, /v_experiment\.model is distinct from 'gpt-6-luna'/);
    assert.match(migration, /https:\/\/api\.openai\.com\/v1\/responses/);
    assert.match(migration, /v_experiment\.approved_request_id is distinct from v_request_id/);
    assert.match(migration, /v_stored_request\.request_type is distinct from 'evidence_question'/);
    assert.match(migration, /v_stored_request\.state is distinct from 'refused'/);
    assert.match(migration, /v_stored_request\.attempt_open is distinct from false/);
    assert.match(migration, /dispatch\.experiment_id = v_experiment_id/);
    assert.match(migration, /dispatch\.request_id = v_request_id/);
    assert.match(migration, /usage\.accounting_ref = v_request_id/);
    assert.match(migration, /usage\.outcome = 'processing'/);
    assert.match(migration, /experiment_row\.purpose = 'question'/);
    assert.match(migration, /experiment_row\.status in \('approved', 'active'\)/);
    assert.match(migration, /is not the only open question experiment for this owner and evidence/);
    assert.match(migration, /owner does not match the evidence owner/);
    assert.match(migration, /status = 'stopped'/);
    assert.match(migration, /stop_reason = 'manual_stop'/);
    assert.match(migration, /v_already_retired/);
    assert.match(migration, /set role mediaiq_evidence_owner;/);
    assert.match(migration, /^reset role;$/m);
    assert.match(migration, /request\.jwt\.claim\.sub/);
    assert.match(migration, /mediaiq\.evidence_owner_id/);
    assert.match(
      migration,
      /set_config\('request\.jwt\.claim\.sub', v_expected_owner_id::text, true\);\s*perform pg_catalog\.set_config\('mediaiq\.evidence_owner_id', v_expected_owner_id::text, true\);/,
    );
    assert.equal(/\bexperiment_id\b/.test(migration.replace(/dispatch\.experiment_id/g, "")), false);
    assert.equal(/\brequest_id\b/.test(migration.replace(/dispatch\.request_id/g, "").replace(/approved_request_id/g, "")), false);
    assert.equal(/\bfound_owner\b/.test(migration), false);
    assert.equal(/\bstored_request\b/.test(migration), false);
    assert.equal(/\balready_retired\b/.test(migration.replace(/v_already_retired/g, "")), false);
    assert.equal(migration.includes("#variable_conflict"), false);
    assert.equal(
      (migration.match(/set_config\('request\.jwt\.claim\.sub', '', true\)/g) ?? []).length,
      2,
    );
    assert.equal(
      (migration.match(/set_config\('mediaiq\.evidence_owner_id', '', true\)/g) ?? []).length,
      2,
    );
    assert.equal((migration.match(/update private\.mia_experiment as experiment_row/g) ?? []).length, 1);
    assert.equal(migration.includes("disable row level security"), false);
    assert.equal(migration.includes("bypassrls"), false);
    assert.equal(migration.includes("security definer"), false);
    assert.equal(migration.includes("drop policy"), false);
    assert.equal(migration.includes("create policy"), false);
    assert.equal(migration.includes("grant usage on schema private"), false);
    assert.equal(migration.includes("delete from"), false);
    assert.equal(migration.includes("update private.mia_request"), false);
    assert.equal(migration.includes("update private.mia_usage"), false);
    assert.equal(migration.includes("update private.mia_test_budget"), false);
    assert.equal(migration.includes("insert into private.mia_experiment"), false);
    assert.equal(migration.includes("usd_per_million"), false);
    assert.equal(migration.includes("schema_migrations"), false);
    assert.equal(/\bgrant\s+(all|insert|delete)\b/i.test(migration), false);

    const retireBlock = extractDoBlock(migration, "retire_stale_question");
    const updateStatement = extractUpdateStatement(retireBlock);
    assert.match(updateStatement, /^update private\.mia_experiment as experiment_row\b/);
    assert.equal(/\bupdate\s+(?!private\.mia_experiment\b)/i.test(updateStatement), false);
    assert.deepEqual(assignedColumns(updateStatement), ["status", "stop_reason"]);
    assert.match(updateStatement, /\bstatus = 'stopped'/);
    assert.match(updateStatement, /\bstop_reason = 'manual_stop'/);
    assert.match(retireBlock, /v_experiment_id constant uuid := '2a69e7fc-3346-4292-811a-f31c5852cfbe'::uuid/);
    assert.match(retireBlock, /v_evidence_id constant uuid := 'd6ad7434-141f-44ca-824c-7869c8a57de4'::uuid/);
    assert.match(retireBlock, /v_expected_owner_id constant uuid := '831a1842-7d9a-4a84-adcf-4768a1c54bfc'::uuid/);
    assert.match(retireBlock, /v_request_id constant uuid := '997baa73-3444-4af6-ac5d-2bf61c4da4b8'::uuid/);
    assert.match(updateStatement, /experiment_row\.id = v_experiment_id/);
    assert.match(updateStatement, /experiment_row\.evidence_id = v_evidence_id/);
    assert.match(updateStatement, /experiment_row\.owner_id = v_expected_owner_id/);
    assert.match(updateStatement, /experiment_row\.purpose = 'question'/);
    assert.match(updateStatement, /experiment_row\.status = 'approved'/);
    assert.match(updateStatement, /experiment_row\.dispatch_count = 0/);
    assert.match(updateStatement, /experiment_row\.max_dispatches = 1/);
    assert.match(updateStatement, /experiment_row\.max_usd = 0\.00055/);
    assert.match(updateStatement, /experiment_row\.provider = 'openai'/);
    assert.match(updateStatement, /experiment_row\.model = 'gpt-6-luna'/);
    assert.match(updateStatement, /experiment_row\.endpoint = 'https:\/\/api\.openai\.com\/v1\/responses'/);
    assert.match(updateStatement, /experiment_row\.approved_request_id = v_request_id/);
    assert.match(updateStatement, /experiment_row\.stop_reason is null/);

    assert.match(retireBlock, /v_experiment\.owner_id is distinct from v_expected_owner_id/);
    assert.match(retireBlock, /v_evidence_owner is distinct from v_expected_owner_id/);
    assert.match(retireBlock, /v_stored_request\.owner_id is distinct from v_expected_owner_id/);
    assert.match(retireBlock, /v_stored_request\.question_text is distinct from v_expected_question/);
    assert.match(retireBlock, /v_experiment\.permitted_question is distinct from v_expected_question/);
    assert.match(retireBlock, /v_stored_request\.state is distinct from 'refused'/);
    assert.match(retireBlock, /v_stored_request\.attempt_open is distinct from false/);
    assert.match(
      retireBlock,
      /where experiment_row\.owner_id = v_expected_owner_id\s+and experiment_row\.evidence_id = v_evidence_id\s+and experiment_row\.purpose = 'question'\s+and experiment_row\.status in \('approved', 'active'\)/,
    );

    const alreadyRetiredBranch = extractAlreadyRetiredBranch(retireBlock);
    assert.match(alreadyRetiredBranch, /v_open_question_rows is distinct from 0/);
    assert.match(alreadyRetiredBranch, /\breturn;/);
    assert.equal(/\bupdate\b/i.test(alreadyRetiredBranch), false);
    const firstRunSection = retireBlock.slice(retireBlock.indexOf(alreadyRetiredBranch) + alreadyRetiredBranch.length);
    assert.match(firstRunSection, /v_open_question_rows is distinct from 1/);
    assert.match(firstRunSection, /update private\.mia_experiment as experiment_row/);
    assert.match(
      retireBlock,
      /if v_experiment\.status = 'stopped' and v_experiment\.stop_reason = 'manual_stop' then\s+v_already_retired := true;\s+elsif v_experiment\.status is distinct from 'approved' then\s+raise exception 'stale question experiment % status is %, not approved'/,
    );
    assert.match(
      retireBlock,
      /elsif v_experiment\.stop_reason is not null then\s+raise exception 'stale question experiment % already has stop reason %'/,
    );
  });
});

function extractDoBlock(sql: string, tag: string): string {
  const match = sql.match(new RegExp(`do \\$${tag}\\$([\\s\\S]*?)\\$${tag}\\$;`));
  assert.ok(match?.[1], `missing DO block ${tag}`);
  return match[1];
}

function extractUpdateStatement(sql: string): string {
  const matches = [...sql.matchAll(/update\s+private\.mia_experiment\s+as\s+experiment_row[\s\S]*?;/gi)];
  assert.equal(matches.length, 1);
  assert.ok(matches[0]?.[0]);
  return matches[0][0];
}

function assignedColumns(updateSql: string): string[] {
  const setMatch = updateSql.match(/\bset\b([\s\S]*?)\bwhere\b/i);
  assert.ok(setMatch?.[1], "UPDATE is missing a SET clause");
  return [...setMatch[1].matchAll(/\b([a-z_]+)\s*=/gi)].map((match) => match[1].toLowerCase());
}

function extractAlreadyRetiredBranch(sql: string): string {
  const match = sql.match(/if v_already_retired then[\s\S]*?return;\s*end if;/);
  assert.ok(match?.[0], "missing already-retired branch");
  return match[0];
}
