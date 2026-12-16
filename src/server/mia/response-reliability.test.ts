import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import type { EvidenceSummary } from "@/server/evidence/types";
import { buildEvidencePacket, buildQualityNotes, renderMiaAnswer } from "./engine";
import {
  MIA_MAX_INPUT_TOKENS,
  MIA_MAX_OUTPUT_TOKENS,
  MIA_MODEL,
  MIA_PROVIDER,
  MIA_INPUT_FRAMING_UNCERTAINTY,
  assessMiaInput,
  inputLimitMessage,
  miaModelRequest,
  readProviderResponse,
  tokenUpperBound,
} from "./provider";
import { selectQuestionContext } from "./selection";

const evidenceId = "11111111-1111-4111-8111-111111111111";
const otherOwner = "22222222-2222-4222-8222-222222222222";
const usage = { input_tokens: 20, output_tokens: 8, input_tokens_details: { cached_tokens: 0 }, total_tokens: 28 };
const providerRoot = path.dirname(fileURLToPath(import.meta.url));

describe("Responses API extraction", () => {
  it("joins text from more than one message and ignores a reasoning item", () => {
    const parsed = readProviderResponse({
      status: "completed",
      output: [
        { type: "reasoning", summary: [{ type: "summary_text", text: "hidden reasoning" }] },
        { type: "message", content: [{ type: "output_text", text: "{\"facts\":[]," }] },
        { type: "message", content: [{ type: "output_text", text: "\"comparisons\":[]}" }] },
      ],
      usage,
    });
    assert.equal(parsed?.disposition, "invalid");
    assert.equal(parsed?.output, null);
    assert.equal(JSON.stringify(parsed).includes("hidden reasoning"), false);
  });

  it("extracts a valid message and joins every output_text part", () => {
    const parsed = readProviderResponse({
      status: "completed",
      output: [
        { type: "reasoning", content: [{ type: "reasoning_text", text: "sk-test-secret-value" }] },
        {
          type: "message",
          content: [
            { type: "output_text", text: "{\"facts\":[{\"metricId\":\"clicks\",\"dimension\":\"file\",\"dimensionValue\":\"\",\"period\":{\"start\":\"2026-03-01\",\"end\":\"2026-03-02\"},\"unit\":\"count\",\"evidenceId\":\"287359bb-62c6-445b-af8b-4e0c0e6e9301\"}]," },
            { type: "output_text", text: "\"comparisons\":[]}" },
          ],
        },
      ],
      usage,
    });
    assert.equal(parsed?.disposition, "completed");
    assert.equal((parsed?.output as { facts: { metricId: string }[] }).facts[0]?.metricId, "clicks");
    assert.deepEqual((parsed?.output as { comparisons: unknown[] }).comparisons, []);
    assert.equal(JSON.stringify(parsed).includes("sk-test-secret-value"), false);
  });

  it("keeps an explicit refusal out of the answer", () => {
    const parsed = readProviderResponse({
      status: "completed",
      output: [{
        type: "message",
        content: [{ type: "refusal", refusal: "REFUSAL-PROSE" }],
      }],
      usage,
    });
    assert.equal(parsed?.disposition, "refused");
    assert.equal(parsed?.output, null);
    assert.equal(JSON.stringify(parsed).includes("REFUSAL-PROSE"), false);
  });

  it("does not accept empty, missing, unexpected, or malformed output as a completed answer", () => {
    const cases = [
      { status: "completed", output: [], usage },
      { status: "completed", usage },
      { status: "completed", output: { text: "{\"facts\":[],\"comparisons\":[]}" }, usage },
      {
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: "not-json" }] }],
        usage,
      },
      {
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: "{\"facts\":\"nope\",\"comparisons\":[]}" }] }],
        usage,
      },
      {
        status: "incomplete",
        output: [{ type: "message", content: [{ type: "output_text", text: "{\"facts\":[],\"comparisons\":[]}" }] }],
        usage,
      },
    ];
    for (const payload of cases) {
      const parsed = readProviderResponse(payload);
      assert.notEqual(parsed?.disposition, "completed");
      assert.equal(parsed?.output, null);
    }
  });

  it("refuses a recommendation embedded in model output without displaying it", () => {
    const summary = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-03-01,Spring,Search,10.00,1000,250,USD",
    ]);
    const parsed = readProviderResponse({
      status: "completed",
      output: [{
        type: "message",
        content: [{ type: "output_text", text: "{\"recommendation\":\"increase the budget\",\"facts\":[],\"comparisons\":[]}" }],
      }],
      usage,
    });
    assert.equal(parsed?.disposition, "completed");
    const answer = renderMiaAnswer({ evidenceId, summary, response: parsed?.output });
    assert.equal(answer.status, "refused");
    assert.equal(answer.refusals[0]?.code, "recommendation");
    assert.equal(answer.sentences.length, 0);
    assert.equal(JSON.stringify(answer).includes("increase the budget"), false);
  });
});

describe("compact evidence packet", () => {
  it("keeps exact limits for a small file, several channels, and absent fields", () => {
    const summary = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,20.00,2000,400,USD",
      "2024-04-02,Harbor,Social,5.00,500,50,USD",
    ]);
    const before = JSON.stringify(summary);
    const packet = buildEvidencePacket(evidenceId, summary);
    const notes = buildQualityNotes(summary);
    assert.equal(JSON.stringify(summary), before);
    assert.equal(notes.some((note) => note.code === "schema_scope"), true);
    assert.equal(notes.some((note) => note.code === "conversions_absent"), true);
    assert.equal(notes.some((note) => note.code === "revenue_absent"), true);
    assert.equal(JSON.stringify(notes).includes("\"0\""), false);
    const input = JSON.parse(assessMiaInput(packet, null, null).request).input as string;
    assert.match(input, /h\tSearch\t/);
    assert.match(input, /h\tSocial\t/);
    assert.equal(input.includes("20.00"), false);
    assert.equal(input.includes("date,campaign"), false);
  });

  it("keeps separate currencies, omitted rates, and an impossible count order", () => {
    const summary = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-05-01,North,Search,10.00,100,200,USD",
      "2024-05-02,North,Social,4.00,80,20,EUR",
    ]);
    const packet = buildEvidencePacket(evidenceId, summary);
    assert.deepEqual(packet.currencyCodes.sort(), ["EUR", "USD"]);
    assert.equal(packet.qualityNotes.some((note) => note.code === "separate_currencies"), true);
    assert.equal(packet.qualityNotes.some((note) => note.code === "count_order"), true);
    assert.equal(packet.qualityNotes.some((note) => note.code === "rate_omitted"), true);
    const input = JSON.parse(miaModelRequest(packet, null) ?? "").input as string;
    assert.match(input, /s:USD/);
    assert.match(input, /s:EUR/);
    assert.equal(input.includes("14.00"), false);
    assert.equal(input.includes("0.00"), false);
  });

  it("selects one fact for a question and keeps the previous validated exchange", () => {
    const summary = csv([
      "date,campaign,channel,spend,impressions,clicks,conversions,revenue,currency",
      "2024-03-01,Spring,Search,10.00,1000,250,10,50.00,USD",
      "2024-03-02,Spring,Social,5.00,500,100,5,20.00,USD",
    ]);
    const selected = selectQuestionContext(evidenceId, summary, "What is the click-through rate for Search?");
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    const assessment = assessMiaInput(selected.packet, selected.question, {
      question: "What is the total spend across all campaigns?",
      answer: "Total spend is 15.00 USD.",
    });
    assert.equal(assessment.withinCeiling, true);
    const input = JSON.parse(assessment.request).input as string;
    assert.match(input, /previous_question\tWhat is the total spend across all campaigns\?/);
    assert.match(input, /previous_answer\tTotal spend is 15\.00 USD\./);
    assert.match(input, /h\tSearch\tt:percent/);
    assert.equal(input.includes("h\tSocial\t"), false);
    assert.equal(input.includes("50.00"), false);
  });

  it("fails a packet that cannot fit and does not change the saved summary", () => {
    const summary = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-06-01,Base,Search,1.00,10,1,USD",
    ]);
    const name = `Campaign ${"y".repeat(4000)}`;
    summary.campaigns = [{
      name,
      impressions: "10",
      clicks: "1",
      ctr: { kind: "exact", value: "0.1" },
      currencies: [{ currency: "USD", spend: "1.00", cpc: { kind: "exact", value: "1" } }],
    }];
    const before = JSON.stringify(summary);
    const packet = buildEvidencePacket(evidenceId, summary);
    const question = `What is the spend for ${name}?`;
    const selected = selectQuestionContext(evidenceId, summary, question);
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    assert.equal(assessMiaInput(selected.packet, selected.question).withinCeiling, false);
    assert.equal(miaModelRequest(selected.packet, selected.question), null);
    assert.equal(JSON.stringify(summary), before);
    assert.equal(packet.campaigns[0], name);
  });

  it("does not give one owner the other owner's evidence id", () => {
    const summary = csv([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-03-01,Spring,Search,10.00,1000,250,USD",
    ]);
    const left = buildEvidencePacket(evidenceId, summary);
    const right = buildEvidencePacket(otherOwner, summary);
    assert.equal(left.evidenceId, evidenceId);
    assert.equal(right.evidenceId, otherOwner);
    assert.equal(JSON.stringify(left).includes(otherOwner), false);
    assert.equal(JSON.stringify(right).includes(evidenceId), false);
  });
});

describe("provider boundaries", () => {
  it("keeps the provider, model, ceilings, and a single request", () => {
    const source = fs.readFileSync(path.join(providerRoot, "provider.ts"), "utf8");
    const service = fs.readFileSync(path.join(providerRoot, "service.ts"), "utf8");
    assert.equal(MIA_PROVIDER, "openai");
    assert.equal(MIA_MODEL, "gpt-6-luna");
    assert.equal(MIA_MAX_INPUT_TOKENS, 3000);
    assert.equal(MIA_MAX_OUTPUT_TOKENS, 500);
    assert.equal(source.split("https://api.openai.com/v1/responses").length, 2);
    assert.equal(source.includes("retry"), false);
    assert.equal(source.includes("service_role"), false);
    assert.equal(service.includes("service_role"), false);
    assert.equal(source.includes("console."), false);
    assert.equal(service.includes("console."), false);
    assert.equal(source.includes("tiktoken"), false);
    assert.equal(tokenUpperBound("a"), 1);
    assert.equal(tokenUpperBound("é"), 2);
    assert.ok(tokenUpperBound("é") > "é".length);
    assert.equal(tokenUpperBound("a".repeat(MIA_MAX_INPUT_TOKENS - MIA_INPUT_FRAMING_UNCERTAINTY)) + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS, true);
    assert.equal(tokenUpperBound("a".repeat(MIA_MAX_INPUT_TOKENS - MIA_INPUT_FRAMING_UNCERTAINTY + 1)) + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS, false);
    assert.equal(inputLimitMessage.includes("3,000-token"), false);
    assert.equal(inputLimitMessage.includes("exact model-token count"), true);
  });
});

function csv(lines: string[]): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode(lines.join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}
