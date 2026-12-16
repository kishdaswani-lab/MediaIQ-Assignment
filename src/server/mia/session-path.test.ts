import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { argumentsForSessionQuery } from "../db/session-query";

const actions = fs.readFileSync(new URL("./actions.ts", import.meta.url), "utf8");
const service = fs.readFileSync(new URL("./service.ts", import.meta.url), "utf8");
const sessionQuery = fs.readFileSync(new URL("../db/session-query.ts", import.meta.url), "utf8");

describe("authenticated MIA path", () => {
  it("uses the signed-in session and does not accept a caller-supplied owner", () => {
    assert.match(actions, /const snapshot = await currentSession\(\)/);
    assert.match(actions, /snapshot\.userId/);
    assert.equal(actions.includes("MEDIAIQ_EVIDENCE_DATABASE_URL"), false);
    assert.equal(actions.includes("set_config"), false);
    assert.equal(service.includes("MEDIAIQ_EVIDENCE_DATABASE_URL"), false);
    assert.equal(service.includes("set_config"), false);
    assert.equal(service.includes("set role"), false);
    assert.match(sessionQuery, /await cookies\(\)/);
    assert.match(sessionQuery, /supabase\.rpc/);
    assert.equal(sessionQuery.includes("MEDIAIQ_EVIDENCE_DATABASE_URL"), false);
    assert.equal(sessionQuery.includes("request.jwt.claim.sub"), false);
  });

  it("sends a replacement attempt through the signed-in session function", () => {
    const args = argumentsForSessionQuery("begin_summary_replacement", [
      "80567983-9cd9-4716-b4e1-454985f19d74",
      "11111111-1111-4111-8111-111111111111",
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    ]);
    assert.deepEqual(args, {
      p_evidence_id: "80567983-9cd9-4716-b4e1-454985f19d74",
      p_idempotency_key: "11111111-1111-4111-8111-111111111111",
      p_payload_fingerprint: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    });
  });
});
