import { classifyQuestion, renderMiaAnswer } from "../src/server/mia/engine.ts";
import { assessMiaInput } from "../src/server/mia/provider.ts";
import { selectQuestionContext } from "../src/server/mia/selection.ts";

const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const rate = { kind: "exact", value: "0.2" };
const omitted = { kind: "omitted", reason: "not_exact" };
const summary = {
  calculationVersion: "campaign-descriptive-1",
  parserVersion: "monday-csv-1",
  currencySource: "column",
  period: { start: "2026-03-01", end: "2026-03-02" },
  impressions: "1500",
  clicks: "300",
  ctr: rate,
  currencies: [{ currency: "USD", spend: "20.00", cpc: omitted }],
  channels: [
    {
      name: "Search",
      impressions: "1000",
      clicks: "200",
      ctr: rate,
      currencies: [{ currency: "USD", spend: "12.00", cpc: { kind: "exact", value: "0.06" } }],
    },
    {
      name: "Social",
      impressions: "500",
      clicks: "100",
      ctr: rate,
      currencies: [{ currency: "USD", spend: "8.00", cpc: { kind: "exact", value: "0.08" } }],
    },
  ],
  campaigns: [
    {
      name: "Harbor",
      impressions: "1500",
      clicks: "300",
      ctr: rate,
      currencies: [{ currency: "USD", spend: "20.00", cpc: omitted }],
    },
  ],
};

const followUp = {
  question: "What is the spend for Harbor?",
  answer: "Spend for Harbor in USD was $20.00 USD.",
};

const questions = [
  "What is the spend for Harbor?",
  "What is the spend for Search?",
  "What is the revenue for the file?",
  "Which channel has more spend?",
  "Should we increase the budget?",
];

for (const question of questions) {
  const classified = classifyQuestion(question);
  const selected = selectQuestionContext(evidenceId, summary, question);
  const rendered = selected.status === "selected"
    ? renderMiaAnswer({
      evidenceId,
      summary,
      question,
      allowedReferences: selected.references,
      response: { facts: selected.references, comparisons: [] },
    })
    : null;
  const assessment = selected.status === "selected"
    ? assessMiaInput(selected.packet, selected.question, question.endsWith("Search?") ? followUp : null)
    : null;
  console.log(JSON.stringify({
    question,
    classified: classified?.code ?? null,
    selection: selected.status === "selected"
      ? {
        dimension: selected.references[0].dimension,
        value: selected.references[0].dimensionValue,
        metric: selected.references[0].metricId,
        unit: selected.references[0].unit,
      }
      : { code: selected.code, message: selected.message },
    sentence: rendered?.status === "answered" ? rendered.sentences : rendered?.refusals ?? null,
    ceiling: assessment
      ? { within: assessment.withinCeiling, body: assessment.body, framing: assessment.framingUncertainty }
      : null,
  }));
}
