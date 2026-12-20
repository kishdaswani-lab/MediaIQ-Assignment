import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { CALCULATION_VERSION, PARSER_VERSION, type EvidenceSummary } from "@/server/evidence/types";
import { panelInsights } from "@/components/evidence/performance-panels";
import { buildEvidencePacket, factualSubstance } from "./engine";
import { selectQuestionContext } from "./selection";
import { assessPerformanceSummary, composePerformanceSummary } from "./summary-document";
import {
  MIA_MAX_OUTPUT_TOKENS,
  MIA_MODEL,
  assessMiaInput,
  miaModelRequest,
  readProviderResponse,
  summaryResponseSchema,
  tokenUpperBound,
  useMiaProviderClient,
} from "./provider";
import { dispatchValidatedRequest, replaceMiaDatabase, type MiaRequestRecord } from "./service";

const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const ownerId = "3adf254b-abf2-4ec6-a5da-2dd512d6d19c";
const calls: { text: string; values: unknown[] }[] = [];
const responses: unknown[][] = [];

afterEach(() => {
  calls.length = 0;
  responses.length = 0;
  useMiaProviderClient(null);
  replaceMiaDatabase();
});

describe("AI summary synthesis", () => {
  it("asks for a compact summary inside the existing output ceiling", () => {
    const packet = assessMiaInput(buildEvidencePacket(evidenceId, harbor()), null);
    const body = JSON.parse(miaModelRequest(buildEvidencePacket(evidenceId, harbor()), null) ?? "") as {
      model?: string;
      max_output_tokens?: number;
      store?: boolean;
      text?: { format?: { name?: string; schema?: { required?: string[] } } };
    };
    assert.equal(packet.withinCeiling, true);
    assert.equal(body.model, MIA_MODEL);
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, MIA_MAX_OUTPUT_TOKENS);
    assert.equal(body.max_output_tokens, 500);
    assert.equal(body.text?.format?.name, "mia_evidence_summary");
    assert.deepEqual(body.text?.format?.schema?.required, ["reading"]);
    const question = JSON.parse(miaModelRequest(buildEvidencePacket(evidenceId, harbor()), "What is the spend for Harbor?") ?? "") as {
      max_output_tokens?: number;
      text?: { format?: { name?: string } };
    };
    assert.equal(question.max_output_tokens, 500);
    assert.equal(question.text?.format?.name, "mia_evidence_references");
  });

  it("composes a grounded synthesis and keeps it after a reload-shaped read", () => {
    const summary = harbor();
    const response = harborSummary();
    assert.ok(tokenUpperBound(JSON.stringify(response)) < MIA_MAX_OUTPUT_TOKENS);
    assert.equal(factualSubstance(response), "ready");
    const document = composePerformanceSummary({ evidenceId, summary, response });
    assert.ok(document);
    const assessed = assessPerformanceSummary({ evidenceId, summary, response });
    assert.equal(assessed.ok, true);
    if (assessed.ok) {
      assert.equal(assessed.references.some((reference) => reference.metricId === "spend" && reference.dimension === "file"), true);
      assert.equal(JSON.stringify(response).includes("12.00"), false);
    }
    const overview = document?.panels.find((panel) => panel.panelId === "performance_overview");
    assert.match(overview?.summary ?? "", /Observed\./);
    assert.match(overview?.summary ?? "", /Spend for the file in USD was \$20\.00 USD\./);
    assert.match(overview?.summary ?? "", /Spend for Search in USD was \$12\.00 USD\./);
    assert.match(overview?.summary ?? "", /Spend for Social in USD was \$8\.00 USD\./);
    assert.match(overview?.summary ?? "", /Comparison\./);
    assert.match(overview?.summary ?? "", /Spend for Search in USD is greater than Spend for Social in USD/);
    assert.match(overview?.summary ?? "", /Search spend is 60 percent of file spend/);
    assert.match(overview?.summary ?? "", /Social spend is 40 percent of file spend/);
    assert.match(overview?.summary ?? "", /Search clicks are 2 times Social clicks/);
    assert.match(document?.panels.find((panel) => panel.panelId === "channel_performance")?.summary ?? "", /Search clicks are 2 times Social clicks/);
    assert.match(overview?.summary ?? "", /Reading\. Search recorded more of the recorded spend than Social\./);
    assert.match(overview?.summary ?? "", /Limits\./);
    assert.match(overview?.summary ?? "", /Conversions were not in the saved file/);
    assert.match(overview?.summary ?? "", /Revenue was not in the saved file/);
    assert.equal(overview?.summary.includes("because"), false);
    assert.equal(overview?.summary.includes("recommend"), false);
    const reloaded = panelInsights(JSON.stringify(document), ["performance_overview", "channel_performance", "campaign_performance", "conversion_funnel"]);
    assert.match(reloaded?.find((item) => item.panelId === "performance_overview")?.summary ?? "", /Reading\. Search recorded/);
  });

  it("rejects invented figures, unknown channels, false comparisons, causes, and a present metric claimed absent", () => {
    const summary = harbor();
    assert.equal(assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search spend was $12.00 and caused the result." },
    }).ok, false);
    assert.equal(assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Display recorded more of the recorded spend than Search." },
    }).ok, false);
    const contradicted = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Social recorded more of the recorded spend than Search." },
    });
    assert.equal(contradicted.ok, false);
    if (!contradicted.ok) {
      assert.equal(contradicted.code, "contradictory_comparison");
    }
    assert.equal(assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Meta should receive the budget." },
    }).ok, false);
    assert.equal(assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "The channels show strong performance overall." },
    }).ok, false);
    const withConversions = harbor();
    withConversions.conversions = "4";
    withConversions.channels = withConversions.channels.map((group) => ({ ...group, conversions: "2" }));
    withConversions.campaigns = withConversions.campaigns.map((group) => ({ ...group, conversions: "4" }));
    const tied = assessPerformanceSummary({
      evidenceId,
      summary: withConversions,
      response: { reading: "Search recorded more conversions than Social." },
    });
    assert.equal(tied.ok, false);
    if (!tied.ok) {
      assert.equal(tied.code, "contradictory_comparison");
    }
    const present = composePerformanceSummary({
      evidenceId,
      summary: withConversions,
      response: { reading: "Search recorded more of the recorded spend than Social." },
    });
    assert.equal(present?.panels[0]?.summary.includes("Conversions were not in the saved file"), false);
    assert.equal(assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search is more efficient than Social." },
    }).ok, false);
    const uncovered = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "" },
    });
    assert.equal(uncovered.ok, false);
    if (!uncovered.ok) {
      assert.equal(uncovered.code, "invalid_field_length");
    }
    const missing = assessPerformanceSummary({ evidenceId, summary, response: {} });
    const wrongType = assessPerformanceSummary({ evidenceId, summary, response: { reading: 12 } });
    const extra = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more of the recorded spend than Social.", observations: ["spend"] },
    });
    const roi = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded a higher ROI than Social." },
    });
    const revenue = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more revenue than Social." },
    });
    for (const result of [missing, wrongType, extra, roi, revenue]) {
      assert.equal(result.ok, false);
    }
    if (!missing.ok) assert.equal(missing.code, "missing_required_field");
    if (!wrongType.ok) assert.equal(wrongType.code, "invalid_field_type");
    if (!extra.ok) assert.equal(extra.code, "invalid_response_shape");
    if (!roi.ok) assert.equal(roi.code, "unsupported_claim");
    if (!revenue.ok) assert.equal(revenue.code, "unsupported_claim");
  });

  it("accepts a conversion comparison only when it agrees with the saved totals", () => {
    const summary = conversionHarbor();
    assert.equal(summary.conversions, "400");
    assert.equal(summary.channels.find((group) => group.name === "Search")?.conversions, "300");
    assert.equal(summary.channels.find((group) => group.name === "Social")?.conversions, "100");
    const accepted = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more conversions than Social." },
    });
    assert.equal(accepted.ok, true);
    const document = composePerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more conversions than Social." },
    });
    const overview = document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "";
    assert.match(overview, /Conversions for the file was 400\./);
    assert.match(overview, /Conversions for Search is greater than Conversions for Social\. 300 compared with 100\./);
    assert.match(overview, /Search conversions are 3 times Social conversions\./);
    const reversed = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Social recorded more conversions than Search." },
    });
    assert.equal(reversed.ok, false);
    if (!reversed.ok) {
      assert.equal(reversed.code, "contradictory_comparison");
    }
    const missing = conversionHarbor();
    delete missing.channels[1]?.conversions;
    const unsupported = assessPerformanceSummary({
      evidenceId,
      summary: missing,
      response: { reading: "Search recorded more conversions than Social." },
    });
    assert.equal(unsupported.ok, false);
    if (!unsupported.ok) {
      assert.equal(unsupported.code, "unsupported_claim");
    }
  });

  it("shows a recorded zero and does not describe absent conversions as zero", () => {
    const summary = harbor();
    summary.clicks = "0";
    summary.channels = summary.channels.map((group) => ({ ...group, clicks: "0" }));
    summary.campaigns = summary.campaigns.map((group) => ({ ...group, clicks: "0" }));
    const response = { reading: "Search recorded more of the recorded spend than Social." };
    const document = composePerformanceSummary({ evidenceId, summary, response });
    assert.match(document?.panels[0]?.summary ?? "", /Clicks for the file was 0\./);
    assert.match(document?.panels[0]?.summary ?? "", /not in the saved file/);
    assert.equal(document?.panels[0]?.summary.includes("Conversions for the file was 0"), false);
  });

  it("does not store an incomplete summary or replace the previous exchange", async () => {
    installDatabase([
      [{ authorized: true, provider: "openai", model: MIA_MODEL }],
      [],
      [stored("failed", null)],
    ]);
    useMiaProviderClient({
      respond: async () => ({
        disposition: "incomplete",
        output: null,
        usage: { inputTokens: 559, cachedInputTokens: 0, outputTokens: 500, otherBillableTokens: null },
        latencyMs: 20,
      }),
    });
    const result = await dispatchValidatedRequest(ownerId, identity(harbor()), summaryRequest(), null);
    assert.equal(result.state, "failed");
    assert.equal(result.renderedText, null);
    const recorded = calls.find((call) => call.text.includes("record_mia_attempt_outcome"));
    assert.equal(recorded?.values[2], "failed");
    assert.equal(recorded?.values[13], null);
    assert.equal(recorded?.values[14], null);
  });

  it("persists a synthetic summary without sending model amounts", async () => {
    installDatabase([
      [{ authorized: true, provider: "openai", model: MIA_MODEL }],
      [],
      [stored("refused", "MIA could not use that response as evidence. No figure was shown.")],
    ]);
    useMiaProviderClient({
      respond: async () => ({
        disposition: "completed",
        output: { reading: "Search recorded more of the recorded spend than Social. Spend was 999999." },
        usage: { inputTokens: 40, cachedInputTokens: 0, outputTokens: 30, otherBillableTokens: null },
        latencyMs: 12,
      }),
    });
    const rejected = await dispatchValidatedRequest(ownerId, identity(harbor()), summaryRequest(), null);
    assert.equal(rejected.state, "refused");
    assert.equal(calls.some((call) => JSON.stringify(call.values).includes("999999")), false);

    calls.length = 0;
    responses.length = 0;
    installDatabase([
      [{ authorized: true, provider: "openai", model: MIA_MODEL }],
      [],
      [stored("completed", "{\"contextVersion\":\"mia-panel-1\"}")],
    ]);
    useMiaProviderClient({
      respond: async () => ({
        disposition: "completed",
        output: harborSummary(),
        usage: { inputTokens: 40, cachedInputTokens: 0, outputTokens: 30, otherBillableTokens: null },
        latencyMs: 12,
      }),
    });
    const saved = await dispatchValidatedRequest(ownerId, identity(harbor()), summaryRequest(), null);
    assert.equal(saved.state, "completed");
    const recorded = calls.find((call) => call.text.includes("record_mia_attempt_outcome"));
    assert.match(String(recorded?.values[10]), /Spend for Search in USD was \$12\.00 USD/);
    assert.equal(String(recorded?.values[10]).includes("999999"), false);
    assert.equal(recorded?.values[13], null);
  });

  it("rejects a schema-shaped summary whose text exceeds the evidence check", async () => {
    const schema = summaryResponseSchema() as {
      required: string[];
      properties: { reading: { minLength: number; maxLength: number } };
    };
    assert.deepEqual(schema.required, ["reading"]);
    assert.equal(schema.properties.reading.minLength, 12);
    assert.equal(schema.properties.reading.maxLength, 240);
    assert.equal(factualSubstance({ reading: "S".repeat(240) }), "ready");
    assert.equal(factualSubstance({ reading: "R".repeat(241) }), "invalid");
    assert.equal(factualSubstance({}), "invalid");
    assert.equal(factualSubstance({ reading: "" }), "invalid");
    assert.equal(factualSubstance({ reading: 12 }), "invalid");

    const longReading = "R".repeat(241);
    const parsed = readProviderResponse({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ reading: longReading }) }] }],
      usage: { input_tokens: 417, output_tokens: 139, input_tokens_details: { cached_tokens: 0 }, total_tokens: 556 },
    });
    assert.equal(parsed?.disposition, "invalid");
    assert.equal(parsed?.output, null);
    assert.equal(parsed?.rejectionCode, "invalid_field_length");

    installDatabase([
      [{ authorized: true, provider: "openai", model: MIA_MODEL }],
      [],
      [stored("refused", "That response could not be checked against the saved evidence.")],
    ]);
    useMiaProviderClient({
      respond: async () => ({
        disposition: "invalid",
        output: null,
        rejectionCode: "invalid_field_length",
        usage: { inputTokens: 417, cachedInputTokens: 0, outputTokens: 139, otherBillableTokens: null },
        latencyMs: 4464,
      }),
    });
    const rejected = await dispatchValidatedRequest(ownerId, identity(harbor()), summaryRequest(), null);
    assert.equal(rejected.state, "refused");
    assert.equal(rejected.renderedText, "That response could not be checked against the saved evidence.");
    assert.equal(calls.some((call) => JSON.stringify(call.values).includes(longReading)), false);
    assert.equal(calls.some((call) => call.values.includes("invalid_field_length")), true);
  });

  it("rejects empty, malformed, and truncated summary output", () => {
    assert.equal(factualSubstance({ observations: [], comparisons: [], reading: "Search recorded more spend than Social.", limits: [] }), "invalid");
    assert.equal(factualSubstance({ reading: "Search recorded more spend than Social." }), "ready");
    assert.equal(composePerformanceSummary({ evidenceId, summary: harbor(), response: { facts: "not-a-list" } }), null);
    const truncated = readProviderResponse({
      status: "incomplete",
      incomplete_details: { reason: "max_output_tokens" },
      output: [{ type: "message", content: [{ type: "output_text", text: "{\"observations\":[\"f\\ts:USD\"]" }] }],
      usage: { input_tokens: 40, output_tokens: 500, input_tokens_details: { cached_tokens: 0 }, total_tokens: 540 },
    });
    assert.equal(truncated?.disposition, "incomplete");
    assert.equal(truncated?.output, null);
  });

  it("accepts multi-word campaign comparisons and rejects reversed, unknown, invented, and unsupported readings", () => {
    const summary = academicEvidence();
    assert.deepEqual(summary.channels.map((group) => group.name), ["Search", "Social"]);
    assert.deepEqual(summary.campaigns.map((group) => group.name), ["Holiday Gift Guide", "Year-End Essentials"]);
    assert.equal(summary.channels.find((group) => group.name === "Search")?.clicks, "200");
    assert.equal(summary.channels.find((group) => group.name === "Social")?.clicks, "100");
    assert.equal(summary.campaigns.find((group) => group.name === "Holiday Gift Guide")?.clicks, "220");
    assert.equal(summary.campaigns.find((group) => group.name === "Year-End Essentials")?.clicks, "80");
    assert.equal(summary.campaigns.find((group) => group.name === "Holiday Gift Guide")?.conversions, "40");
    assert.equal(summary.campaigns.find((group) => group.name === "Year-End Essentials")?.conversions, "10");

    const acceptedCampaign = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded more clicks than Year-End Essentials." },
    });
    assert.equal(acceptedCampaign.ok, true);

    const reversedCampaign = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Year-End Essentials recorded more clicks than Holiday Gift Guide." },
    });
    assert.equal(reversedCampaign.ok, false);
    if (!reversedCampaign.ok) {
      assert.equal(reversedCampaign.code, "contradictory_comparison");
    }

    const acceptedChannel = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more clicks than Social." },
    });
    assert.equal(acceptedChannel.ok, true);

    const unknown = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded more clicks than Display." },
    });
    assert.equal(unknown.ok, false);
    if (!unknown.ok) {
      assert.equal(unknown.code, "unsupported_claim");
    }

    const invented = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded 220 more clicks than Year-End Essentials." },
    });
    const unsupportedMetric = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded more impressions than Year-End Essentials." },
    });
    assert.equal(invented.ok, false);
    assert.equal(unsupportedMetric.ok, false);
    if (!invented.ok) {
      assert.equal(invented.code, "unsupported_claim");
    }
    if (!unsupportedMetric.ok) {
      assert.equal(unsupportedMetric.code, "unsupported_claim");
    }

    const falseComparison = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Social recorded more clicks than Search." },
    });
    assert.equal(falseComparison.ok, false);
    if (!falseComparison.ok) {
      assert.equal(falseComparison.code, "contradictory_comparison");
    }

    const recommendation = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search should receive the budget." },
    });
    const revenue = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded more revenue than Year-End Essentials." },
    });
    const roi = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded a higher ROI than Year-End Essentials." },
    });
    for (const result of [recommendation, revenue, roi]) {
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.code, "unsupported_claim");
      }
    }

    const unspecifiedMetric = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded more than Year-End Essentials." },
    });
    assert.equal(unspecifiedMetric.ok, false);
    if (!unspecifiedMetric.ok) {
      assert.equal(unspecifiedMetric.code, "unsupported_claim");
    }

    const mixedDimension = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more clicks than Holiday Gift Guide." },
    });
    assert.equal(mixedDimension.ok, false);
    if (!mixedDimension.ok) {
      assert.equal(mixedDimension.code, "unsupported_claim");
    }

    const acceptedConversions = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Holiday Gift Guide recorded more conversions than Year-End Essentials." },
    });
    assert.equal(acceptedConversions.ok, true);

    const reversedConversions = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Year-End Essentials recorded more conversions than Holiday Gift Guide." },
    });
    assert.equal(reversedConversions.ok, false);
    if (!reversedConversions.ok) {
      assert.equal(reversedConversions.code, "contradictory_comparison");
    }
  });

  it("refuses the platform conversion question locally", () => {
    const selected = selectQuestionContext(evidenceId, harbor(), "Which platform is delivering better conversions?");
    assert.equal(selected.status, "refused");
    if (selected.status === "refused") {
      assert.equal(selected.code, "missing_source");
      assert.equal(selected.message, "That metric was not included in the saved evidence.");
    }
  });
});

function harborSummary() {
  return { reading: "Search recorded more of the recorded spend than Social." };
}

function harbor(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-03-01,Harbor,Search,12.00,1000,200,USD",
    "2026-03-02,Harbor,Social,8.00,500,100,USD",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function conversionHarbor(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,conversions,currency",
    "2026-03-01,Harbor,Search,12.00,1000,200,300,USD",
    "2026-03-02,Harbor,Social,8.00,500,100,100,USD",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function academicEvidence(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,conversions,currency",
    "2026-03-01,Holiday Gift Guide,Search,12.00,1000,140,25,USD",
    "2026-03-02,Holiday Gift Guide,Social,6.00,400,80,15,USD",
    "2026-03-03,Year-End Essentials,Search,5.00,300,60,8,USD",
    "2026-03-04,Year-End Essentials,Social,3.00,200,20,2,USD",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function summaryRequest(): MiaRequestRecord {
  return {
    requestId: "33333333-3333-4333-8333-333333333333",
    requestType: "performance_summary",
    state: "validating",
    resultCode: "created",
    availability: "awaiting_provider",
    renderedText: null,
    failureCategory: null,
    createdAt: null,
    completedAt: null,
  };
}

function identity(summary: EvidenceSummary) {
  return {
    id: evidenceId,
    parserVersion: PARSER_VERSION,
    calculationVersion: CALCULATION_VERSION,
    summary,
  };
}

function stored(state: string, renderedText: string | null) {
  return {
    request_id: "33333333-3333-4333-8333-333333333333",
    request_type: "performance_summary",
    state,
    rendered_text: renderedText,
    failure_category: null,
    created_at: new Date("2026-03-02T00:00:00.000Z"),
    completed_at: null,
  };
}

function installDatabase(next: unknown[][]) {
  responses.push(...next);
  replaceMiaDatabase(() => async (strings, ...values) => {
    calls.push({ text: strings.join(" "), values: [...values] });
    return responses.shift() ?? [];
  });
}
