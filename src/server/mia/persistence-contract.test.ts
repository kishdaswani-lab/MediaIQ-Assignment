import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { questionStatus } from "@/components/evidence/performance-panels";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { argumentsForSessionQuery } from "@/server/db/session-query";
import { renderMiaAnswer } from "./engine";
import { unstoredResult, validatedReferences } from "./service";

const evidenceId = "11111111-1111-4111-8111-111111111111";
const otherEvidenceId = "22222222-2222-4222-8222-222222222222";
const miaRoot = path.dirname(fileURLToPath(import.meta.url));

function harborSummary() {
  const parsed = parseCampaignCsv(
    new TextEncoder().encode(
      [
        "date,campaign,channel,spend,impressions,clicks,currency",
        "2026-03-01,Harbor,Search,12.00,1000,200,USD",
        "2026-03-02,Harbor,Social,8.00,500,100,USD",
        "",
      ].join("\n"),
    ),
  );
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function reference(metricId: "spend" | "clicks" | "revenue", evidence = evidenceId) {
  return {
    metricId,
    dimension: "file" as const,
    dimensionValue: "",
    period: { start: "2026-03-01", end: "2026-03-02" },
    unit: metricId === "clicks" ? "count" : "USD",
    evidenceId: evidence,
  };
}

describe("MIA references persistence contract", () => {
  it("keeps a references array structured across the RPC JSON boundary", () => {
    const references = [reference("spend"), reference("clicks")];
    const args = argumentsForSessionQuery("record_mia_attempt_outcome", [
      evidenceId,
      1,
      "completed",
      "reported",
      20,
      4,
      null,
      null,
      null,
      12,
      "Spend for the file in USD was $20.00 USD.",
      validatedReferences(references),
      null,
      "What is the total spend across all campaigns?",
      "Spend for the file in USD was $20.00 USD.",
      0,
      "accepted",
      true,
      200,
      "req_test",
      true,
    ]);
    const wire = JSON.parse(JSON.stringify(args)) as {
      p_validated_references: { metricId: string }[];
    };
    assert.ok(Array.isArray(wire.p_validated_references));
    assert.equal(wire.p_validated_references.length, 2);
    assert.equal(typeof wire.p_validated_references[0], "object");
    assert.equal(wire.p_validated_references[0].metricId, "spend");
    assert.equal(wire.p_validated_references[1].metricId, "clicks");

    const stringified = JSON.parse(JSON.stringify({
      p_validated_references: JSON.stringify(references),
    })) as { p_validated_references: unknown };
    assert.equal(typeof stringified.p_validated_references, "string");
  });

  it("passes an empty array and null without turning them into text", () => {
    assert.deepEqual(validatedReferences([]), []);
    assert.equal(validatedReferences(null), null);
    assert.equal(typeof validatedReferences([]), "object");
    const empty = argumentsForSessionQuery("record_mia_attempt_outcome", [
      evidenceId, 1, "completed", "reported", 1, 1, null, null, null, 1, "ok", [], null, null, null, 0, null, null, null, null, true,
    ]);
    const absent = argumentsForSessionQuery("record_mia_attempt_outcome", [
      evidenceId, 1, "failed", "unknown", null, null, null, null, null, 1, null, null, "result_not_stored", null, null, null, null, null, null, null, false,
    ]);
    assert.deepEqual(JSON.parse(JSON.stringify(empty)).p_validated_references, []);
    assert.equal(JSON.parse(JSON.stringify(absent)).p_validated_references, null);
  });

  it("does not stringify references in the persistence call", () => {
    const source = fs.readFileSync(path.join(miaRoot, "service.ts"), "utf8");
    assert.equal(source.includes("JSON.stringify(input.references)"), false);
    assert.match(source, /validatedReferences\(input\.references\)/);
  });

  it("rejects an unknown evidence reference and an invalid metric before an answer", () => {
    const summary = harborSummary();
    const unknownEvidence = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: [reference("spend", otherEvidenceId)], comparisons: [] },
    });
    assert.equal(unknownEvidence.status, "refused");
    assert.equal(unknownEvidence.sentences.length, 0);

    const invalidMetric = renderMiaAnswer({
      evidenceId,
      summary,
      response: {
        facts: [{ ...reference("spend"), metricId: "budget" }],
        comparisons: [],
      },
    });
    assert.equal(invalidMetric.status, "refused");
    assert.equal(invalidMetric.sentences.length, 0);

    const malformed = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: ["not-an-object"], comparisons: [] },
    });
    assert.equal(malformed.status, "refused");
    assert.equal(malformed.sentences.length, 0);

    const missingRevenue = renderMiaAnswer({
      evidenceId,
      summary,
      question: "What is the revenue for the file?",
      response: { facts: [reference("revenue")], comparisons: [] },
    });
    assert.equal(missingRevenue.refusals[0]?.code, "missing_source");
    assert.equal(missingRevenue.sentences.some((sentence) => sentence.includes("$0") || sentence.includes("0.00")), false);
  });

  it("keeps provider usage on an unstored result and leaves missing tokens null", () => {
    const stored = unstoredResult({
      disposition: "completed",
      output: { facts: [reference("spend")], prose: "PROVIDER-PROSE" },
      usage: { inputTokens: 20, cachedInputTokens: 0, outputTokens: 4, otherBillableTokens: null },
      latencyMs: 3378,
      transport: {
        outcome: "accepted",
        httpResponseReceived: true,
        httpStatus: 200,
        providerRequestId: "req_live",
      },
    });
    assert.equal(stored.failureCategory, "result_not_stored");
    assert.equal(stored.renderedText, null);
    assert.equal(stored.references, null);
    assert.equal(stored.question, null);
    assert.equal(stored.billing, "reported");
    assert.equal(stored.usage.inputTokens, 20);
    assert.equal(stored.usage.outputTokens, 4);
    assert.equal(stored.transport?.httpStatus, 200);
    assert.equal(stored.transport?.providerRequestId, "req_live");
    assert.equal(JSON.stringify(stored).includes("PROVIDER-PROSE"), false);

    const partial = unstoredResult({
      disposition: "completed",
      output: null,
      usage: { inputTokens: 5, cachedInputTokens: null, outputTokens: null, otherBillableTokens: null },
      latencyMs: 8,
    });
    assert.equal(partial.billing, "unknown");
    assert.equal(partial.usage.inputTokens, 5);
    assert.equal(partial.usage.cachedInputTokens, null);
    assert.equal(partial.usage.outputTokens, null);
    assert.equal(JSON.stringify(partial.usage).includes("0"), false);
  });

  it("shows a save failure without a successful answer", () => {
    const status = questionStatus({
      state: "failed",
      renderedText: null,
      failureCategory: "result_not_stored",
    });
    assert.equal(status.tone, "failed");
    assert.equal(status.message, "MIA could not save this result. No figure was shown.");
    assert.equal(status.message.includes("22023"), false);
  });
});
