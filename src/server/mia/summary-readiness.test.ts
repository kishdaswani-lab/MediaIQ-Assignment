import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import type { EvidenceSummary } from "@/server/evidence/types";
import { buildEvidencePacket, factualSubstance } from "./engine";
import { assessPerformanceSummary, composePerformanceSummary } from "./summary-document";
import {
  MIA_INPUT_FRAMING_UNCERTAINTY,
  MIA_MAX_INPUT_TOKENS,
  MIA_MAX_OUTPUT_TOKENS,
  MIA_MODEL,
  MIA_TIMEOUT_MS,
  assessMiaInput,
  miaModelRequest,
  readProviderResponse,
} from "./provider";

const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";

describe("summary live-validation readiness", () => {
  it("keeps the configured adapter and the 500-token ceiling", () => {
    const body = JSON.parse(miaModelRequest(buildEvidencePacket(evidenceId, harbor()), null) ?? "") as {
      model?: string;
      max_output_tokens?: number;
      store?: boolean;
      reasoning?: { effort?: string };
      instructions?: string;
      text?: { format?: { name?: string } };
    };
    assert.equal(body.model, MIA_MODEL);
    assert.equal(body.model, "gpt-6-luna");
    assert.equal(body.store, false);
    assert.equal(body.reasoning?.effort, "none");
    assert.equal(body.max_output_tokens, 500);
    assert.equal(body.max_output_tokens, MIA_MAX_OUTPUT_TOKENS);
    assert.equal(MIA_TIMEOUT_MS, 30_000);
    assert.equal(body.text?.format?.name, "mia_evidence_summary");
    assert.match(body.instructions ?? "", /Return reading only/);
    assert.match(body.instructions ?? "", /names a channel or campaign/);
    assert.match(body.instructions ?? "", /A no conversions/);
    assert.match(body.instructions ?? "", /V no revenue/);
  });

  it("fits a useful Harbor summary inside 500 bytes and the input ceiling", () => {
    const summary = harbor();
    const packet = buildEvidencePacket(evidenceId, summary);
    const assessment = assessMiaInput(packet, null);
    assert.equal(assessment.withinCeiling, true);
    assert.ok(assessment.body + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS);
    const response = usefulSummary(summary);
    const bytes = Buffer.byteLength(JSON.stringify(response));
    assert.equal(bytes <= 500, true);
    assert.equal(assessment.body + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS, true);
    assert.equal(packet.available.length, 18);
    assert.equal(assessment.body, 1772);
    assert.equal(factualSubstance(response), "ready");
    const document = composePerformanceSummary({ evidenceId, summary, response });
    assert.match(document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "", /\$20\.00 USD/);
    assert.match(document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "", /\$12\.00 USD/);
    assert.match(document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "", /\$8\.00 USD/);
    assert.match(document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "", /Conversions were not in the saved file/);
    assert.match(document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "", /Revenue was not in the saved file/);
    assert.match(document?.panels.find((panel) => panel.panelId === "channel_performance")?.summary ?? "", /Reading\. Search recorded/);
  });

  it("measures several channels, many observations, quality notes, and incomparable money", () => {
    const several = csv(channelRows(["Search", "Social", "Video", "Display", "Email", "Retail"]));
    const severalPacket = buildEvidencePacket(evidenceId, several);
    assert.equal(assessMiaInput(severalPacket, null).withinCeiling, true);
    const severalResponse = { reading: "Social recorded more of the recorded spend than Search." };
    assert.ok(composePerformanceSummary({ evidenceId, summary: several, response: severalResponse }));

    const many = csv(channelRows(Array.from({ length: 12 }, (_, index) => `Channel${index}`)));
    const manyPacket = buildEvidencePacket(evidenceId, many);
    assert.equal(assessMiaInput(manyPacket, null).withinCeiling, true);
    assert.equal(assessMiaInput(manyPacket, null).body, 2592);
    assert.equal(assessMiaInput(manyPacket, null).body + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS, true);
    assert.equal(manyPacket.available.length > 16, true);
    const manyAssessment = assessPerformanceSummary({
      evidenceId,
      summary: many,
      response: { reading: "Channel1 recorded more of the recorded spend than Channel0." },
    });
    assert.equal(manyAssessment.ok, false);
    if (!manyAssessment.ok) {
      assert.equal(manyAssessment.code, "missing_evidence_coverage");
    }

    const omitted = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2026-04-01,North,Search,10.00,0,0,USD",
    ]);
    const omittedPacket = buildEvidencePacket(evidenceId, omitted);
    assert.equal(omittedPacket.qualityNotes.some((note) => note.code === "rate_omitted"), true);
    assert.equal(assessMiaInput(omittedPacket, null).withinCeiling, true);
    const omittedResponse = usefulSummary(omitted);
    assert.ok(composePerformanceSummary({ evidenceId, summary: omitted, response: omittedResponse }));

    const mixed = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2026-05-01,North,Search,10.00,100,20,USD",
      "2026-05-02,North,Social,4.00,80,10,EUR",
    ]);
    const mixedPacket = buildEvidencePacket(evidenceId, mixed);
    assert.equal(mixedPacket.qualityNotes.some((note) => note.code === "separate_currencies"), true);
    const mixedResponse = { reading: "Search recorded more of the recorded spend than Social.", comparisons: [] };
    assert.equal(composePerformanceSummary({ evidenceId, summary: mixed, response: mixedResponse }), null);
    const grounded = composePerformanceSummary({
      evidenceId,
      summary: mixed,
      response: { reading: "Search recorded more clicks than Social." },
    });
    assert.equal(JSON.stringify(grounded).includes("EUR") && JSON.stringify(grounded).includes("greater than"), false);
  });

  it("rejects ceiling, incomplete, missing, excessive, and invalid summary output", () => {
    const summary = harbor();
    const valid = usefulSummary(summary);
    const ceilingText = JSON.stringify(valid);
    const parsed = readProviderResponse({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: ceilingText }] }],
      usage: { input_tokens: 40, output_tokens: Buffer.byteLength(ceilingText), input_tokens_details: { cached_tokens: 0 }, total_tokens: 40 },
    });
    assert.equal(parsed?.disposition, "completed");
    assert.ok(parsed?.output);
    assert.equal(readProviderResponse({
      status: "incomplete",
      output: [{ type: "message", content: [{ type: "output_text", text: ceilingText }] }],
      usage: { input_tokens: 40, output_tokens: 500, input_tokens_details: { cached_tokens: 0 }, total_tokens: 540 },
    })?.output, null);
    assert.equal(factualSubstance({ comparisons: [], reading: "Search recorded more spend than Social.", limits: [] }), "invalid");
    assert.equal(factualSubstance({ ...valid, observations: ["f\ts:USD"] }), "invalid");
    assert.equal(factualSubstance({ reading: "" }), "invalid");
    assert.equal(factualSubstance({ reading: "R".repeat(241) }), "invalid");
    assert.equal(composePerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search caused the difference." },
    }), null);
    assert.equal(Buffer.byteLength(JSON.stringify({ reading: "C".repeat(240) })) <= 500, true);
  });
});

function usefulSummary(summary: EvidenceSummary) {
  const named = summary.channels[0]?.name ?? summary.campaigns[0]?.name ?? "The";
  const other = summary.channels[1]?.name;
  const reading = other
    ? `${named} recorded more of the recorded spend than ${other}.`
    : `${named} recorded the only available channel spend.`;
  return { reading };
}

function harbor(): EvidenceSummary {
  return csv([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-03-01,Harbor,Search,12.00,1000,200,USD",
    "2026-03-02,Harbor,Social,8.00,500,100,USD",
  ]);
}

function channelRows(names: string[]): string[] {
  return [
    "date,campaign,channel,spend,impressions,clicks,currency",
    ...names.map((name, index) => `2026-03-${String(index + 1).padStart(2, "0")},Harbor,${name},${(index + 1).toFixed(2)},${100 + index},10,USD`),
  ];
}

function csv(lines: string[]): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode(lines.join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}
