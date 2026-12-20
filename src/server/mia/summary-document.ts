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
  summarySelectionShape,
  type SummaryMetricId,
  type SummaryRejectionCode,
  type SummarySelection,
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
  const shape = summarySelectionShape(input.response);
  if (!shape.ok) {
    return shape;
  }
  const selectionCode = inspectSelection(shape.selection, input.evidenceId, input.summary);
  if (selectionCode) {
    return { ok: false, code: selectionCode };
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
  const focus = selectedFocus(shape.selection, input.evidenceId, input.summary);
  if (!focus) {
    return { ok: false, code: "unsupported_claim" };
  }
  const references = mergeReferences(facts, focus.references);
  const rendered = renderMiaAnswer({
    evidenceId: input.evidenceId,
    summary: input.summary,
    response: { facts: references, comparisons: [] },
  });
  if (rendered.status !== "answered" || rendered.sentences.length !== references.length) {
    return { ok: false, code: "unsupported_claim" };
  }
  const comparisonSentences = supportedComparisons.map((item) => item.sentence);
  const measured = measuredSentences(input.summary, supportedComparisons);
  const limits = limitSentences(input.summary);
  if (!limits) {
    return { ok: false, code: "missing_evidence_coverage" };
  }
  const narrative = [
    `Observed. ${observed.sentences.join(" ")}`,
    comparisonSentences.length + measured.length > 0
      ? `Comparison. ${[...comparisonSentences, ...measured].join(" ")}`
      : "",
    `Focus. ${focus.sentences.join(" ")}`,
    limits.length > 0 ? `Limits. ${limits.join(" ")}` : "",
  ].filter((part) => part.length > 0).join(" ");
  const grouped = new Map<MiaPanelDocument["panels"][number]["panelId"], { text: string; metrics: string[] }[]>();
  references.forEach((reference, index) => {
    for (const panelId of panelsFor(reference)) {
      const list = grouped.get(panelId) ?? [];
      list.push({ text: rendered.sentences[index] ?? "", metrics: [reference.metricId] });
      grouped.set(panelId, list);
    }
  });
  if (!grouped.has("performance_overview")) {
    grouped.set("performance_overview", [{ text: rendered.sentences[0] ?? narrative, metrics: [references[0]?.metricId ?? "spend"] }]);
  }
  const panels = [...grouped.entries()].map(([panelId, items]) => ({
    panelId,
    summary: panelId === "performance_overview" || panelId === "channel_performance" ? narrative : items.map((item) => item.text).join(" "),
    observations: items.map((item) => ({ text: item.text, metrics: item.metrics })),
    suggestedQuestions: suggestions(references).slice(0, 3),
  }));
  return { ok: true, document: { contextVersion: "mia-panel-1", panels }, references };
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

function inspectSelection(
  selection: SummarySelection,
  evidenceId: string,
  summary: EvidenceSummary,
): SummaryRejectionCode | null {
  const references = selectionReferences(selection, summary, evidenceId);
  if (!references || references.length === 0) {
    return "unsupported_claim";
  }
  if (selection.metricId === "spend" && summary.currencies.length !== 1) {
    return "unsupported_claim";
  }
  const resolved = references.map((reference) => resolveFact({ evidenceId, summary, reference }));
  if (resolved.some((item) => item.status !== "available")) {
    return "unsupported_claim";
  }
  if (selection.dimension !== "file" && references.length >= 2 && !rankReferences(evidenceId, summary, references)) {
    return "unsupported_claim";
  }
  return null;
}

function selectedFocus(
  selection: SummarySelection,
  evidenceId: string,
  summary: EvidenceSummary,
): { references: FactReference[]; sentences: string[] } | null {
  const references = selectionReferences(selection, summary, evidenceId);
  if (!references || references.length === 0) {
    return null;
  }
  const observed = renderMiaAnswer({
    evidenceId,
    summary,
    response: { facts: references, comparisons: [] },
  });
  if (observed.status !== "answered" || observed.sentences.length !== references.length) {
    return null;
  }
  const sentences = [...observed.sentences];
  if (selection.dimension === "file" || references.length === 1) {
    if (references.length === 1 && selection.dimension !== "file") {
      sentences.push(`${scopeName(references[0])} is the only saved ${selection.dimension} for ${selection.metricId}.`);
    }
    return { references, sentences };
  }
  const ranked = rankReferences(evidenceId, summary, references);
  if (!ranked) {
    return null;
  }
  if (ranked.allEqual) {
    sentences.push(`Each saved ${selection.dimension} recorded the same ${selection.metricId}.`);
    const equal = authoritativeComparison({
      evidenceId,
      summary,
      left: references[0]!,
      right: references[1]!,
    });
    if (!equal || equal.relation !== "eq") {
      return null;
    }
    sentences.push(equal.sentence);
    return { references, sentences };
  }
  sentences.push(`${scopeList(ranked.highest)} recorded the highest ${selection.metricId}.`);
  sentences.push(`${scopeList(ranked.lowest)} recorded the lowest ${selection.metricId}.`);
  if (ranked.highest.length === 1 && ranked.lowest.length === 1) {
    const compared = authoritativeComparison({
      evidenceId,
      summary,
      left: ranked.highest[0]!,
      right: ranked.lowest[0]!,
    });
    if (!compared || compared.relation !== "gt") {
      return null;
    }
    sentences.push(compared.sentence);
  }
  return { references, sentences };
}

function selectionReferences(
  selection: SummarySelection,
  summary: EvidenceSummary,
  evidenceId: string,
): FactReference[] | null {
  const period = { start: summary.period.start, end: summary.period.end };
  const unit = selectionUnit(selection.metricId, summary);
  if (!unit) {
    return null;
  }
  if (selection.dimension === "file") {
    return [fact(selection.metricId, "file", "", unit, period, evidenceId)];
  }
  const groups = selection.dimension === "channel" ? summary.channels : summary.campaigns;
  if (groups.length === 0) {
    return null;
  }
  return groups.map((group) => fact(selection.metricId, selection.dimension, group.name, unit, period, evidenceId));
}

function selectionUnit(metricId: SummaryMetricId, summary: EvidenceSummary): string | null {
  if (metricId !== "spend") {
    return "count";
  }
  return summary.currencies.length === 1 ? summary.currencies[0]?.currency ?? null : null;
}

function rankReferences(
  evidenceId: string,
  summary: EvidenceSummary,
  references: FactReference[],
): { highest: FactReference[]; lowest: FactReference[]; allEqual: boolean } | null {
  const first = references[0];
  if (!first) {
    return null;
  }
  let highest = [first];
  let lowest = [first];
  for (const reference of references.slice(1)) {
    const againstHighest = authoritativeComparison({
      evidenceId,
      summary,
      left: reference,
      right: highest[0]!,
    });
    const againstLowest = authoritativeComparison({
      evidenceId,
      summary,
      left: reference,
      right: lowest[0]!,
    });
    if (!againstHighest || !againstLowest) {
      return null;
    }
    if (againstHighest.relation === "gt") {
      highest = [reference];
    } else if (againstHighest.relation === "eq") {
      highest.push(reference);
    }
    if (againstLowest.relation === "lt") {
      lowest = [reference];
    } else if (againstLowest.relation === "eq") {
      lowest.push(reference);
    }
  }
  return { highest, lowest, allEqual: highest.length === references.length };
}

function mergeReferences(required: FactReference[], selected: FactReference[]): FactReference[] {
  const merged = [...required];
  for (const reference of selected) {
    if (!merged.some((item) => sameFact(item, reference))) {
      merged.push(reference);
    }
  }
  return merged;
}

function scopeName(reference: FactReference | undefined): string {
  return reference?.dimensionValue || "the file";
}

function scopeList(references: FactReference[]): string {
  const names = references.map((reference) => scopeName(reference));
  if (names.length === 1) {
    return names[0] ?? "the file";
  }
  if (names.length === 2) {
    return `${names[0]} and ${names[1]}`;
  }
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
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
