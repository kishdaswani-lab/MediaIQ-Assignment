import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { argumentsForSessionQuery } from "../db/session-query";

const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261214120000_request_scoped_question_approval.sql", import.meta.url),
  "utf8",
);

describe("request-scoped question approval", () => {
  it("binds approval to the stored request and keeps the one-dispatch cap", () => {
    assert.match(migration, /create function private\.approve_question_request\(p_request_id uuid\)/);
    assert.equal(migration.includes("p_question"), false);
    assert.match(migration, /stored\.question_text/);
    assert.match(migration, /approved_request_id/);
    assert.match(migration, /question_not_approved/);
    assert.match(migration, /max_dispatches is distinct from 1/);
    assert.match(migration, /max_usd is distinct from 0\.00055/);
    assert.match(migration, /0\.00055/);
    assert.match(migration, /owner_mismatch/);
    assert.match(migration, /historical_evidence/);
    assert.match(migration, /already_approved/);
    assert.match(migration, /approval_in_use/);
    assert.match(migration, /consumed/);
    assert.match(migration, /for update/);
    assert.match(migration, /mia_experiment_one_approved_request/);
    assert.match(migration, /grant execute on function public\.approve_question_request\(uuid\) to authenticated;/);
    assert.match(migration, /revoke all on function private\.approve_question_request\(uuid\)/);
    assert.match(migration, /security definer/);
    assert.match(migration, /set search_path = ''/);
    assert.match(migration, /owner to mediaiq_evidence_owner/);
    assert.match(migration, /^reset role;$/m);
    assert.equal(migration.includes("update private.mia_usage"), false);
    assert.equal(migration.includes("update private.mia_request"), false);
    assert.equal(migration.includes("delete from"), false);
    assert.equal(migration.includes("service_role"), true);
    const args = argumentsForSessionQuery("approve_question_request", [
      "03f8c6df-fa10-4c7b-8388-222b998337db",
    ]);
    assert.deepEqual(args, { p_request_id: "03f8c6df-fa10-4c7b-8388-222b998337db" });
  });
});
