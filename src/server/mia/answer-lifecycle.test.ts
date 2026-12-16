import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { buildPerformancePanels, metricValues, questionStatus } from "@/components/evidence/performance-panels";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { CALCULATION_VERSION, PARSER_VERSION, type EvidenceSummary } from "@/server/evidence/types";
import { factualSubstance, type FactReference } from "./engine";
import {
  MIA_MAX_INPUT_TOKENS,
  MIA_MAX_OUTPUT_TOKENS,
  assessMiaInput,
  miaProviderClient,
  readProviderResponse,
  useMiaProviderClient,
  type ProviderResult,
} from "./provider";
import { selectQuestionContext } from "./selection";
import { dispatchValidatedRequest, openEvidenceQuestion, readMiaContext, replaceMiaDatabase, type MiaRequestRecord } from "./service";

const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const otherEvidenceId = "11111111-1111-4111-8111-111111111111";
const ownerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const otherOwnerId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const questions = [
  {
    text: "What is the total spend across all campaigns?",
    sentence: "Spend for the file in USD was $20.00 USD.",
    metricId: "spend",
    dimension: "file",
    value: "20.00",
  },
  {
    text: "What is the clicks for the file?",
    sentence: "Clicks for the file was 300.",
    metricId: "clicks",
    dimension: "file",
    value: "300",
  },
  {
    text: "What is the spend for Search?",
    sentence: "Spend for Search in USD was $12.00 USD.",
    metricId: "spend",
    dimension: "channel",
    value: "12.00",
  },
] as const;

afterEach(() => {
  useMiaProviderClient(null);
  replaceMiaDatabase();
});

describe("deterministic factual answer lifecycle", () => {
  it("answers spend, clicks, and Search spend from saved evidence without a provider network call", async () => {
    assert.equal(process.env.NODE_TEST_CONTEXT === undefined, false);
    assert.equal(miaProviderClient(), null);
    const summary = harborSummary();
    const panels = buildPerformancePanels(summary).panels;
    const shown = panels.flatMap((panel) => metricValues(panel)).join(" ");
    assert.equal(shown.includes("$20.00 USD"), true);
    assert.equal(shown.includes("$12.00 USD"), true);
    assert.equal(shown.includes("$8.00 USD"), true);
    assert.equal(shown.includes("1,500"), true);
    assert.equal(shown.includes("300"), true);
    assert.equal(shown.includes("20%"), true);
    assert.equal(summary.currencies.some((money) => money.revenue !== undefined && "revenue" in money && money.revenue !== null), false);

    const ledger = new Ledger(summary);
    let providerCalls = 0;
    useMiaProviderClient({
      async respond(input) {
        providerCalls += 1;
        assert.equal(input.body.includes("https://api.openai.com"), false);
        const request = JSON.parse(input.body) as { input?: string };
        const questionLine = request.input?.split("\n").find((line) => line.startsWith("question\t"));
        const question = questionLine?.slice("question\t".length) ?? "";
        const selected = selectQuestionContext(evidenceId, summary, question);
        if (selected.status !== "selected") {
          throw new Error("question was not selected");
        }
        return providerResult(selected.references[0]);
      },
    });
    replaceMiaDatabase(() => ledger.handle.bind(ledger));

    for (const question of questions) {
      const before = providerCalls;
      const saved = await answerQuestion(ledger, summary, question.text, `${question.metricId}-request`);
      assert.equal(providerCalls, before + 1);
      assert.equal(saved.state, "completed");
      assert.equal(saved.renderedText, question.sentence);
      const status = questionStatus({
        state: saved.state,
        renderedText: saved.renderedText,
        failureCategory: saved.failureCategory,
      });
      assert.equal(status.tone, "completed");
      assert.equal(status.message, question.sentence);
      assert.equal(status.message.includes(question.value), true);

      const stored = ledger.request(`${question.metricId}-request`);
      assert.equal(stored.state, "completed");
      assert.ok(Array.isArray(stored.references));
      assert.equal(typeof stored.references, "object");
      assert.equal(JSON.stringify(stored.references).startsWith("["), true);
      assert.equal(stored.references[0]?.metricId, question.metricId);
      assert.equal(stored.references[0]?.dimension, question.dimension);
      assert.equal(stored.references[0]?.evidenceId, evidenceId);
      assert.equal(stored.ownerId, ownerId);
      assert.equal(stored.evidenceId, evidenceId);

      const firstRead = await readMiaContext(ownerId, evidenceId);
      const secondRead = await readMiaContext(ownerId, evidenceId);
      assert.equal(firstRead?.exchange.answer, question.sentence);
      assert.equal(secondRead?.exchange.answer, question.sentence);
      assert.equal(secondRead?.exchange.question, question.text);
      assert.equal(providerCalls, before + 1);
    }
  });

  it("builds one selected reference and rejects an empty fact list on the same parser", () => {
    const summary = harborSummary();
    for (const question of questions) {
      const selected = selectQuestionContext(evidenceId, summary, question.text);
      assert.equal(selected.status, "selected");
      if (selected.status !== "selected") {
        return;
      }
      assert.equal(selected.question, question.text);
      assert.equal(selected.references.length, 1);
      assert.equal(selected.references[0]?.metricId, question.metricId);
      assert.equal(selected.references[0]?.evidenceId, evidenceId);
      assert.equal(selected.packet.evidenceId, evidenceId);
      assert.equal(selected.packet.period.start, "2026-03-01");
      assert.equal(selected.packet.period.end, "2026-03-02");
      const assessment = assessMiaInput(selected.packet, selected.question, null);
      assert.equal(assessment.withinCeiling, true);
      assert.ok(assessment.body <= MIA_MAX_INPUT_TOKENS);
      const input = JSON.parse(assessment.request).input as string;
      assert.equal(input.includes(evidenceId), true);
      assert.equal(input.includes("2026-03-01"), true);
      assert.equal(input.includes("20.00"), false);
      assert.equal(input.includes("12.00"), false);
      assert.equal(input.includes("300"), false);
      assert.equal(input.includes("1,500"), false);
      assert.equal(input.includes("c:USD"), false);
      const parsed = readProviderResponse(providerPayload(selected.references[0]));
      assert.equal(parsed?.disposition, "completed");
      assert.equal(factualSubstance(parsed?.output), "ready");
      const empty = readProviderResponse(providerPayloadText("{\"facts\":[],\"comparisons\":[]}"));
      assert.equal(empty?.disposition, "invalid");
      assert.equal(factualSubstance({ facts: [], comparisons: [] }), "invalid");
    }
    assert.equal(MIA_MAX_OUTPUT_TOKENS, 500);
  });

  it("keeps a validated exchange when a later response is empty, malformed, or refused", async () => {
    const summary = harborSummary();
    const ledger = new Ledger(summary);
    useMiaProviderClient({
      async respond() {
        const selected = selectQuestionContext(evidenceId, summary, questions[0].text);
        if (selected.status !== "selected") {
          throw new Error("spend was not selected");
        }
        return providerResult(selected.references[0]);
      },
    });
    replaceMiaDatabase(() => ledger.handle.bind(ledger));
    await answerQuestion(ledger, summary, questions[0].text, "spend-request");

    useMiaProviderClient({
      async respond() {
        return providerResultFrom(providerPayloadText("{\"facts\":[],\"comparisons\":[]}"));
      },
    });
    const rejected = await answerQuestion(ledger, summary, questions[1].text, "clicks-request");
    assert.equal(rejected.state, "refused");
    assert.equal(rejected.renderedText, "That response could not be checked against the saved evidence.");
    const context = await readMiaContext(ownerId, evidenceId);
    assert.equal(context?.exchange.question, questions[0].text);
    assert.equal(context?.exchange.answer, questions[0].sentence);
    assert.equal(ledger.request("clicks-request").references, null);

    const foreign = { ...ledger.request("spend-request").references?.[0], evidenceId: otherEvidenceId } as FactReference;
    useMiaProviderClient({
      async respond() {
        return providerResult(foreign);
      },
    });
    const mismatched = await answerQuestion(ledger, summary, questions[0].text, "foreign-request");
    assert.equal(mismatched.state, "refused");
    assert.equal(mismatched.renderedText?.includes("20.00"), false);
    const afterForeign = await readMiaContext(ownerId, evidenceId);
    assert.equal(afterForeign?.exchange.answer, questions[0].sentence);
  });

  it("does not send a refusal sentence or another owner's exchange as follow-up context", async () => {
    const summary = harborSummary();
    const ledger = new Ledger(summary);
    ledger.exchange = {
      question: "Should we increase the budget?",
      answer: "MIA cannot recommend a campaign or budget change from this evidence.",
      exchangedAt: "2026-03-03T00:00:00.000Z",
    };
    let captured = "";
    useMiaProviderClient({
      async respond(input) {
        captured = JSON.parse(input.body).input as string;
        const selected = selectQuestionContext(evidenceId, summary, questions[1].text);
        if (selected.status !== "selected") {
          throw new Error("clicks was not selected");
        }
        return providerResult(selected.references[0]);
      },
    });
    replaceMiaDatabase(() => ledger.handle.bind(ledger));
    await answerQuestion(ledger, summary, questions[1].text, "clicks-request");
    assert.equal(captured.includes("previous_question"), false);
    assert.equal(captured.includes("increase the budget"), false);

    ledger.exchange = {
      question: questions[0].text,
      answer: questions[0].sentence,
      exchangedAt: "2026-03-03T00:00:00.000Z",
    };
    await answerQuestion(ledger, summary, questions[2].text, "search-request");
    assert.match(captured, /previous_question\tWhat is the total spend across all campaigns\?/);
    assert.match(captured, /previous_answer\tSpend for the file in USD was \$20\.00 USD\./);
    assert.equal(captured.includes(otherOwnerId), false);
  });

  it("refuses revenue and a budget recommendation without calling the provider", async () => {
    let calls = 0;
    useMiaProviderClient({
      async respond() {
        calls += 1;
        throw new Error("provider was called");
      },
    });
    const summary = harborSummary();
    const ledger = new Ledger(summary);
    replaceMiaDatabase(() => ledger.handle.bind(ledger));
    const revenue = await answerQuestion(ledger, summary, "What is the revenue for the file?", "revenue-request");
    assert.equal(revenue.state, "refused");
    assert.equal(revenue.renderedText, "That metric was not included in the saved evidence.");
    assert.equal(calls, 0);
    assert.equal(ledger.records, 0);

    const budget = await openEvidenceQuestion(
      ownerId,
      {
        id: evidenceId,
        parserVersion: PARSER_VERSION,
        calculationVersion: CALCULATION_VERSION,
        summary,
      },
      "Should we increase the budget?",
      "44444444-4444-4444-8444-444444444444",
    );
    assert.equal(budget.state, "refused");
    assert.equal(budget.renderedText, "MIA cannot recommend a campaign or budget change from this evidence.");
    assert.equal(calls, 0);
    assert.equal(ledger.records, 0);
  });
});

class Ledger {
  records = 0;
  exchange: { question: string | null; answer: string | null; exchangedAt: string | null } = {
    question: null,
    answer: null,
    exchangedAt: null,
  };
  private selectionRefusal: { requestId: string; renderedText: string } | null = null;
  private recommendationReads = 0;
  private readonly rows = new Map<string, {
    ownerId: string;
    evidenceId: string;
    state: string;
    renderedText: string | null;
    failureCategory: string | null;
    references: FactReference[] | null;
  }>();

  private readonly summary: EvidenceSummary;

  constructor(summary: EvidenceSummary) {
    this.summary = summary;
  }

  request(id: string) {
    const row = this.rows.get(id);
    assert.ok(row);
    return row;
  }

  async handle(strings: TemplateStringsArray, ...values: readonly unknown[]): Promise<unknown[]> {
    const text = strings.join(" ");
    if (text.includes("open_mia_request")) {
      return [{ request_id: "33333333-3333-4333-8333-333333333333", state: "validating", result_code: "created" }];
    }
    if (text.includes("refuse_validated_mia_question")) {
      return [{
        request_id: "33333333-3333-4333-8333-333333333333",
        state: "refused",
        result_code: "refused",
        rendered_text: "MIA cannot recommend a campaign or budget change from this evidence.",
      }];
    }
    if (text.includes("read_mia_evidence_context")) {
      return [{
        id: evidenceId,
        summary: this.summary,
        latest_question: this.exchange.question,
        latest_answer: this.exchange.answer,
        latest_exchange_at: this.exchange.exchangedAt,
      }];
    }
    if (text.includes("authorize_experiment_dispatch")) {
      return [{ authorized: true, provider: "openai", model: "gpt-6-luna" }];
    }
    if (text.includes("refuse_mia_selection")) {
      this.selectionRefusal = {
        requestId: String(values[1]),
        renderedText: "That metric was not included in the saved evidence.",
      };
      return [{
        request_id: values[1],
        state: "refused",
        result_code: "refused",
        rendered_text: this.selectionRefusal.renderedText,
      }];
    }
    if (text.includes("record_mia_attempt_outcome")) {
      this.records += 1;
      const requestId = String(values[0]);
      const outcome = String(values[2]);
      const renderedText = typeof values[10] === "string" ? values[10] : null;
      const references = Array.isArray(values[11]) ? values[11] as FactReference[] : null;
      this.rows.set(requestId, {
        ownerId,
        evidenceId,
        state: outcome,
        renderedText,
        failureCategory: typeof values[12] === "string" ? values[12] : null,
        references,
      });
      if (typeof values[13] === "string" && typeof values[14] === "string") {
        this.exchange = {
          question: values[13],
          answer: values[14],
          exchangedAt: "2026-03-03T00:00:00.000Z",
        };
      }
      return [];
    }
    if (text.includes("read_mia_request")) {
      const requestId = String(values[1]);
      if (text.includes("33333333-3333-4333-8333-333333333333") || requestId === "33333333-3333-4333-8333-333333333333") {
        this.recommendationReads += 1;
        const sentence = "MIA cannot recommend a campaign or budget change from this evidence.";
        return [{
          request_id: requestId,
          request_type: "evidence_question",
          state: this.recommendationReads === 1 ? "validating" : "refused",
          rendered_text: this.recommendationReads === 1 ? null : sentence,
          failure_category: null,
          created_at: new Date("2026-03-03T00:00:00.000Z"),
          completed_at: null,
        }];
      }
      if (this.selectionRefusal?.requestId === requestId && !this.rows.has(requestId)) {
        return [{
          request_id: requestId,
          request_type: "evidence_question",
          state: "refused",
          rendered_text: this.selectionRefusal.renderedText,
          failure_category: null,
          created_at: new Date("2026-03-03T00:00:00.000Z"),
          completed_at: new Date("2026-03-03T00:00:01.000Z"),
        }];
      }
      const row = this.rows.get(requestId);
      return [{
        request_id: requestId,
        request_type: "evidence_question",
        state: row?.state ?? "validating",
        rendered_text: row?.renderedText ?? null,
        failure_category: row?.failureCategory ?? null,
        created_at: new Date("2026-03-03T00:00:00.000Z"),
        completed_at: row ? new Date("2026-03-03T00:00:01.000Z") : null,
      }];
    }
    throw new Error(`unexpected database call: ${text}`);
  }
}

async function answerQuestion(ledger: Ledger, summary: EvidenceSummary, question: string, requestId: string) {
  const request = openRequest(requestId);
  ledger.handle satisfies Ledger["handle"];
  return dispatchValidatedRequest(ownerId, {
    id: evidenceId,
    parserVersion: PARSER_VERSION,
    calculationVersion: CALCULATION_VERSION,
    summary,
  }, request, question);
}

function openRequest(requestId: string): MiaRequestRecord {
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

function providerResult(reference: FactReference): ProviderResult {
  return providerResultFrom(providerPayload(reference));
}

function providerResultFrom(payload: unknown): ProviderResult {
  const parsed = readProviderResponse(payload);
  if (!parsed) {
    throw new Error("fixture did not parse");
  }
  return {
    disposition: parsed.disposition,
    output: parsed.output,
    usage: parsed.usage,
    latencyMs: 2,
    transport: {
      outcome: "accepted",
      httpResponseReceived: true,
      httpStatus: 200,
      providerRequestId: "fixture_local_1",
    },
  };
}

function providerPayload(reference: FactReference) {
  return providerPayloadText(JSON.stringify({
    facts: [{ ...reference, value: "999.00" }],
    comparisons: [],
  }));
}

function providerPayloadText(text: string) {
  return {
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text }] }],
    usage: {
      input_tokens: 30,
      output_tokens: 40,
      input_tokens_details: { cached_tokens: 0 },
      total_tokens: 70,
    },
  };
}

function harborSummary(): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-03-01,Harbor,Search,12.00,1000,200,USD",
    "2026-03-02,Harbor,Social,8.00,500,100,USD",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  const summary = calculateEvidence(parsed);
  assert.equal(summary.currencies[0]?.spend, "20.00");
  assert.equal(summary.currencies[0]?.currency, "USD");
  assert.equal(summary.clicks, "300");
  assert.equal(summary.impressions, "1500");
  assert.equal(summary.ctr.kind, "exact");
  if (summary.ctr.kind === "exact") {
    assert.equal(summary.ctr.value, "0.2");
  }
  assert.equal(summary.channels.find((channel) => channel.name === "Search")?.currencies[0]?.spend, "12.00");
  assert.equal(summary.channels.find((channel) => channel.name === "Social")?.currencies[0]?.spend, "8.00");
  assert.equal(summary.currencies[0]?.cpc.kind, "omitted");
  return summary;
}
