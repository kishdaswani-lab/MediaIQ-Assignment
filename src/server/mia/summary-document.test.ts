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
    assert.deepEqual(body.text?.format?.schema?.required, ["dimension", "metricId"]);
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
      assert.equal(assessed.references.some((reference) => reference.metricId === "spend" && reference.dimension === "channel" && reference.dimensionValue === "Search"), true);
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
    assert.match(overview?.summary ?? "", /Focus\. /);
    assert.match(overview?.summary ?? "", /Search recorded the highest spend/);
    assert.match(overview?.summary ?? "", /Social recorded the lowest spend/);
    assert.match(overview?.summary ?? "", /Limits\./);
    assert.match(overview?.summary ?? "", /Conversions were not in the saved file/);
    assert.match(overview?.summary ?? "", /Revenue was not in the saved file/);
    assert.equal(overview?.summary.includes("because"), false);
    assert.equal(overview?.summary.includes("recommend"), false);
    const reloaded = panelInsights(JSON.stringify(document), ["performance_overview", "channel_performance", "campaign_performance", "conversion_funnel"]);
    assert.match(reloaded?.find((item) => item.panelId === "performance_overview")?.summary ?? "", /Focus\. /);
  });

  it("rejects malformed selections, unsupported metrics, and missing conversions", () => {
    const summary = harbor();
    const missing = assessPerformanceSummary({ evidenceId, summary, response: {} });
    const wrongType = assessPerformanceSummary({ evidenceId, summary, response: { dimension: "channel", metricId: 12 } });
    const extra = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "spend", greater: "Social" },
    });
    const blank = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "" },
    });
    const unsupportedMetric = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "impressions" },
    });
    const missingConversions = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "conversions" },
    });
    const oldReading = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { reading: "Search recorded more of the recorded spend than Social." },
    });
    for (const result of [missing, wrongType, extra, blank, unsupportedMetric, missingConversions, oldReading]) {
      assert.equal(result.ok, false);
    }
    if (!missing.ok) assert.equal(missing.code, "missing_required_field");
    if (!wrongType.ok) assert.equal(wrongType.code, "invalid_field_type");
    if (!extra.ok) assert.equal(extra.code, "invalid_response_shape");
    if (!blank.ok) assert.equal(blank.code, "invalid_field_length");
    if (!unsupportedMetric.ok) assert.equal(unsupportedMetric.code, "unsupported_claim");
    if (!missingConversions.ok) assert.equal(missingConversions.code, "unsupported_claim");
    if (!oldReading.ok) assert.equal(oldReading.code, "invalid_response_shape");
    const present = composePerformanceSummary({
      evidenceId,
      summary: conversionHarbor(),
      response: { dimension: "channel", metricId: "spend" },
    });
    assert.equal(present?.panels[0]?.summary.includes("Conversions were not in the saved file"), false);
  });

  it("accepts a conversion comparison only when the metric is present for both channels", () => {
    const summary = conversionHarbor();
    assert.equal(summary.conversions, "400");
    assert.equal(summary.channels.find((group) => group.name === "Search")?.conversions, "300");
    assert.equal(summary.channels.find((group) => group.name === "Social")?.conversions, "100");
    const accepted = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "conversions" },
    });
    assert.equal(accepted.ok, true);
    const document = composePerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "conversions" },
    });
    const overview = document?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "";
    assert.match(overview, /Conversions for the file was 400\./);
    assert.match(overview, /Conversions for Search is greater than Conversions for Social\. 300 compared with 100\./);
    assert.match(overview, /Search conversions are 3 times Social conversions\./);
    assert.match(overview, /Search recorded the highest conversions/);
    const injected = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "conversions", higher: "Social", lower: "Search" },
    });
    assert.equal(injected.ok, false);
    if (!injected.ok) {
      assert.equal(injected.code, "invalid_response_shape");
    }
    const missing = conversionHarbor();
    delete missing.channels[1]?.conversions;
    const unsupported = assessPerformanceSummary({
      evidenceId,
      summary: missing,
      response: { dimension: "channel", metricId: "conversions" },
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
    const response = { dimension: "channel", metricId: "spend" };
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
        output: { dimension: "channel", metricId: "spend", amount: "999999" },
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

  it("rejects a schema-shaped summary whose fields exceed the evidence check", async () => {
    const schema = summaryResponseSchema() as {
      required: string[];
      additionalProperties: boolean;
      properties: { dimension: { enum: string[] }; metricId: { enum: string[] } };
    };
    assert.deepEqual(schema.required, ["dimension", "metricId"]);
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(schema.properties.dimension.enum, ["file", "channel", "campaign"]);
    assert.deepEqual(schema.properties.metricId.enum, ["spend", "clicks", "conversions"]);
    assert.equal(factualSubstance({ dimension: "channel", metricId: "clicks" }), "ready");
    assert.equal(factualSubstance({}), "invalid");
    assert.equal(factualSubstance({ dimension: "channel" }), "invalid");
    assert.equal(factualSubstance({ dimension: "channel", metricId: 12 }), "invalid");
    assert.equal(factualSubstance({ facts: [], comparisons: [] }), "invalid");

    const parsed = readProviderResponse({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ dimension: "channel", metricId: "clicks" }) }] }],
      usage: { input_tokens: 417, output_tokens: 12, input_tokens_details: { cached_tokens: 0 }, total_tokens: 429 },
    });
    assert.equal(parsed?.disposition, "completed");
    assert.deepEqual(parsed?.output, { dimension: "channel", metricId: "clicks" });

    const malformed = readProviderResponse({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ dimension: "channel", metricId: "clicks", reading: "Search is higher." }) }] }],
      usage: { input_tokens: 417, output_tokens: 20, input_tokens_details: { cached_tokens: 0 }, total_tokens: 437 },
    });
    assert.equal(malformed?.disposition, "invalid");
    assert.equal(malformed?.output, null);
    assert.equal(malformed?.rejectionCode, "invalid_response_shape");

    installDatabase([
      [{ authorized: true, provider: "openai", model: MIA_MODEL }],
      [],
      [stored("refused", "That response could not be checked against the saved evidence.")],
    ]);
    useMiaProviderClient({
      respond: async () => ({
        disposition: "invalid",
        output: null,
        rejectionCode: "invalid_response_shape",
        usage: { inputTokens: 417, cachedInputTokens: 0, outputTokens: 20, otherBillableTokens: null },
        latencyMs: 4464,
      }),
    });
    const rejected = await dispatchValidatedRequest(ownerId, identity(harbor()), summaryRequest(), null);
    assert.equal(rejected.state, "refused");
    assert.equal(rejected.renderedText, "That response could not be checked against the saved evidence.");
    assert.equal(calls.some((call) => call.values.includes("invalid_response_shape")), true);
  });

  it("rejects empty, malformed, and truncated summary output", () => {
    assert.equal(factualSubstance({ observations: [], comparisons: [], reading: "Search recorded more spend than Social.", limits: [] }), "invalid");
    assert.equal(factualSubstance({ dimension: "file", metricId: "clicks" }), "ready");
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

  it("calculates channel and campaign comparisons from saved multi-word evidence", () => {
    const summary = academicEvidence();
    assert.deepEqual(summary.channels.map((group) => group.name), ["Search", "Social"]);
    assert.deepEqual(summary.campaigns.map((group) => group.name), ["Holiday Gift Guide", "Year-End Essentials"]);
    assert.equal(summary.channels.find((group) => group.name === "Search")?.clicks, "200");
    assert.equal(summary.channels.find((group) => group.name === "Social")?.clicks, "100");
    assert.equal(summary.campaigns.find((group) => group.name === "Holiday Gift Guide")?.clicks, "220");
    assert.equal(summary.campaigns.find((group) => group.name === "Year-End Essentials")?.clicks, "80");
    assert.equal(summary.campaigns.find((group) => group.name === "Holiday Gift Guide")?.conversions, "40");
    assert.equal(summary.campaigns.find((group) => group.name === "Year-End Essentials")?.conversions, "10");

    const channelClicks = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "clicks" },
    });
    assert.equal(channelClicks.ok, true);
    const channelDocument = composePerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "clicks" },
    });
    const channelOverview = channelDocument?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "";
    assert.match(channelOverview, /Search recorded the highest clicks/);
    assert.match(channelOverview, /Social recorded the lowest clicks/);
    assert.match(channelOverview, /Clicks for Search is greater than Clicks for Social\. 200 compared with 100\./);

    const campaignClicks = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "campaign", metricId: "clicks" },
    });
    assert.equal(campaignClicks.ok, true);
    if (campaignClicks.ok) {
      assert.equal(campaignClicks.references.some((reference) =>
        reference.dimension === "campaign" && reference.dimensionValue === "Holiday Gift Guide" && reference.metricId === "clicks"
      ), true);
    }
    const campaignDocument = composePerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "campaign", metricId: "clicks" },
    });
    const campaignOverview = campaignDocument?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "";
    assert.match(campaignOverview, /Holiday Gift Guide recorded the highest clicks/);
    assert.match(campaignOverview, /Year-End Essentials recorded the lowest clicks/);
    assert.match(campaignOverview, /Clicks for Holiday Gift Guide is greater than Clicks for Year-End Essentials\. 220 compared with 80\./);
    assert.equal(campaignOverview.includes("Year-End Essentials recorded the highest clicks"), false);

    const campaignConversions = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "campaign", metricId: "conversions" },
    });
    assert.equal(campaignConversions.ok, true);
    const conversionDocument = composePerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "campaign", metricId: "conversions" },
    });
    const conversionOverview = conversionDocument?.panels.find((panel) => panel.panelId === "performance_overview")?.summary ?? "";
    assert.match(conversionOverview, /Holiday Gift Guide recorded the highest conversions/);
    assert.match(conversionOverview, /Conversions for Holiday Gift Guide is greater than Conversions for Year-End Essentials\. 40 compared with 10\./);

    const reversedInjection = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "campaign", metricId: "clicks", higher: "Year-End Essentials" },
    });
    assert.equal(reversedInjection.ok, false);
    if (!reversedInjection.ok) {
      assert.equal(reversedInjection.code, "invalid_response_shape");
    }

    const fileClicks = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "file", metricId: "clicks" },
    });
    assert.equal(fileClicks.ok, true);
    const fileDocument = composePerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "file", metricId: "clicks" },
    });
    assert.match(fileDocument?.panels[0]?.summary ?? "", /Clicks for the file was 300\./);
  });

  it("handles equal channel values without inventing a higher scope", () => {
    const summary = equalClicks();
    const assessed = assessPerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "clicks" },
    });
    assert.equal(assessed.ok, true);
    const document = composePerformanceSummary({
      evidenceId,
      summary,
      response: { dimension: "channel", metricId: "clicks" },
    });
    const overview = document?.panels[0]?.summary ?? "";
    assert.match(overview, /Each saved channel recorded the same clicks/);
    assert.match(overview, /Clicks for Search is equal to Clicks for Social/);
    assert.equal(overview.includes("recorded the highest clicks"), false);
  });

  it("rejects mixed-currency spend and still explains a single saved channel", () => {
    const mixed = mixedCurrency();
    const spend = assessPerformanceSummary({
      evidenceId,
      summary: mixed,
      response: { dimension: "channel", metricId: "spend" },
    });
    assert.equal(spend.ok, false);
    if (!spend.ok) {
      assert.equal(spend.code, "unsupported_claim");
    }
    const clicks = composePerformanceSummary({
      evidenceId,
      summary: mixed,
      response: { dimension: "channel", metricId: "clicks" },
    });
    assert.ok(clicks);
    assert.equal(JSON.stringify(clicks).includes("EUR") && JSON.stringify(clicks).includes("greater than"), false);

    const single = singleChannel();
    const assessed = assessPerformanceSummary({
      evidenceId,
      summary: single,
      response: { dimension: "channel", metricId: "spend" },
    });
    assert.equal(assessed.ok, true);
    const document = composePerformanceSummary({
      evidenceId,
      summary: single,
      response: { dimension: "file", metricId: "clicks" },
    });
    assert.match(document?.panels[0]?.summary ?? "", /Clicks for the file was 20\./);
    assert.match(document?.panels[0]?.summary ?? "", /Focus\. /);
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
  return { dimension: "channel", metricId: "spend" };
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

function equalClicks(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-03-01,Harbor,Search,12.00,1000,150,USD",
    "2026-03-02,Harbor,Social,8.00,500,150,USD",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function mixedCurrency(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-05-01,North,Search,10.00,100,20,USD",
    "2026-05-02,North,Social,4.00,80,10,EUR",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function singleChannel(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-04-01,North,Search,10.00,100,20,USD",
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
