import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { CALCULATION_VERSION, PARSER_VERSION, type EvidenceSummary } from "@/server/evidence/types";
import { authoritativeComparison, classifyQuestion, composeQuestionAnswer, factualSubstance, renderMiaAnswer } from "./engine";
import { selectQuestionContext } from "./selection";
import { MIA_MODEL, miaModelRequest, useMiaProviderClient } from "./provider";
import { dispatchValidatedRequest, replaceMiaDatabase, type MiaRequestRecord } from "./service";

const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const otherEvidenceId = "11111111-1111-4111-8111-111111111111";
const ownerId = "3adf254b-abf2-4ec6-a5da-2dd512d6d19c";
const calls: { text: string; values: unknown[] }[] = [];

afterEach(() => {
  calls.length = 0;
  useMiaProviderClient(null);
  replaceMiaDatabase();
});

describe("Ask MIA core acceptance", () => {
  it("answers spend, clicks, and a channel from the saved evidence", () => {
    const summary = harbor();
    const spend = selectQuestionContext(evidenceId, summary, "What is the spend for Harbor?");
    assert.equal(spend.status, "selected");
    if (spend.status === "selected") {
      const answer = renderMiaAnswer({
        evidenceId,
        summary,
        response: { facts: [{ ...spend.references[0], amount: "999999" }], comparisons: [] },
      });
      assert.equal(answer.sentences[0], "Spend for Harbor in USD was $20.00 USD.");
      assert.equal(JSON.stringify(answer).includes("999999"), false);
    }
    const clicks = selectQuestionContext(evidenceId, summary, "What is the clicks for the file?");
    assert.equal(clicks.status, "selected");
    if (clicks.status === "selected") {
      const answer = renderMiaAnswer({
        evidenceId,
        summary,
        response: { facts: [clicks.references[0]], comparisons: [] },
      });
      assert.equal(answer.sentences[0], "Clicks for the file was 300.");
    }
    const channel = selectQuestionContext(evidenceId, summary, "What is the spend for Search?");
    assert.equal(channel.status, "selected");
    if (channel.status === "selected") {
      const answer = renderMiaAnswer({
        evidenceId,
        summary,
        response: { facts: [channel.references[0]], comparisons: [] },
      });
      assert.equal(answer.sentences[0], "Spend for Search in USD was $12.00 USD.");
      assert.equal(answer.sentences[0]?.includes("$12"), true);
      assert.equal(answer.sentences[0]?.includes("$12.0 "), false);
    }
  });

  it("distinguishes missing revenue, missing conversions, and a recorded zero", () => {
    const summary = harbor();
    const revenue = selectQuestionContext(evidenceId, summary, "What is the revenue for the file?");
    const conversions = selectQuestionContext(evidenceId, summary, "What is the conversions for the file?");
    assert.equal(revenue.status, "refused");
    assert.equal(conversions.status, "refused");
    if (revenue.status === "refused" && conversions.status === "refused") {
      assert.equal(revenue.code, "missing_source");
      assert.equal(conversions.code, "missing_source");
      assert.equal(revenue.message, "That metric was not included in the saved evidence.");
    }
    summary.clicks = "0";
    const zero = selectQuestionContext(evidenceId, summary, "What is the clicks for the file?");
    assert.equal(zero.status, "selected");
    if (zero.status === "selected") {
      const answer = renderMiaAnswer({
        evidenceId,
        summary,
        response: { facts: [zero.references[0]], comparisons: [] },
      });
      assert.equal(answer.sentences[0], "Clicks for the file was 0.");
    }
  });

  it("refuses a recommendation locally and does not treat a previous answer as the measurement", () => {
    assert.equal(classifyQuestion("Should we increase the budget?")?.code, "recommendation");
    const summary = harbor();
    const selected = selectQuestionContext(evidenceId, summary, "What is the clicks for the file?");
    assert.equal(selected.status, "selected");
    const packet = selected.status === "selected" ? selected.packet : null;
    const body = miaModelRequest(packet ?? selectedPacket(summary), "What is the clicks for the file?", {
      question: "What is the spend for Display?",
      answer: "Clicks for Display were 999999.",
    });
    const input = JSON.parse(body ?? "{}").input as string;
    assert.match(input, /previous_answer\tClicks for Display were 999999\./);
    assert.equal(input.includes("previous_question\tWhat is the spend for Social?"), false);
    if (selected.status === "selected") {
      const answer = renderMiaAnswer({
        evidenceId,
        summary,
        question: "What is the clicks for the file?",
        response: { facts: [{ ...selected.references[0], amount: "999999" }], comparisons: [] },
      });
      assert.equal(answer.sentences[0], "Clicks for the file was 300.");
    }
  });

  it("treats equal click-through rates as equal and a different file as a different result", () => {
    const summary = harbor();
    const selected = selectQuestionContext(evidenceId, summary, "Which channel has the higher click-through rate?");
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    assert.deepEqual(selected.references.map((fact) => fact.metricId), ["ctr", "ctr"]);
    assert.deepEqual(selected.references.map((fact) => fact.dimensionValue), ["Search", "Social"]);
    const compared = authoritativeComparison({
      evidenceId,
      summary,
      left: selected.references[0],
      right: selected.references[1],
    });
    assert.equal(compared?.relation, "eq");
    const answer = renderMiaAnswer({
      evidenceId,
      summary,
      response: {
        facts: selected.references,
        comparisons: [{ left: selected.references[0], right: selected.references[1], relation: "gt" }],
      },
      allowedReferences: selected.references,
    });
    const composed = composeQuestionAnswer({
      answer,
      compared,
      metricId: "ctr",
      requireComparison: true,
    });
    assert.equal(composed.completed, true);
    assert.match(composed.rendered ?? "", /equal to/);
    assert.match(composed.rendered ?? "", /Neither channel has the higher click-through rate/);
    assert.match(composed.rendered ?? "", /20%/);
    assert.equal((composed.rendered ?? "").includes("recommend"), false);
    assert.equal(selectQuestionContext(evidenceId, summary, "What is the conversions for the file?").status, "refused");
    assert.equal(selectQuestionContext(evidenceId, summary, "What is the revenue for the file?").status, "refused");

    const parsed = parseCampaignCsv(new TextEncoder().encode([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2026-04-01,North,Search,10.00,1000,200,USD",
      "2026-04-02,North,Social,4.00,500,40,USD",
    ].join("\n")));
    if (!parsed.ok) {
      throw new Error(parsed.code);
    }
    const other = calculateEvidence(parsed);
    const uneven = selectQuestionContext(otherEvidenceId, other, "Which channel has the higher click-through rate?");
    assert.equal(uneven.status, "selected");
    if (uneven.status !== "selected") {
      return;
    }
    const unevenCompared = authoritativeComparison({
      evidenceId: otherEvidenceId,
      summary: other,
      left: uneven.references[0],
      right: uneven.references[1],
    });
    assert.equal(unevenCompared?.relation, "gt");
    assert.match(unevenCompared?.sentence ?? "", /Search/);
    assert.match(unevenCompared?.sentence ?? "", /20%/);
    assert.match(unevenCompared?.sentence ?? "", /8%/);
  });

  it("answers which channel has more clicks from the saved evidence", () => {
    const summary = harbor();
    const selected = selectQuestionContext(evidenceId, summary, "Which platform is delivering more clicks?");
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    assert.equal(selected.references.length, 2);
    assert.deepEqual(selected.references.map((fact) => fact.metricId), ["clicks", "clicks"]);
    const answer = renderMiaAnswer({
      evidenceId,
      summary,
      response: {
        facts: selected.references,
        comparisons: [{ left: selected.references[1], right: selected.references[0], relation: "gt" }],
      },
      allowedReferences: selected.references,
    });
    assert.equal(answer.refusals.some((item) => item.code === "false_comparison"), true);
    const supported = authoritativeComparison({
      evidenceId,
      summary,
      left: selected.references[0],
      right: selected.references[1],
    });
    assert.equal(supported?.relation, "gt");
    assert.match(supported?.sentence ?? "", /Clicks for Search is greater than Clicks for Social/);
    assert.match(supported?.sentence ?? "", /200 compared with 100/);
    const recommendation = selectQuestionContext(evidenceId, summary, "Which platform should we increase?");
    assert.equal(recommendation.status, "refused");
    for (const question of [
      "Which platform is delivering better conversions?",
      "What is the revenue for the file?",
      "What is the cost per conversion for Search?",
      "What is the revenue per spend for the file?",
    ]) {
      const refused = selectQuestionContext(evidenceId, summary, question);
      assert.equal(refused.status, "refused", question);
    }
    const oneChannel = harbor();
    oneChannel.channels = oneChannel.channels.slice(0, 1);
    const missingChannel = selectQuestionContext(evidenceId, oneChannel, "Which platform is delivering more clicks?");
    assert.equal(missingChannel.status, "refused");
  });

  it("rejects malformed output, empty facts, and a reference for another evidence record", () => {
    const summary = harbor();
    assert.equal(factualSubstance({ facts: [], comparisons: [] }), "invalid");
    assert.equal(factualSubstance({ facts: "not-a-list", comparisons: [] }), "invalid");
    const selected = selectQuestionContext(evidenceId, summary, "What is the spend for Search?");
    assert.equal(selected.status, "selected");
    if (selected.status === "selected") {
      const foreign = renderMiaAnswer({
        evidenceId,
        summary,
        response: {
          facts: [{ ...selected.references[0], evidenceId: otherEvidenceId }],
          comparisons: [],
        },
      });
      assert.equal(foreign.status, "refused");
      assert.equal(JSON.stringify(foreign).includes("$12.00"), false);
    }
  });

  it("keeps a provider failure and a refused question from replacing a saved exchange", async () => {
    installDatabase();
    useMiaProviderClient({
      respond: async () => {
        throw new Error("socket closed");
      },
    });
    const failed = await dispatchValidatedRequest(ownerId, identity(harbor()), questionRequest("44444444-4444-4444-8444-444444444444"), "What is the clicks for the file?");
    assert.equal(failed.state, "failed");
    assert.equal(failed.renderedText, null);
    const recorded = calls.filter((call) => call.text.includes("record_mia_attempt_outcome"));
    assert.equal(recorded[0]?.values[2], "failed");
    assert.equal(recorded[0]?.values[13], null);
    assert.equal(recorded[0]?.values[14], null);

    calls.length = 0;
    const refused = await dispatchValidatedRequest(
      ownerId,
      identity(harbor()),
      questionRequest("55555555-5555-4555-8555-555555555555"),
      "Should we increase the budget?",
    );
    assert.equal(refused.state, "refused");
    assert.match(refused.renderedText ?? "", /cannot answer that question|recommendation|budget/i);
    const refusalRecord = calls.find((call) => call.text.includes("record_mia_attempt_outcome") || call.text.includes("persist"));
    assert.equal(JSON.stringify(refusalRecord?.values ?? calls.flatMap((call) => call.values)).includes("What is the clicks for the file?"), false);
  });

  it("renders the clicks comparison without an efficiency claim and drops an incomplete response", async () => {
    const summary = harbor();
    const selected = selectQuestionContext(evidenceId, summary, "Which platform is delivering more clicks?");
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    installDatabase();
    useMiaProviderClient({
      respond: async () => ({
        disposition: "completed",
        output: { facts: selected.references, comparisons: [] },
        usage: { inputTokens: 20, cachedInputTokens: 0, outputTokens: 12, otherBillableTokens: null },
        latencyMs: 8,
      }),
    });
    await dispatchValidatedRequest(
      ownerId,
      identity(summary),
      questionRequest("66666666-6666-4666-8666-666666666666"),
      "Which platform is delivering more clicks?",
    );
    const recorded = calls.find((call) => call.text.includes("record_mia_attempt_outcome"));
    assert.equal(recorded?.values[2], "completed");
    const rendered = String(recorded?.values[10]);
    assert.match(rendered, /200/);
    assert.match(rendered, /100/);
    assert.match(rendered, /only about clicks/);
    assert.equal(/efficient|roi|profit/i.test(rendered), false);
    assert.equal(rendered.includes(evidenceId), false);

    calls.length = 0;
    useMiaProviderClient({
      respond: async () => ({
        disposition: "incomplete",
        output: null,
        usage: { inputTokens: 20, cachedInputTokens: 0, outputTokens: 500, otherBillableTokens: null },
        latencyMs: 8,
      }),
    });
    await dispatchValidatedRequest(
      ownerId,
      identity(summary),
      questionRequest("77777777-7777-4777-8777-777777777777"),
      "Which platform is delivering more clicks?",
    );
    const failedRecord = calls.find((call) => call.text.includes("record_mia_attempt_outcome"));
    assert.equal(failedRecord?.values[2], "failed");
    assert.equal(failedRecord?.values[10], null);
  });

  it("records two question dispatches separately", async () => {
    const seen: string[] = [];
    replaceMiaDatabase(() => async (strings, ...values) => {
      const text = strings.join(" ");
      calls.push({ text, values: [...values] });
      if (text.includes("authorize_experiment_dispatch")) {
        return [{ authorized: true, provider: "openai", model: MIA_MODEL }];
      }
      if (text.includes("record_mia_attempt_outcome")) {
        seen.push(String(values[0]));
        return [];
      }
      if (text.includes("read_mia_request")) {
        return [{
          request_id: values[1],
          request_type: "evidence_question",
          state: "completed",
          rendered_text: "stored",
          failure_category: null,
          created_at: new Date("2026-03-02T00:00:00.000Z"),
          completed_at: null,
        }];
      }
      return [];
    });
    useMiaProviderClient({
      respond: async () => ({
        disposition: "completed",
        output: { facts: [], comparisons: [] },
        usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 4, otherBillableTokens: null },
        latencyMs: 5,
      }),
    });
    const first = "44444444-4444-4444-8444-444444444444";
    const second = "55555555-5555-4555-8555-555555555555";
    await Promise.all([
      dispatchValidatedRequest(ownerId, identity(harbor()), questionRequest(first), "What is the clicks for the file?"),
      dispatchValidatedRequest(ownerId, identity(harbor()), questionRequest(second), "What is the spend for Search?"),
    ]);
    assert.deepEqual(seen.sort(), [first, second].sort());
  });
});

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

function selectedPacket(summary: EvidenceSummary) {
  const selected = selectQuestionContext(evidenceId, summary, "What is the clicks for the file?");
  if (selected.status !== "selected") {
    throw new Error(selected.code);
  }
  return selected.packet;
}

function identity(summary: EvidenceSummary) {
  return {
    id: evidenceId,
    parserVersion: PARSER_VERSION,
    calculationVersion: CALCULATION_VERSION,
    summary,
  };
}

function questionRequest(requestId: string): MiaRequestRecord {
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

function installDatabase() {
  replaceMiaDatabase(() => async (strings, ...values) => {
    const text = strings.join(" ");
    calls.push({ text, values: [...values] });
    if (text.includes("refuse_mia_selection")) {
      return [{
        request_id: values[1],
        state: "refused",
        result_code: "refused",
        rendered_text: "MIA cannot answer that question from this evidence.",
      }];
    }
    if (text.includes("authorize_experiment_dispatch")) {
      return [{ authorized: true, provider: "openai", model: MIA_MODEL }];
    }
    if (text.includes("read_mia_request")) {
      const failed = values[1] === "44444444-4444-4444-8444-444444444444";
      return [{
        request_id: values[1],
        request_type: "evidence_question",
        state: failed ? "failed" : "refused",
        rendered_text: failed ? null : "MIA cannot recommend a budget from this evidence.",
        failure_category: failed ? "provider_error" : null,
        created_at: new Date("2026-03-02T00:00:00.000Z"),
        completed_at: null,
      }];
    }
    return [];
  });
}
