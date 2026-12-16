import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { CALCULATION_VERSION, PARSER_VERSION, type EvidenceSummary } from "@/server/evidence/types";
import {
  factualSubstance,
  invalidEvidenceResponseMessage,
  renderMiaAnswer,
  resolveFact,
  type FactReference,
} from "./engine";
import { responseSchema, readProviderResponse, useMiaProviderClient, type MiaProviderClient } from "./provider";
import { selectQuestionContext, selectionRefusalMessages } from "./selection";
import { dispatchValidatedRequest, openEvidenceQuestion, replaceMiaDatabase, type MiaRequestRecord } from "./service";

const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const otherEvidenceId = "11111111-1111-4111-8111-111111111111";
const ownerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const requestId = "33333333-3333-4333-8333-333333333333";
const usage = {
  input_tokens: 20,
  output_tokens: 8,
  input_tokens_details: { cached_tokens: 0 },
  total_tokens: 28,
};
const calls: { text: string; values: unknown[] }[] = [];

afterEach(() => {
  calls.length = 0;
  useMiaProviderClient(null);
  replaceMiaDatabase();
});

describe("empty factual responses", () => {
  it("does not accept an empty, missing, or non-array facts payload as a completed answer", () => {
    const cases = [
      "{\"facts\":[],\"comparisons\":[]}",
      "{\"comparisons\":[]}",
      "{\"facts\":null,\"comparisons\":[]}",
      "{\"facts\":{},\"comparisons\":[]}",
      "{}",
      "{\"facts\":[],\"comparisons\":[],\"note\":\"metadata\"}",
      "[]",
      "\"just text\"",
    ];
    for (const text of cases) {
      const parsed = readProviderResponse(providerMessage(text));
      assert.equal(parsed?.disposition, "invalid");
      assert.equal(parsed?.output, null);
      assert.equal(factualSubstance(JSON.parse(text)), "invalid");
    }
    const unusable = readProviderResponse({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: "not-json" }] }],
      usage,
    });
    assert.equal(unusable?.disposition, "incomplete");
    assert.equal(unusable?.output, null);
    const missing = readProviderResponse({ status: "completed", output: [], usage });
    assert.equal(missing?.disposition, "incomplete");
    assert.equal(missing?.output, null);
  });

  it("rejects a fact that is missing a required field or uses the wrong type", () => {
    const base = fileSpend();
    const broken = [
      {},
      { ...base, metricId: undefined },
      { ...base, metricId: 12 },
      { ...base, evidenceId: undefined },
      { ...base, period: undefined },
      { ...base, period: { start: base.period.start } },
      { ...base, dimension: "adgroup" },
      { ...base, metricId: "profit" },
      { ...base, unit: 20 },
      [],
    ];
    for (const fact of broken) {
      assert.equal(factualSubstance({ facts: [fact], comparisons: [] }), "invalid");
      const parsed = readProviderResponse(providerMessage(JSON.stringify({ facts: [fact], comparisons: [] })));
      assert.equal(parsed?.disposition, "invalid");
      assert.equal(parsed?.output, null);
    }
  });

  it("renders one saved fact and refuses an unknown, foreign, or conflicting reference", () => {
    const summary = harbor();
    const spend = fileSpend();
    const answered = renderMiaAnswer({
      evidenceId,
      summary,
      question: "What is the total spend across all campaigns?",
      response: { facts: [{ ...spend, value: "999.00" }], comparisons: [] },
    });
    assert.equal(answered.status, "answered");
    assert.equal(answered.sentences[0], "Spend for the file in USD was $20.00 USD.");
    assert.equal(JSON.stringify(answered).includes("999.00"), false);

    const unknown = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: [{ ...spend, evidenceId: otherEvidenceId }], comparisons: [] },
    });
    assert.equal(unknown.status, "refused");
    assert.equal(unknown.refusals[0]?.code, "invalid_evidence");
    assert.equal(JSON.stringify(unknown).includes("20.00"), false);
    const foreign = resolveFact({
      evidenceId,
      summary,
      reference: { ...spend, evidenceId: otherEvidenceId },
    });
    assert.equal(foreign.status, "unavailable");
    if (foreign.status === "unavailable") {
      assert.equal(foreign.code, "invalid_evidence");
    }

    const badMetric = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: [{ ...spend, metricId: "profit" }], comparisons: [] },
    });
    assert.equal(badMetric.status, "refused");
    assert.equal(badMetric.refusals[0]?.code, "invalid_metric");
    assert.equal(JSON.stringify(badMetric).includes("20.00"), false);

    const badPeriod = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: [{ ...spend, period: { start: spend.period.start, end: "2026-04-01" } }], comparisons: [] },
    });
    assert.equal(badPeriod.status, "refused");
    assert.equal(badPeriod.refusals[0]?.code, "incompatible_period");

    const badCurrency = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: [{ ...spend, unit: "EUR" }], comparisons: [] },
    });
    assert.equal(badCurrency.status, "refused");
    assert.equal(badCurrency.refusals[0]?.code, "incompatible_currency");
    assert.equal(JSON.stringify(badCurrency).includes("20.00"), false);

    const omitted = resolveFact({
      evidenceId,
      summary,
      reference: { ...spend, metricId: "cpc", unit: "USD" },
    });
    assert.equal(omitted.status, "unavailable");
    if (omitted.status === "unavailable") {
      assert.equal(omitted.message.includes("$0"), false);
      assert.notEqual(omitted.message, "0");
    }
  });

  it("allows an empty comparison list and rejects a malformed comparison", () => {
    const summary = harbor();
    const spend = fileSpend();
    const search = channelSpend("Search");
    const social = channelSpend("Social");
    const plain = renderMiaAnswer({
      evidenceId,
      summary,
      response: { facts: [spend], comparisons: [] },
    });
    assert.equal(plain.status, "answered");
    assert.equal(plain.sentences.length, 1);

    const compared = renderMiaAnswer({
      evidenceId,
      summary,
      response: {
        facts: [search, social],
        comparisons: [{ left: search, right: social, relation: "gt" }],
      },
    });
    assert.equal(compared.status, "answered");
    assert.equal(compared.sentences.some((sentence) => sentence.includes("greater than")), true);

    const malformed = { facts: [spend], comparisons: [{ left: {}, right: social, relation: "gt" }] };
    assert.equal(factualSubstance(malformed), "invalid");
    assert.equal(readProviderResponse(providerMessage(JSON.stringify(malformed)))?.disposition, "invalid");

    const unsupported = renderMiaAnswer({
      evidenceId,
      summary,
      response: {
        facts: [search],
        comparisons: [{ left: social, right: search, relation: "gt" }],
      },
    });
    assert.equal(unsupported.sentences.some((sentence) => sentence.includes("greater than")), false);
    assert.equal(unsupported.refusals.some((item) => item.code === "false_comparison"), true);
    assert.equal(unsupported.sentences[0], "Spend for Search in USD was $12.00 USD.");
  });

  it("requires a validated reference for spend, clicks, and channel spend", () => {
    const summary = harbor();
    const spend = selectQuestionContext(evidenceId, summary, "What is the total spend across all campaigns?");
    const clicks = selectQuestionContext(evidenceId, summary, "What is the clicks for the file?");
    const search = selectQuestionContext(evidenceId, summary, "What is the spend for Search?");
    assert.equal(spend.status, "selected");
    assert.equal(clicks.status, "selected");
    assert.equal(search.status, "selected");
    if (spend.status !== "selected" || clicks.status !== "selected" || search.status !== "selected") {
      return;
    }
    assert.equal(answerFor(summary, spend.references[0]).sentences[0], "Spend for the file in USD was $20.00 USD.");
    assert.equal(answerFor(summary, clicks.references[0]).sentences[0], "Clicks for the file was 300.");
    assert.equal(answerFor(summary, search.references[0]).sentences[0], "Spend for Search in USD was $12.00 USD.");
    const schema = responseSchema() as { properties: { facts: { minItems?: number }; comparisons: { minItems?: number } } };
    assert.equal(schema.properties.facts.minItems, 1);
    assert.equal(schema.properties.comparisons.minItems, undefined);
  });

  it("refuses revenue and a budget recommendation before any provider call", async () => {
    let callsToProvider = 0;
    useMiaProviderClient(throwingClient(() => {
      callsToProvider += 1;
    }));
    installSelectionDatabase(selectionRefusalMessages.missing_source);
    const revenue = await dispatchValidatedRequest(
      ownerId,
      identity(harbor()),
      request(),
      "What is the revenue for the file?",
    );
    assert.equal(revenue.state, "refused");
    assert.equal(revenue.renderedText, selectionRefusalMessages.missing_source);
    assert.equal(callsToProvider, 0);

    useMiaProviderClient(throwingClient(() => {
      callsToProvider += 1;
    }));
    installRecommendationDatabase();
    const budget = await openEvidenceQuestion(
      ownerId,
      identity(harbor()),
      "Should we increase the budget?",
      "44444444-4444-4444-8444-444444444444",
    );
    assert.equal(budget.state, "refused");
    assert.equal(budget.renderedText, "MIA cannot recommend a campaign or budget change from this evidence.");
    assert.equal(callsToProvider, 0);
    assert.equal(calls.some((call) => call.text.includes("claim_mia_dispatch")), false);
    assert.equal(calls.some((call) => call.text.includes("authorize_experiment_dispatch")), false);
  });

  it("stores a valid reference array and does not store an empty facts response as an answer", async () => {
    const summary = harbor();
    const selected = selectQuestionContext(evidenceId, summary, "What is the total spend across all campaigns?");
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    installOutcomeDatabase("completed", "Spend for the file in USD was $20.00 USD.");
    useMiaProviderClient({
      async respond() {
        return {
          disposition: "completed",
          output: { facts: selected.references, comparisons: [] },
          usage: { inputTokens: 20, cachedInputTokens: 0, outputTokens: 8, otherBillableTokens: null },
          latencyMs: 4,
        };
      },
    });
    const saved = await dispatchValidatedRequest(
      ownerId,
      identity(summary),
      request(),
      "What is the total spend across all campaigns?",
    );
    assert.equal(saved.state, "completed");
    const recorded = recordCall();
    assert.equal(recorded.values[2], "completed");
    assert.ok(Array.isArray(recorded.values[11]));
    assert.equal(typeof recorded.values[11], "object");
    assert.equal(JSON.stringify(recorded.values[11]).startsWith("["), true);
    assert.equal((recorded.values[11] as { metricId: string }[])[0]?.metricId, "spend");

    calls.length = 0;
    installOutcomeDatabase("refused", invalidEvidenceResponseMessage, {
      latest_question: "What is the clicks for the file?",
      latest_answer: "Clicks for the file was 300.",
    });
    useMiaProviderClient({
      async respond() {
        return {
          disposition: "completed",
          output: { facts: [], comparisons: [] },
          usage: { inputTokens: 418, cachedInputTokens: 0, outputTokens: 21, otherBillableTokens: null },
          latencyMs: 5,
        };
      },
    });
    const rejected = await dispatchValidatedRequest(
      ownerId,
      identity(summary),
      request(),
      "What is the total spend across all campaigns?",
    );
    assert.equal(rejected.state, "refused");
    assert.equal(rejected.renderedText, invalidEvidenceResponseMessage);
    const failure = recordCall();
    assert.equal(failure.values[2], "refused");
    assert.equal(failure.values[10], invalidEvidenceResponseMessage);
    assert.equal(failure.values[11], null);
    assert.equal(failure.values[13], null);
    assert.equal(failure.values[14], null);
    assert.equal(JSON.stringify(failure.values).includes("20.00"), false);
    assert.equal(JSON.stringify(failure.values).includes("What is the clicks for the file?"), false);
  });
});

function answerFor(summary: EvidenceSummary, reference: FactReference) {
  return renderMiaAnswer({
    evidenceId,
    summary,
    response: { facts: [reference], comparisons: [] },
  });
}

function providerMessage(text: string) {
  return {
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text }] }],
    usage,
  };
}

function fileSpend(): FactReference {
  const selected = selectQuestionContext(evidenceId, harbor(), "What is the total spend across all campaigns?");
  if (selected.status !== "selected") {
    throw new Error(selected.code);
  }
  return selected.references[0];
}

function channelSpend(name: string): FactReference {
  const selected = selectQuestionContext(evidenceId, harbor(), `What is the spend for ${name}?`);
  if (selected.status !== "selected") {
    throw new Error(selected.code);
  }
  return selected.references[0];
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

function identity(summary: EvidenceSummary) {
  return {
    id: evidenceId,
    parserVersion: PARSER_VERSION,
    calculationVersion: CALCULATION_VERSION,
    summary,
  };
}

function request(): MiaRequestRecord {
  return {
    requestId,
    requestType: "evidence_question",
    state: "validating",
    resultCode: "created",
    availability: "awaiting_provider",
    renderedText: null,
    failureCategory: null,
    createdAt: null,
    completedAt: null,
  };
}

function throwingClient(onCall: () => void): MiaProviderClient {
  return {
    respond: async () => {
      onCall();
      throw new Error("provider was called");
    },
  };
}

function installSelectionDatabase(sentence: string): void {
  replaceMiaDatabase(() => async (strings, ...values) => {
    const text = strings.join(" ");
    calls.push({ text, values: [...values] });
    if (text.includes("refuse_mia_selection")) {
      return [{ request_id: requestId, state: "refused", result_code: "refused", rendered_text: sentence }];
    }
    if (text.includes("read_mia_request")) {
      return [stored("refused", sentence)];
    }
    throw new Error(`unexpected database call: ${text}`);
  });
}

function installRecommendationDatabase(): void {
  const sentence = "MIA cannot recommend a campaign or budget change from this evidence.";
  let reads = 0;
  replaceMiaDatabase(() => async (strings, ...values) => {
    const text = strings.join(" ");
    calls.push({ text, values: [...values] });
    if (text.includes("open_mia_request")) {
      return [{ request_id: requestId, state: "validating", result_code: "created" }];
    }
    if (text.includes("refuse_validated_mia_question")) {
      return [{ request_id: requestId, state: "refused", result_code: "refused", rendered_text: sentence }];
    }
    if (text.includes("read_mia_request")) {
      reads += 1;
      return [stored(reads === 1 ? "validating" : "refused", reads === 1 ? null : sentence)];
    }
    throw new Error(`unexpected database call: ${text}`);
  });
}

function installOutcomeDatabase(
  state: string,
  renderedText: string,
  previous?: { latest_question: string; latest_answer: string },
): void {
  replaceMiaDatabase(() => async (strings, ...values) => {
    const text = strings.join(" ");
    calls.push({ text, values: [...values] });
    if (text.includes("read_mia_evidence_context")) {
      return [{
        id: evidenceId,
        summary: harbor(),
        latest_question: previous?.latest_question ?? null,
        latest_answer: previous?.latest_answer ?? null,
        latest_exchange_at: previous ? new Date("2026-03-02T00:00:00.000Z") : null,
      }];
    }
    if (text.includes("authorize_experiment_dispatch")) {
      return [{ authorized: true, provider: "openai", model: "gpt-6-luna" }];
    }
    if (text.includes("read_mia_request")) {
      return [stored(state, renderedText)];
    }
    if (text.includes("record_mia_attempt_outcome")) {
      return [];
    }
    throw new Error(`unexpected database call: ${text}`);
  });
}

function stored(state: string, renderedText: string | null) {
  return {
    request_id: requestId,
    request_type: "evidence_question",
    state,
    rendered_text: renderedText,
    failure_category: null,
    created_at: new Date("2026-03-02T00:00:00.000Z"),
    completed_at: null,
  };
}

function recordCall(): { text: string; values: unknown[] } {
  const recorded = calls.find((call) => call.text.includes("record_mia_attempt_outcome"));
  assert.ok(recorded);
  return recorded;
}
