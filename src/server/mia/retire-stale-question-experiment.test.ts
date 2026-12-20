import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261219172932_retire_stale_refused_question_experiment.sql", import.meta.url),
  "utf8",
);

describe("stale refused question experiment retirement", () => {
  it("retires only the named approved question experiment after the recorded checks", () => {
    assert.match(migration, /0dffe0ab-4b9e-4048-98fb-a1c5878c2d8c/);
    assert.match(migration, /501ee0b6-ce73-44ef-938b-7e1c30581e74/);
    assert.match(migration, /34a0da51-bb6f-4a9a-91e6-93033b6d5592/);
    assert.match(migration, /which channel delivered more conversions\?/);
    assert.match(migration, /purpose is distinct from 'question'/);
    assert.match(migration, /status is distinct from 'approved'/);
    assert.match(migration, /dispatch_count is distinct from 0/);
    assert.match(migration, /max_dispatches is distinct from 1/);
    assert.match(migration, /max_usd is distinct from 0\.00055/);
    assert.match(migration, /provider is distinct from 'openai'/);
    assert.match(migration, /model is distinct from 'gpt-6-luna'/);
    assert.match(migration, /https:\/\/api\.openai\.com\/v1\/responses/);
    assert.match(migration, /approved_request_id is distinct from v_request_id/);
    assert.match(migration, /request_type is distinct from 'evidence_question'/);
    assert.match(migration, /state is distinct from 'refused'/);
    assert.match(migration, /attempt_open is distinct from false/);
    assert.match(migration, /dispatch.experiment_id = v_experiment_id/);
    assert.match(migration, /dispatch.request_id = v_request_id/);
    assert.match(migration, /usage.accounting_ref = v_request_id/);
    assert.match(migration, /owner does not match the evidence owner/);
    assert.match(migration, /status = 'stopped'/);
    assert.match(migration, /stop_reason = 'manual_stop'/);
    assert.match(migration, /already_retired/);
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
    assert.equal(migration.includes("#variable_conflict"), false);
    assert.equal(
      (migration.match(/set_config\('request\.jwt\.claim\.sub', '', true\)/g) ?? []).length,
      2,
    );
    assert.equal(
      (migration.match(/set_config\('mediaiq\.evidence_owner_id', '', true\)/g) ?? []).length,
      2,
    );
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
    assert.equal(/\bgrant\s+(all|insert|delete)\b/i.test(migration), false);
  });
});
