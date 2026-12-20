import "server-only";
import type { EvidenceSummary } from "@/server/evidence/types";
import { buildQualityNotes } from "@/server/evidence/quality-notes";
import {
  authoritativeComparison,
  invalidEvidenceResponseMessage,
  renderMiaAnswer,
  resolveFact,
  type ComparisonResolution,
  type FactReference,
  type MiaMetricId,
  type MiaPanelDocument,
} from "./engine";
import { parseMoney, rateFromCounts, rateFromMoneyOverMoney } from "@/server/evidence/decimal";
import {
  summaryReadingShape,
  type SummaryRejectionCode,
} from "./summary-contract";

export const summaryCoverageMessage =
  "MIA could not use that response as evidence. The summary did not cover the saved channel evidence.";

export function composePerformanceSummary(input: {
  evidenceId: string;
  summary: EvidenceSummary;
  response?: unknown;
}): MiaPanelDocument | null {
  const assessed = assessPerformanceSummary(input);
  return assessed.ok ? assessed.document : null;
}

export function assessPerformanceSummary(input: {
  evidenceId: string;
  summary: EvidenceSummary;
  response?: unknown;
}): { ok: true; document: MiaPanelDocument; references: FactReference[] } | { ok: false; code: SummaryRejectionCode } {
  const shape = summaryReadingShape(input.response);
  if (!shape.ok) {
    return shape;
  }
  const readingCode = inspectReading(shape.reading, input.evidenceId, input.summary);
  if (readingCode) {
    return { ok: false, code: readingCode };
  }
  const facts = requiredFacts(input.summary, input.evidenceId);
  if (facts.length === 0 || facts.length > 16) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  const resolved = facts.map((reference) => resolveFact({
    evidenceId: input.evidenceId,
    summary: input.summary,
    reference,
  }));
  if (resolved.some((fact) => fact.status !== "available")) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  const observed = renderMiaAnswer({
    evidenceId: input.evidenceId,
    summary: input.summary,
    response: { facts, comparisons: [] },
  });
  if (observed.status !== "answered" || observed.sentences.length !== facts.length) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  const supportedComparisons = serverComparisons(input.evidenceId, input.summary);
  if (!supportedComparisons) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  if (!coversSavedEvidence(input.summary, input.evidenceId, facts, supportedComparisons)) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  const comparisonSentences = supportedComparisons.map((item) => item.sentence);
  const measured = measuredSentences(input.summary, supportedComparisons);
  const limits = limitSentences(input.summary);
  if (!limits) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  const reading = shape.reading;
  const narrative = [
    `Observed. ${observed.sentences.join(" ")}`,
    comparisonSentences.length + measured.length > 0
      ? `Comparison. ${[...comparisonSentences, ...measured].join(" ")}`
      : "",
    `Reading. ${reading}`,
    limits.length > 0 ? `Limits. ${limits.join(" ")}` : "",
  ].filter((part) => part.length > 0).join(" ");
  const grouped = new Map<MiaPanelDocument["panels"][number]["panelId"], { text: string; metrics: string[] }[]>();
  facts.forEach((reference, index) => {
    for (const panelId of panelsFor(reference)) {
      const list = grouped.get(panelId) ?? [];
      list.push({ text: observed.sentences[index] ?? "", metrics: [reference.metricId] });
      grouped.set(panelId, list);
    }
  });
  if (!grouped.has("performance_overview")) {
    grouped.set("performance_overview", [{ text: observed.sentences[0] ?? narrative, metrics: [facts[0]?.metricId ?? "spend"] }]);
  }
  const panels = [...grouped.entries()].map(([panelId, items]) => ({
    panelId,
    summary: panelId === "performance_overview" || panelId === "channel_performance" ? narrative : items.map((item) => item.text).join(" "),
    observations: items.map((item) => ({ text: item.text, metrics: item.metrics })),
    suggestedQuestions: suggestions(facts).slice(0, 3),
  }));
  return { ok: true, document: { contextVersion: "mia-panel-1", panels }, references: facts };
}

export function summaryRejectionMessage(code: SummaryRejectionCode): string {
  if (code === "missing_evidence_coverage") {
    return summaryCoverageMessage;
  }
  if (code === "unsupported_claim") {
    return "MIA could not use that response as evidence. The summary included a claim the saved file does not support.";
  }
  if (code === "contradictory_comparison") {
    return "MIA could not use that response as evidence. The summary disagreed with the saved comparison.";
  }
  return invalidEvidenceResponseMessage;
}

function coversSavedEvidence(
  summary: EvidenceSummary,
  evidenceId: string,
  facts: FactReference[],
  comparisons: ComparisonResolution[],
): boolean {
  const required = requiredFacts(summary, evidenceId);
  if (required.length === 0 || required.length > 16) {
    return false;
  }
  const covered = required.every((item) => facts.some((fact) => sameFact(fact, item)));
  if (!covered) {
    return false;
  }
  return requiredComparisons(summary).every((pair) => comparisons.some((item) =>
    item.status === "supported"
    && item.comparison.left.metricId === pair.metricId
    && item.comparison.right.metricId === pair.metricId
    && sameChannelPair(item.comparison.left.dimensionValue, item.comparison.right.dimensionValue, pair.left, pair.right)
  ));
}

function requiredFacts(summary: EvidenceSummary, evidenceId: string): FactReference[] {
  const period = { start: summary.period.start, end: summary.period.end };
  const currency = summary.currencies.length === 1 ? summary.currencies[0]?.currency : undefined;
  const required: FactReference[] = [];
  if (currency) {
    required.push(fact("spend", "file", "", currency, period, evidenceId));
  }
  required.push(fact("clicks", "file", "", "count", period, evidenceId));
  if (summary.conversions !== undefined) {
    required.push(fact("conversions", "file", "", "count", period, evidenceId));
  }
  const campaign = summary.campaigns.length === 1 ? summary.campaigns[0] : undefined;
  if (campaign && currency) {
    required.push(fact("spend", "campaign", campaign.name, currency, period, evidenceId));
  }
  for (const channel of summary.channels) {
    if (currency && channel.currencies.some((item) => item.currency === currency)) {
      required.push(fact("spend", "channel", channel.name, currency, period, evidenceId));
    }
    required.push(fact("clicks", "channel", channel.name, "count", period, evidenceId));
    if (channel.conversions !== undefined) {
      required.push(fact("conversions", "channel", channel.name, "count", period, evidenceId));
    }
  }
  return required;
}

function requiredComparisons(summary: EvidenceSummary): { metricId: MiaMetricId; left: string; right: string }[] {
  if (summary.channels.length !== 2) {
    return [];
  }
  const [left, right] = summary.channels;
  const pairs: { metricId: MiaMetricId; left: string; right: string }[] = [
    { metricId: "clicks", left: left.name, right: right.name },
  ];
  const currency = summary.currencies.length === 1 ? summary.currencies[0]?.currency : undefined;
  if (
    currency
    && left.currencies.some((item) => item.currency === currency)
    && right.currencies.some((item) => item.currency === currency)
  ) {
    pairs.unshift({ metricId: "spend", left: left.name, right: right.name });
  }
  if (left.conversions !== undefined && right.conversions !== undefined) {
    pairs.push({ metricId: "conversions", left: left.name, right: right.name });
  }
  return pairs;
}

function measuredSentences(
  summary: EvidenceSummary,
  comparisons: ComparisonResolution[],
): string[] {
  const fileCurrency = summary.currencies.length === 1 ? summary.currencies[0] : undefined;
  const fileSpend = fileCurrency ? parseMoney(fileCurrency.spend) : null;
  const sentences: string[] = [];
  for (const item of comparisons) {
    if (item.status !== "supported") {
      continue;
    }
    const { left, right } = item.comparison;
    if (left.dimension !== "channel" || right.dimension !== "channel" || !left.dimensionValue || !right.dimensionValue) {
      continue;
    }
    if (left.metricId === "spend" && right.metricId === "spend" && fileCurrency && fileSpend && left.unit === fileCurrency.currency) {
      for (const name of [left.dimensionValue, right.dimensionValue]) {
        const amount = channelSpend(summary, name, fileCurrency.currency);
        const rate = amount ? rateFromMoneyOverMoney(amount, fileSpend) : null;
        const percent = rate?.kind === "exact" ? exactPercent(rate.value) : null;
        if (percent) {
          sentences.push(`${name} spend is ${percent} percent of file spend.`);
        }
      }
    }
    if (
      (left.metricId === "clicks" || left.metricId === "conversions")
      && right.metricId === left.metricId
      && item.comparison.relation === "gt"
    ) {
      const numerator = countFor(summary, left.dimensionValue, left.metricId);
      const denominator = countFor(summary, right.dimensionValue, left.metricId);
      if (numerator !== null && denominator !== null && denominator > BigInt(0)) {
        const rate = rateFromCounts(numerator, denominator);
        if (rate.kind === "exact" && /^[1-9]\d*$/.test(rate.value) && rate.value !== "1") {
          sentences.push(`${left.dimensionValue} ${left.metricId} are ${rate.value} times ${right.dimensionValue} ${right.metricId}.`);
        }
      }
    }
  }
  return sentences;
}

function channelSpend(summary: EvidenceSummary, name: string, currency: string) {
  const amount = summary.channels.find((group) => group.name === name)?.currencies.find((item) => item.currency === currency)?.spend;
  return amount ? parseMoney(amount) : null;
}

function countFor(summary: EvidenceSummary, name: string, metric: "clicks" | "conversions"): bigint | null {
  const group = summary.channels.find((item) => item.name === name);
  const value = metric === "clicks" ? group?.clicks : group?.conversions;
  return value !== undefined && /^\d+$/.test(value) ? BigInt(value) : null;
}

function exactPercent(value: string): string | null {
  const parsed = parseMoney(value);
  if (!parsed) {
    return null;
  }
  const scaled = parsed.units * BigInt(100);
  const divisor = BigInt(10) ** BigInt(parsed.scale);
  if (scaled % divisor !== BigInt(0)) {
    return null;
  }
  return (scaled / divisor).toString();
}

function fact(
  metricId: MiaMetricId,
  dimension: FactReference["dimension"],
  dimensionValue: string,
  unit: string,
  period: FactReference["period"],
  evidenceId: string,
): FactReference {
  return { metricId, dimension, dimensionValue, period, unit, evidenceId: evidenceId.toLowerCase() };
}

function serverComparisons(
  evidenceId: string,
  summary: EvidenceSummary,
): Extract<ComparisonResolution, { status: "supported" }>[] | null {
  const period = { start: summary.period.start, end: summary.period.end };
  const currency = summary.currencies.length === 1 ? summary.currencies[0]?.currency : undefined;
  const resolved: Extract<ComparisonResolution, { status: "supported" }>[] = [];
  for (const pair of requiredComparisons(summary)) {
    const unit = pair.metricId === "spend" ? currency : "count";
    if (!unit) {
      return null;
    }
    const left = fact(pair.metricId, "channel", pair.left, unit, period, evidenceId);
    const right = fact(pair.metricId, "channel", pair.right, unit, period, evidenceId);
    const verified = authoritativeComparison({ evidenceId, summary, left, right });
    if (!verified) {
      return null;
    }
    resolved.push({
      status: "supported",
      comparison: { left, right, relation: verified.relation },
      sentence: verified.sentence,
    });
  }
  return resolved;
}

function sameFact(left: FactReference, right: FactReference): boolean {
  return left.metricId === right.metricId
    && left.dimension === right.dimension
    && (left.dimensionValue || undefined) === (right.dimensionValue || undefined)
    && left.unit === right.unit;
}

function sameChannelPair(left: string | undefined, right: string | undefined, first: string, second: string): boolean {
  return (left === first && right === second) || (left === second && right === first);
}

export function missesRequiredCoverage(input: {
  evidenceId: string;
  summary: EvidenceSummary;
  response?: unknown;
}): boolean {
  const assessed = assessPerformanceSummary(input);
  return !assessed.ok && assessed.code === "missing_evidence_coverage";
}

function inspectReading(reading: string, evidenceId: string, summary: EvidenceSummary): SummaryRejectionCode | null {
  const evidenceNames = [...summary.channels.map((group) => group.name), ...summary.campaigns.map((group) => group.name)]
    .filter((name) => name.length > 0);
  const withoutNames = evidenceNames
    .slice()
    .sort((left, right) => right.length - left.length)
    .reduce((text, name) => text.split(name).join(" "), reading);
  if (reading.trim() !== reading || /\d|[$€£%]/.test(withoutNames)) {
    return "unsupported_claim";
  }
  if (/\b(recommend|should|because|caused|cause|benchmark|forecast|predict|reallocate|optimise|optimize|efficient|efficiency|roi|roas|profitable|profit|underperform|superior|revenue)\b/i.test(reading)) {
    return "unsupported_claim";
  }
  const allowed = new Set([
    ...summary.channels.map((group) => group.name),
    ...summary.campaigns.map((group) => group.name),
    "The",
    "This",
    "That",
    "A",
    "An",
    "In",
    "On",
    "For",
    "Both",
    "Only",
    "Across",
    "Within",
    "During",
  ]);
  const named = reading.match(/\b[A-Z][A-Za-z0-9]*\b/g) ?? [];
  if (!named.every((word) => allowed.has(word))) {
    return "unsupported_claim";
  }
  if (evidenceNames.length > 0 && !evidenceNames.some((name) => reading.includes(name))) {
    return "unsupported_claim";
  }
  if (summary.channels.length !== 2 && /\bonly\b/i.test(reading)) {
    return null;
  }
  const claim = directionClaim(reading, evidenceNames);
  if (claim === "none") {
    return "unsupported_claim";
  }
  if (claim === "ambiguous") {
    return "contradictory_comparison";
  }
  if (claim.metric === "conversions") {
    const greater = summary.channels.find((group) => group.name === claim.greater);
    const lesser = summary.channels.find((group) => group.name === claim.lesser);
    if (summary.conversions === undefined || greater?.conversions === undefined || lesser?.conversions === undefined) {
      return "unsupported_claim";
    }
  }
  const period = { start: summary.period.start, end: summary.period.end };
  const currency = summary.currencies.length === 1 ? summary.currencies[0]?.currency : undefined;
  const unit = claim.metric === "spend" ? currency : "count";
  if (!unit) {
    return "contradictory_comparison";
  }
  const verified = authoritativeComparison({
    evidenceId,
    summary,
    left: fact(claim.metric, "channel", claim.greater, unit, period, evidenceId),
    right: fact(claim.metric, "channel", claim.lesser, unit, period, evidenceId),
  });
  if (!verified || verified.relation !== "gt") {
    return "contradictory_comparison";
  }
  return null;
}

function directionClaim(
  reading: string,
  names: string[],
): { greater: string; lesser: string; metric: "spend" | "clicks" | "conversions" } | "none" | "ambiguous" {
  const ordered = names
    .map((name) => ({ name, index: reading.indexOf(name) }))
    .filter((item) => item.index >= 0)
    .sort((left, right) => left.index - right.index);
  if (ordered.length < 2) {
    return "none";
  }
  const than = reading.search(/\bthan\b/i);
  const more = reading.search(/\b(more|larger|higher|greater)\b/i);
  const less = reading.search(/\b(less|smaller|lower|fewer)\b/i);
  if (than < 0 || (more < 0 && less < 0) || (more >= 0 && less >= 0)) {
    return "ambiguous";
  }
  const first = ordered[0]?.name;
  const second = ordered[1]?.name;
  if (!first || !second) {
    return "none";
  }
  const greater = more >= 0 && more < than ? first : second;
  const lesser = greater === first ? second : first;
  const metric = /\bconversions?\b/i.test(reading)
    ? "conversions"
    : /\bclicks?\b/i.test(reading)
      ? "clicks"
      : "spend";
  return { greater, lesser, metric };
}

function limitSentences(summary: EvidenceSummary): string[] | null {
  const notes = buildQualityNotes(summary);
  const absent = {
    conversions: notes.some((note) => note.code === "conversions_absent" && note.scope === "file"),
    revenue: notes.some((note) => note.code === "revenue_absent" && note.scope === "file"),
  };
  return (["conversions", "revenue"] as const).flatMap((item) => {
    if (!absent[item]) {
      return [];
    }
    const note = notes.find((entry) => entry.scope === "file" && entry.code === `${item}_absent`);
    return note ? [note.message] : [];
  });
}

function panelsFor(reference: FactReference): MiaPanelDocument["panels"][number]["panelId"][] {
  const panels: MiaPanelDocument["panels"][number]["panelId"][] = [];
  if (reference.dimension === "file") {
    panels.push("performance_overview");
  }
  if (reference.dimension === "channel") {
    panels.push("channel_performance");
  }
  if (reference.dimension === "campaign") {
    panels.push("campaign_performance");
  }
  if (reference.metricId === "impressions" || reference.metricId === "clicks" || reference.metricId === "conversions") {
    panels.push("conversion_funnel");
  }
  return panels;
}

function suggestions(facts: FactReference[]): string[] {
  const questions: string[] = [];
  for (const fact of facts) {
    if (fact.metricId !== "spend" || fact.dimension === "file") {
      continue;
    }
    const question = `What is the spend for ${fact.dimensionValue}?`;
    if (!questions.includes(question)) {
      questions.push(question);
    }
  }
  return questions;
}
