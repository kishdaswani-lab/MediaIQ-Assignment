import type { EvidenceSummary, RateResult } from "@/server/evidence/types";

export type QualityNoteClass = "verified" | "limitation" | "unknown";

export type QualityNoteCode =
  | "schema_scope"
  | "currency_selected"
  | "single_date"
  | "conversions_absent"
  | "revenue_absent"
  | "separate_currencies"
  | "rate_omitted"
  | "count_order"
  | "no_channels"
  | "no_campaigns"
  | "coverage";

type QualityMetricId =
  | "impressions"
  | "clicks"
  | "conversions"
  | "ctr"
  | "spend"
  | "revenue"
  | "cpc"
  | "cost_per_conversion"
  | "revenue_per_spend";

export type QualityNote = {
  class: QualityNoteClass;
  code: QualityNoteCode;
  scope: string;
  metricId: QualityMetricId | null;
  detail: string;
  message: string;
};

const schemaScopeNote: QualityNote = {
  class: "unknown",
  code: "schema_scope",
  scope: "file",
  metricId: null,
  detail: "no_tracking_tag_or_platform_schema",
  message: "The saved file uses the campaign CSV columns. It has no tracking-tag field and no advertising-platform schema. This evidence does not show whether a tag exists outside the file.",
};

export function buildQualityNotes(summary: EvidenceSummary): QualityNote[] {
  const notes: QualityNote[] = [schemaScopeNote];
  if (summary.currencySource === "upload") {
    notes.push({
      class: "verified",
      code: "currency_selected",
      scope: "file",
      metricId: null,
      detail: "currency_selected_for_file",
      message: "The file had spend and no currency column. The selected currency applies to the whole file.",
    });
  }
  if (summary.period.start === summary.period.end) {
    notes.push({
      class: "verified",
      code: "single_date",
      scope: "file",
      metricId: null,
      detail: "single_date",
      message: "The saved period is one date, so the file does not show a change across days.",
    });
  }
  if (summary.channels.length === 0) {
    notes.push({
      class: "limitation",
      code: "no_channels",
      scope: "file",
      metricId: null,
      detail: "no_channel_totals",
      message: "The saved summary has no channel totals.",
    });
  }
  if (summary.campaigns.length === 0) {
    notes.push({
      class: "limitation",
      code: "no_campaigns",
      scope: "file",
      metricId: null,
      detail: "no_campaign_totals",
      message: "The saved summary has no campaign totals.",
    });
  }
  if (summary.conversions === undefined) {
    notes.push({
      class: "limitation",
      code: "conversions_absent",
      scope: "file",
      metricId: "conversions",
      detail: "absent",
      message: "Conversions were not in the saved file. Cost per conversion is not available from this evidence.",
    });
  }
  if (!summary.currencies.some((money) => money.revenue !== undefined)) {
    notes.push({
      class: "limitation",
      code: "revenue_absent",
      scope: "file",
      metricId: "revenue",
      detail: "absent",
      message: "Revenue was not in the saved file. Revenue and revenue per spend are not available from this evidence.",
    });
  }
  if (summary.currencies.length > 1) {
    notes.push({
      class: "limitation",
      code: "separate_currencies",
      scope: "file",
      metricId: "spend",
      detail: "separate_currencies",
      message: "More than one currency is present. Spend and revenue stay separate and are not combined.",
    });
  }
  pushCountOrder(notes, "file", summary.impressions, summary.clicks, summary.conversions);
  pushRate(notes, "file", "ctr", summary.ctr, "File click-through rate");
  for (const money of summary.currencies) {
    pushRate(notes, "file", "cpc", money.cpc, `File CPC (${money.currency})`);
    pushRate(notes, "file", "cost_per_conversion", money.costPerConversion, `File cost per conversion (${money.currency})`);
    pushRate(notes, "file", "revenue_per_spend", money.revenuePerSpend, `File revenue per spend (${money.currency})`);
  }
  for (const group of summary.channels) {
    pushGroupNotes(notes, "channel", group);
  }
  for (const group of summary.campaigns) {
    pushGroupNotes(notes, "campaign", group);
  }
  return notes;
}

export function qualityNoteMessages(summary: EvidenceSummary): string[] {
  return buildQualityNotes(summary).map((note) => note.message);
}

function pushGroupNotes(
  notes: QualityNote[],
  kind: "channel" | "campaign",
  group: EvidenceSummary["channels"][number],
): void {
  const scope = `${kind}:${group.name}`;
  pushCountOrder(notes, scope, group.impressions, group.clicks, group.conversions);
  pushRate(notes, scope, "ctr", group.ctr, `${group.name} click-through rate`);
  for (const money of group.currencies) {
    pushRate(notes, scope, "cpc", money.cpc, `${group.name} CPC (${money.currency})`);
    pushRate(notes, scope, "cost_per_conversion", money.costPerConversion, `${group.name} cost per conversion (${money.currency})`);
    pushRate(notes, scope, "revenue_per_spend", money.revenuePerSpend, `${group.name} revenue per spend (${money.currency})`);
  }
}

function pushRate(
  notes: QualityNote[],
  scope: string,
  metricId: QualityMetricId,
  rate: RateResult | undefined,
  label: string,
): void {
  if (!rate || rate.kind !== "omitted") {
    return;
  }
  const reason = rate.reason === "zero_denominator"
    ? "Omitted because the denominator is zero."
    : "Omitted because the rate is not an exact decimal.";
  notes.push({
    class: "limitation",
    code: "rate_omitted",
    scope,
    metricId,
    detail: rate.reason,
    message: `${label}: ${reason}`,
  });
}

function pushCountOrder(
  notes: QualityNote[],
  scope: string,
  impressions: string,
  clicks: string,
  conversions: string | undefined,
): void {
  const impressionCount = wholeCount(impressions);
  const clickCount = wholeCount(clicks);
  const conversionCount = wholeCount(conversions);
  if (impressionCount !== null && clickCount !== null && clickCount > impressionCount) {
    notes.push({
      class: "limitation",
      code: "count_order",
      scope,
      metricId: "clicks",
      detail: "clicks_above_impressions",
      message: "Recorded clicks are greater than recorded impressions. The file does not explain that difference.",
    });
  }
  if (clickCount !== null && conversionCount !== null && conversionCount > clickCount) {
    notes.push({
      class: "limitation",
      code: "count_order",
      scope,
      metricId: "conversions",
      detail: "conversions_above_clicks",
      message: "Recorded conversions are greater than recorded clicks. The file does not explain that difference.",
    });
  }
}

function wholeCount(value: string | undefined): bigint | null {
  if (value === undefined || !/^(0|[1-9]\d*)$/.test(value)) {
    return null;
  }
  return BigInt(value);
}
