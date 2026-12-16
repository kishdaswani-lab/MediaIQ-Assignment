import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { HARBOR_EXPERIMENT_EVIDENCE_ID, HARBOR_EXPERIMENT_ID } from "./harbor-experiment";

const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261210143000_approve_bounded_question_experiment.sql", import.meta.url),
  "utf8",
);

describe("bounded question experiment approval", () => {
  it("fixes one clicks question, one dispatch, and the USD 0.00055 cap", () => {
    assert.match(migration, /Which platform is delivering more clicks\?/);
    assert.match(migration, /max_dispatches is distinct from 1/);
    assert.match(migration, /max_usd is distinct from 0\.00055/);
    assert.match(migration, /'openai'/);
    assert.match(migration, /'gpt-6-luna'/);
    assert.match(migration, /https:\/\/api\.openai\.com\/v1\/responses/);
    assert.equal(migration.includes("1,\n    0.00055"), true);
    assert.equal(migration.includes(HARBOR_EXPERIMENT_EVIDENCE_ID), true);
    assert.equal(migration.includes(HARBOR_EXPERIMENT_ID), false);
    assert.match(migration, /where evidence\.id = p_evidence_id\s+for update;/);
    assert.match(migration, /status in \('stopped', 'locked'\)/);
    assert.match(migration, /status in \('approved', 'active'\)/);
    assert.match(migration, /question_not_approved/);
    assert.match(migration, /grant execute on function public\.approve_bounded_question_experiment\(uuid\) to authenticated;/);
    assert.match(migration, /revoke all on function private\.approve_bounded_question_experiment\(uuid\)/);
    assert.equal(migration.includes("security definer"), true);
    assert.equal(migration.includes("set search_path = ''"), true);
    assert.equal(migration.includes("owner to mediaiq_evidence_owner"), true);
    assert.equal(migration.includes("update private.mia_experiment"), false);
    assert.equal(migration.includes("delete from private.mia_experiment"), false);
  });
});
