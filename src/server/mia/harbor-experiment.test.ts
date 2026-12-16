import assert from "node:assert/strict";
import fs from "node:fs";
import { afterEach, describe, it } from "node:test";
import { replaceEvidenceActionDependencies } from "@/server/evidence/action-dependencies";
import type { AuthSnapshot } from "@/server/auth/session";
import { approveHarborExperimentAction } from "./actions";
import { replaceMiaOperations } from "./dependencies";
import {
  HARBOR_EXPERIMENT_EVIDENCE_ID,
  HARBOR_EXPERIMENT_ID,
  HARBOR_EXPERIMENT_OWNER_ID,
  harborExperimentApprovalMessage,
  harborExperimentLimits,
} from "./harbor-experiment";
import { approveHarborExperiment, replaceMiaDatabase } from "./service";

const otherOwner = "11111111-1111-4111-8111-111111111111";
const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261209211500_approve_harbor_experiment.sql", import.meta.url),
  "utf8",
);

afterEach(() => {
  replaceMiaDatabase();
  replaceMiaOperations();
  replaceEvidenceActionDependencies();
});

describe("Harbor experiment approval", () => {
  it("keeps the approved identity and limits in the migration", () => {
    assert.equal(migration.includes(HARBOR_EXPERIMENT_OWNER_ID), true);
    assert.equal(migration.includes(HARBOR_EXPERIMENT_EVIDENCE_ID), true);
    assert.equal(migration.includes(HARBOR_EXPERIMENT_ID), true);
    assert.match(migration, /max_dispatches,\s*\n\s*max_usd,/);
    assert.match(migration, /'approved',\s*\n\s*3,\s*\n\s*0\.01,/);
    assert.match(migration, /'openai',\s*\n\s*'gpt-6-luna',\s*\n\s*'https:\/\/api\.openai\.com\/v1\/responses'/);
    assert.match(migration, /grant execute on function public\.approve_harbor_experiment\(\) to authenticated;/);
    assert.equal(migration.includes("grant insert"), false);
    assert.equal(migration.includes("grant all"), false);
    assert.equal(harborExperimentLimits.maxDispatches, 3);
    assert.equal(harborExperimentLimits.maxUsd, "0.01");
    assert.equal(harborExperimentApprovalMessage("approved"), "Experiment approved.");
    assert.equal(
      harborExperimentApprovalMessage("already_approved"),
      "This experiment is already approved.",
    );
  });

  it("calls only the approval function for the Harbor owner", async () => {
    const calls: string[] = [];
    replaceMiaDatabase(() => async (strings) => {
      const text = strings.join(" ");
      calls.push(text);
      assert.equal(text.includes("authorize_experiment_dispatch"), false);
      assert.equal(text.includes("claim_mia_dispatch"), false);
      return [{
        result_code: "approved",
        experiment_id: HARBOR_EXPERIMENT_ID,
        status: "approved",
        dispatch_count: 0,
      }];
    });
    const approval = await approveHarborExperiment(HARBOR_EXPERIMENT_OWNER_ID);
    assert.equal(approval.resultCode, "approved");
    assert.equal(approval.experimentId, HARBOR_EXPERIMENT_ID);
    assert.equal(approval.status, "approved");
    assert.equal(approval.dispatchCount, 0);
    assert.equal(calls.length, 1);
    assert.match(calls[0] ?? "", /public\.approve_harbor_experiment\(\)/);
  });

  it("does not query for a different owner", async () => {
    let called = false;
    replaceMiaDatabase(() => async () => {
      called = true;
      return [];
    });
    const approval = await approveHarborExperiment(otherOwner);
    assert.equal(approval.resultCode, "owner_mismatch");
    assert.equal(called, false);
  });

  it("approves through the signed-in action and refuses another owner", async () => {
    const calls: string[] = [];
    replaceEvidenceActionDependencies({
      session: async () => snapshot(HARBOR_EXPERIMENT_OWNER_ID),
      evidence: {
        readEvidence: async (ownerId, evidenceId) => {
          assert.equal(ownerId, HARBOR_EXPERIMENT_OWNER_ID);
          assert.equal(evidenceId, HARBOR_EXPERIMENT_EVIDENCE_ID);
          return { id: evidenceId } as never;
        },
      },
    });
    replaceMiaOperations({
      approveHarborExperiment: async (ownerId) => {
        calls.push(ownerId);
        return {
          resultCode: "approved",
          experimentId: HARBOR_EXPERIMENT_ID,
          status: "approved",
          dispatchCount: 0,
        };
      },
    });
    const approved = await approveHarborExperimentAction();
    assert.equal(approved.ok, true);
    if (approved.ok) {
      assert.equal(approved.experimentId, HARBOR_EXPERIMENT_ID);
      assert.equal(approved.dispatchCount, 0);
    }
    assert.deepEqual(calls, [HARBOR_EXPERIMENT_OWNER_ID]);

    replaceEvidenceActionDependencies({
      session: async () => snapshot(otherOwner),
    });
    const refused = await approveHarborExperimentAction();
    assert.equal(refused.ok, false);
    if (!refused.ok) {
      assert.equal(refused.kind, "not_found");
    }
    assert.deepEqual(calls, [HARBOR_EXPERIMENT_OWNER_ID]);
  });
});

function snapshot(userId: string): AuthSnapshot {
  return {
    userId,
    email: "owner@example.com",
    emailConfirmed: true,
    assurance: "aal2",
    verifiedTotp: true,
  };
}
